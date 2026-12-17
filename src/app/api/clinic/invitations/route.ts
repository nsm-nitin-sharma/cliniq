import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateOpaqueToken, hashOpaqueToken } from "@/lib/crypto";
import {
  assertSeatAvailable,
  EntitlementError,
} from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { checkRateLimit, recordAuditLog } from "@/lib/security";

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid Google email address"),
  role: z.enum(["DOCTOR", "RECEPTION_STAFF"]),
});

export async function POST(request: Request) {
  try {
    const actor = await requireClinicAccess({ permission: "team:manage" });

    const rl = checkRateLimit({
      key: `invite:${actor.clinicId}:${actor.userId}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Invite rate limit exceeded. Try again later." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid invite payload." },
        { status: 400 }
      );
    }

    const seatType = parsed.data.role === "DOCTOR" ? "DOCTOR" : "STAFF";
    await assertSeatAvailable(actor.clinicId, seatType);

    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashOpaqueToken(rawToken);
    const normalizedEmail = parsed.data.email.toLowerCase();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await prisma.clinicInvitation.create({
      data: {
        clinicId: actor.clinicId,
        email: normalizedEmail,
        role: parsed.data.role,
        tokenHash,
        invitedByUserId: actor.userId,
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
      },
    });

    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "TEAM_INVITATION_CREATED",
      resourceType: "ClinicInvitation",
      resourceId: invite.id,
      details: { role: invite.role },
    });

    return NextResponse.json({
      ok: true,
      invitation: invite,
      invitePath: `/app?invite=${encodeURIComponent(rawToken)}`,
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
      { error: "Unable to create invitation right now." },
      { status: 500 }
    );
  }
}
