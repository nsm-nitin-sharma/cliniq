import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPhone, encryptPhi } from "@/lib/crypto";
import { registerClinicInFastLookup } from "@/lib/fast-lookup/search-registry";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import {
  checkRateLimit,
  getRequestContextMeta,
  recordAuditLog,
} from "@/lib/security";

const onboardSchema = z.object({
  clinicName: z.string().trim().min(2, "Clinic name is too short").max(100),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().min(8, "Valid phone number required").max(20),
  tagline: z.string().trim().max(140).optional(),
  roleMode: z.enum(["DOCTOR_ADMIN", "ADMIN_ONLY"]),
  doctorDisplayName: z.string().trim().min(2).max(100).optional(),
  specialty: z.string().trim().min(2).max(80).optional(),
  qualifications: z.string().trim().max(80).optional(),
  registrationNumber: z.string().trim().max(40).optional(),
});

function toSlugBase(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return base || "clinic";
}

export async function POST(request: Request) {
  try {
    const actor = await requireAuthenticatedUser();
    const meta = await getRequestContextMeta();

    const rl = checkRateLimit({
      key: `onboard:${actor.userId}:${meta.ipHash ?? "local"}`,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many onboarding attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = onboardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid onboarding input.",
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.roleMode === "DOCTOR_ADMIN" && (!data.doctorDisplayName || !data.specialty)) {
      return NextResponse.json(
        { error: "Doctor display name and specialty are required." },
        { status: 400 }
      );
    }

    const existingMembership = await prisma.clinicMembership.findFirst({
      where: { userId: actor.userId, isActive: true, clinic: { deletedAt: null } },
      include: { clinic: { select: { id: true, slug: true, name: true } } },
    });
    if (existingMembership) {
      return NextResponse.json(
        {
          ok: true,
          alreadyOnboarded: true,
          clinic: existingMembership.clinic,
          redirectTo:
            existingMembership.role === "RECEPTION_STAFF"
              ? "/staff"
              : "/dashboard",
        },
        { status: 200 }
      );
    }

    const baseSlug = toSlugBase(data.clinicName);
    const existingClinicSlug = await prisma.clinic.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });
    const clinicSlug = existingClinicSlug
      ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
      : baseSlug;

    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const phoneEnc = encryptPhi(data.phone);
    const phoneDigest = hashPhone(data.phone);

    const created = await prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { id: actor.userId },
        select: { metadata: true },
      });
      const prevMeta =
        existingUser?.metadata && typeof existingUser.metadata === "object"
          ? (existingUser.metadata as Record<string, unknown>)
          : {};

      await tx.user.update({
        where: { id: actor.userId },
        data: {
          phoneHash: phoneDigest,
          phoneEncrypted: phoneEnc,
          metadata: {
            ...prevMeta,
            accountIntent: "DOCTOR",
          } as Prisma.InputJsonValue,
        },
      });

      const org = await tx.organization.create({
        data: {
          ownerUserId: actor.userId,
          name: data.clinicName,
          slug: `${clinicSlug}-org`,
          billingEmail: actor.email,
        },
      });

      const clinic = await tx.clinic.create({
        data: {
          organizationId: org.id,
          name: data.clinicName,
          slug: clinicSlug,
          tagline: data.tagline || null,
          phone: data.phone,
          email: actor.email,
          city: data.city,
          state: data.state || null,
        },
      });

      await tx.clinicSubscription.create({
        data: {
          clinicId: clinic.id,
          planTier: "TRIAL",
          status: "TRIALING",
          trialStartsAt: now,
          trialEndsAt,
          maxDoctors: 1,
          extraDoctorSeats: 0,
          maxStaff: 1,
          extraStaffSeats: 0,
          trialBookingQuota: 25,
          trialBookingsUsed: 0,
        },
      });

      await tx.clinicPayoutAccount.create({
        data: {
          clinicId: clinic.id,
          gateway: "razorpay",
          kycStatus: "NOT_CONNECTED",
          payoutEnabled: false,
        },
      });

      await tx.clinicWallet.create({
        data: {
          clinicId: clinic.id,
          balancePaise: 0,
        },
      });

      await tx.clinicMembership.create({
        data: {
          clinicId: clinic.id,
          userId: actor.userId,
          role: "CLINIC_ADMIN",
          isActive: true,
        },
      });

      let createdDoctorSlug: string | null = null;
      if (data.roleMode === "DOCTOR_ADMIN") {
        const docBaseSlug = toSlugBase(data.doctorDisplayName!);
        const slugCollision = await tx.doctorProfile.findUnique({
          where: { slug: docBaseSlug },
          select: { id: true },
        });
        const doctorSlug = slugCollision
          ? `${docBaseSlug}-${Math.random().toString(36).slice(2, 6)}`
          : docBaseSlug;
        createdDoctorSlug = doctorSlug;

        const doctor = await tx.doctorProfile.create({
          data: {
            userId: actor.userId,
            slug: doctorSlug,
            displayName: data.doctorDisplayName!,
            specialty: data.specialty!,
            qualifications: data.qualifications || null,
            registrationNumber: data.registrationNumber || null,
            avatarUrl: actor.image,
          },
        });

        await tx.clinicDoctorAssignment.create({
          data: {
            clinicId: clinic.id,
            doctorId: doctor.id,
            cabinLabel: "Room 1",
            isPrimaryClinic: true,
            isActive: true,
          },
        });

        await tx.service.create({
          data: {
            clinicId: clinic.id,
            doctorId: doctor.id,
            name: "Standard Consultation",
            description: "In-clinic consultation and follow-up review",
            durationMinutes: 15,
            bufferAfterMinutes: 5,
            pricePaise: 50000,
          },
        });
      }

      return {
        clinic,
        doctorSlug: createdDoctorSlug,
      };
    }, { timeout: 15000 });

    registerClinicInFastLookup({
      clinicSlug: created.clinic.slug,
      clinicName: created.clinic.name,
      city: data.city,
      doctorSlug: created.doctorSlug,
      doctorName: data.doctorDisplayName ?? null,
      specialty: data.specialty ?? null,
    });

    await recordAuditLog({
      clinicId: created.clinic.id,
      actorUserId: actor.userId,
      action: "CLINIC_ONBOARDED",
      resourceType: "Clinic",
      resourceId: created.clinic.id,
      details: { roleMode: data.roleMode, planTier: "TRIAL" },
    });

    return NextResponse.json(
      {
        ok: true,
        clinic: {
          id: created.clinic.id,
          slug: created.clinic.slug,
          name: created.clinic.name,
        },
        redirectTo: "/dashboard",
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    console.error("[clinic/onboard] failed:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to create clinic workspace right now." },
      { status: 500 }
    );
  }
}
