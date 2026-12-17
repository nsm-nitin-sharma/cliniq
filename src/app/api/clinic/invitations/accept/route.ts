import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashOpaqueToken } from "@/lib/crypto";
import {
  assertSeatAvailable,
  EntitlementError,
} from "@/lib/entitlements";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

const acceptSchema = z.object({
  token: z.string().trim().min(10, "Invalid invitation token"),
});

export async function POST(request: Request) {
  try {
    const actor = await requireAuthenticatedUser();
    const body = await request.json().catch(() => null);
    const parsed = acceptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid invitation token." },
        { status: 400 }
      );
    }

    const tokenHash = hashOpaqueToken(parsed.data.token);
    const invite = await prisma.clinicInvitation.findUnique({
      where: { tokenHash },
      include: { clinic: { select: { id: true, name: true, slug: true } } },
    });

    if (
      !invite ||
      invite.acceptedAt !== null ||
      invite.expiresAt <= new Date()
    ) {
      return NextResponse.json(
        { error: "This clinic invitation has expired or was already used." },
        { status: 404 }
      );
    }

    if (invite.email.toLowerCase() !== actor.email.toLowerCase()) {
      return NextResponse.json(
        {
          error:
            "Sign in with the Google email address this clinic invited to accept.",
        },
        { status: 403 }
      );
    }

    await assertSeatAvailable(
      invite.clinicId,
      invite.role === "DOCTOR" ? "DOCTOR" : "STAFF"
    );

    await prisma.$transaction(async (tx) => {
      await tx.clinicMembership.upsert({
        where: {
          clinicId_userId: { clinicId: invite.clinicId, userId: actor.userId },
        },
        update: { role: invite.role, isActive: true },
        create: {
          clinicId: invite.clinicId,
          userId: actor.userId,
          role: invite.role,
          isActive: true,
        },
      });

      if (invite.role === "DOCTOR") {
        let doc = await tx.doctorProfile.findUnique({
          where: { userId: actor.userId },
          select: { id: true },
        });
        if (!doc) {
          const slugBase =
            (actor.name ?? actor.email.split("@")[0])
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "") || "doctor";
          doc = await tx.doctorProfile.create({
            data: {
              userId: actor.userId,
              slug: `${slugBase}-${Math.random().toString(36).slice(2, 6)}`,
              displayName: actor.name ?? "Doctor",
              specialty: "General Medicine",
              avatarUrl: actor.image,
            },
            select: { id: true },
          });
        }
        await tx.clinicDoctorAssignment.upsert({
          where: {
            clinicId_doctorId: { clinicId: invite.clinicId, doctorId: doc.id },
          },
          update: { isActive: true },
          create: {
            clinicId: invite.clinicId,
            doctorId: doc.id,
            cabinLabel: "Room 2",
            isPrimaryClinic: false,
            isActive: true,
          },
        });
      }

      await tx.clinicInvitation.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });
    }, { timeout: 15000 });

    await recordAuditLog({
      clinicId: invite.clinicId,
      actorUserId: actor.userId,
      action: "TEAM_INVITATION_ACCEPTED",
      resourceType: "ClinicInvitation",
      resourceId: invite.id,
      details: { role: invite.role },
    });

    return NextResponse.json({
      ok: true,
      clinic: invite.clinic,
      redirectTo: invite.role === "RECEPTION_STAFF" ? "/staff" : "/dashboard",
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof EntitlementError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to accept invitation right now." },
      { status: 500 }
    );
  }
}
