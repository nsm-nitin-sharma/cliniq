import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { encryptPhi } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";

const logVoiceSchema = z.object({
  scope: z.enum(["PATIENT", "GLOBAL"]),
  transcript: z.string().trim().min(1).max(1200),
  encounterId: z.string().min(1).optional().nullable(),
  executionStatus: z.enum(["STAGED", "CONFIRMED", "CANCELLED", "UNDONE", "REJECTED"]),
  allergyCheckPassed: z.boolean().default(true),
  stagedAction: z.record(z.string(), z.unknown()),
});

const undoVoiceSchema = z.object({
  logId: z.string().min(1),
  executionStatus: z.enum(["CANCELLED", "UNDONE", "CONFIRMED"]),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "voice:use" });
    await assertClinicEntitlement(actor.clinicId, {
      feature: "VOICE_AI_NIKO",
      requireWrite: true,
    });

    const body = await request.json().catch(() => null);
    const parsed = logVoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid voice command log." },
        { status: 400 }
      );
    }

    const log = await prisma.voiceCommandLog.create({
      data: {
        clinicId: actor.clinicId,
        doctorUserId: actor.userId,
        encounterId: parsed.data.encounterId ?? null,
        scope: parsed.data.scope,
        transcriptEnc: encryptPhi(parsed.data.transcript),
        stagedAction: parsed.data.stagedAction as object,
        executionStatus: parsed.data.executionStatus,
        allergyCheckPassed: parsed.data.allergyCheckPassed,
      },
      select: { id: true, executionStatus: true, createdAt: true },
    });

    return NextResponse.json({ ok: true, log }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof EntitlementError) {
      return NextResponse.json(
        { error: err.message, code: err.code, feature: err.feature },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to record voice command." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "voice:use" });
    await assertClinicEntitlement(actor.clinicId, {
      feature: "VOICE_AI_NIKO",
      requireWrite: true,
    });

    const body = await request.json().catch(() => null);
    const parsed = undoVoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid voice log update." }, { status: 400 });
    }

    await prisma.voiceCommandLog.updateMany({
      where: {
        id: parsed.data.logId,
        clinicId: actor.clinicId,
        doctorUserId: actor.userId,
      },
      data: {
        executionStatus: parsed.data.executionStatus,
        ...(parsed.data.executionStatus === "UNDONE"
          ? { undoneAt: new Date() }
          : {}),
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof EntitlementError) {
      return NextResponse.json(
        { error: err.message, code: err.code, feature: err.feature },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to update voice command log." },
      { status: 500 }
    );
  }
}
