import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { EntitlementError } from "@/lib/entitlements";
import {
  createWalkInQrHold,
  QueueEngineError,
} from "@/lib/queue-engine";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/security";

const qrHoldSchema = z.object({
  doctorId: z.string().min(1),
  serviceId: z.string().min(1).optional(),
  patientName: z.string().trim().min(2).max(100),
  patientPhone: z.string().trim().min(8).max(20),
  patientEmail: z.string().trim().email().optional().or(z.literal("")),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  notes: z.string().trim().max(300).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "appointment:write" });
    const rl = checkRateLimit({
      key: `walkin-qr:${actor.clinicId}:${actor.userId}`,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Wait before creating another QR hold." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = qrHoldSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid QR hold input." },
        { status: 400 }
      );
    }

    const startsAt = new Date(parsed.data.startsAt);
    const endsAt = new Date(parsed.data.endsAt);
    if (endsAt <= startsAt) {
      return NextResponse.json(
        { error: "Appointment end time must be after start time." },
        { status: 400 }
      );
    }

    const hold = await createWalkInQrHold({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      doctorId: parsed.data.doctorId,
      serviceId: parsed.data.serviceId,
      patientName: parsed.data.patientName,
      patientPhone: parsed.data.patientPhone,
      patientEmail: parsed.data.patientEmail || undefined,
      startsAt,
      endsAt,
      notes: parsed.data.notes,
    });

    return NextResponse.json({ ok: true, ...hold }, { status: 201 });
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
    if (err instanceof QueueEngineError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to create walk-in QR payment hold." },
      { status: 500 }
    );
  }
}
