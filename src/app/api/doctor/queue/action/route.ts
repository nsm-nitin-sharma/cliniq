import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPatientEhrBundle } from "@/lib/doctor-ehr";
import { EntitlementError } from "@/lib/entitlements";
import { QueueEngineError, transitionDoctorQueue } from "@/lib/queue-engine";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";

const queueActionSchema = z.object({
  action: z.enum(["START", "NEXT", "PREVIOUS", "COMPLETE"]),
  appointmentId: z.string().min(1).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "queue:manage" });
    if (actor.role === "RECEPTION_STAFF") {
      return NextResponse.json(
        { error: "Doctor or Clinic Admin role required for consultation control." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = queueActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid queue action." },
        { status: 400 }
      );
    }

    const dateStr = parsed.data.date ?? new Date().toISOString().slice(0, 10);
    const result = await transitionDoctorQueue({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      doctorId: actor.doctorId,
      queueDate: new Date(dateStr),
      action: parsed.data.action,
      appointmentId: parsed.data.appointmentId,
    });

    const activeRow = result.activeAppointmentId
      ? result.queue.find((q) => q.id === result.activeAppointmentId)
      : null;

    const ehr = activeRow
      ? await getPatientEhrBundle(actor.clinicId, activeRow.clinicPatientId)
      : null;

    return NextResponse.json({
      ok: true,
      ...result,
      ehr,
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
    if (err instanceof QueueEngineError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to transition patient queue." },
      { status: 500 }
    );
  }
}
