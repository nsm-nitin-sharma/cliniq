import { NextResponse } from "next/server";
import { z } from "zod";
import { EntitlementError } from "@/lib/entitlements";
import { QueueEngineError, reorderClinicQueue } from "@/lib/queue-engine";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/security";

const reorderSchema = z.object({
  queueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  orderedAppointmentIds: z.array(z.string().min(1)).min(1).max(200),
});

export async function PATCH(request: Request) {
  try {
    const actor = await requireClinicAccess({ permission: "queue:manage" });
    const rl = checkRateLimit({
      key: `queue-reorder:${actor.clinicId}:${actor.userId}`,
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many reorder requests." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = reorderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid reorder payload." },
        { status: 400 }
      );
    }

    const items = await reorderClinicQueue({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      queueDate: new Date(parsed.data.queueDate),
      orderedAppointmentIds: parsed.data.orderedAppointmentIds,
    });

    return NextResponse.json({ ok: true, items });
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
      { error: "Unable to reorder clinic queue." },
      { status: 500 }
    );
  }
}
