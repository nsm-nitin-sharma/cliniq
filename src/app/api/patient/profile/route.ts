import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { decryptPhi, encryptPhi, hashPhone } from "@/lib/crypto";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { checkRateLimit, recordAuditLog } from "@/lib/security";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  dateOfBirth: z.string().trim().optional().or(z.literal("")),
  sex: z.enum(["Female", "Male", "Other", ""]).optional(),
  bloodGroup: z
    .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", ""])
    .optional(),
});

export async function GET() {
  try {
    const actor = await requireAuthenticatedUser();
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: actor.userId },
      include: {
        dependents: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            fullName: true,
            sex: true,
            bloodGroup: true,
            dateOfBirth: true,
          },
        },
      },
    });

    let decryptedPhone = "";
    if (profile?.phoneEncrypted) {
      try {
        decryptedPhone = decryptPhi(profile.phoneEncrypted);
      } catch {
        decryptedPhone = "";
      }
    }

    return NextResponse.json({
      profile: profile
        ? {
            id: profile.id,
            fullName: profile.fullName,
            email: profile.email ?? actor.email,
            phone: decryptedPhone,
            dateOfBirth: profile.dateOfBirth
              ? profile.dateOfBirth.toISOString().slice(0, 10)
              : "",
            sex: profile.sex ?? "",
            bloodGroup: profile.bloodGroup ?? "",
            dependents: profile.dependents.map((d) => ({
              ...d,
              dateOfBirth: d.dateOfBirth
                ? d.dateOfBirth.toISOString().slice(0, 10)
                : "",
            })),
          }
        : null,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to load patient profile." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requireAuthenticatedUser();
    const rl = checkRateLimit({
      key: `patient-profile:${actor.userId}`,
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many profile updates. Please wait a moment." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const rawPhone = data.phone?.trim() ?? "";
    const phoneEnc = rawPhone ? encryptPhi(rawPhone) : null;
    const phoneDigest = rawPhone ? hashPhone(rawPhone) : null;
    const dob = data.dateOfBirth ? new Date(data.dateOfBirth) : null;

    if (dob && Number.isNaN(dob.getTime())) {
      return NextResponse.json(
        { error: "Invalid date of birth." },
        { status: 400 }
      );
    }

    const updated = await prisma.patientProfile.upsert({
      where: { userId: actor.userId },
      update: {
        fullName: data.fullName,
        phoneEncrypted: phoneEnc,
        phoneHash: phoneDigest,
        dateOfBirth: dob,
        sex: data.sex || null,
        bloodGroup: data.bloodGroup || null,
      },
      create: {
        userId: actor.userId,
        fullName: data.fullName,
        email: actor.email,
        phoneEncrypted: phoneEnc,
        phoneHash: phoneDigest,
        dateOfBirth: dob,
        sex: data.sex || null,
        bloodGroup: data.bloodGroup || null,
      },
      select: {
        id: true,
        fullName: true,
        dateOfBirth: true,
        sex: true,
        bloodGroup: true,
      },
    });

    await recordAuditLog({
      actorUserId: actor.userId,
      action: "PATIENT_PROFILE_UPDATED",
      resourceType: "PatientProfile",
      resourceId: updated.id,
    });

    return NextResponse.json({
      ok: true,
      profile: {
        ...updated,
        phone: rawPhone,
        dateOfBirth: updated.dateOfBirth
          ? updated.dateOfBirth.toISOString().slice(0, 10)
          : "",
      },
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to save profile right now." },
      { status: 500 }
    );
  }
}
