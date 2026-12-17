import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  BookingEngineError,
  holdOnlineAppointmentSlot,
} from "@/lib/booking-engine";
import { EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { checkRateLimit, getRequestContextMeta } from "@/lib/security";

const holdSchema = z.object({
  doctorSlug: z.string().trim().min(1).max(120),
  serviceId: z.string().trim().min(1).max(80).nullable().optional(),
  dependentProfileId: z.string().trim().min(1).max(80).nullable().optional(),
  startsAt: z.string().datetime(),
  notes: z.string().trim().max(300).optional(),
  patientPhone: z.string().trim().min(7).max(20).optional().or(z.literal("")),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireAuthenticatedUser();
    const meta = await getRequestContextMeta();

    const rl = checkRateLimit({
      key: `book-hold:${actor.userId}:${meta.ipHash ?? "local"}`,
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many booking hold attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = holdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking details." },
        { status: 400 }
      );
    }

    const hold = await holdOnlineAppointmentSlot({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorName: actor.name,
      doctorSlug: parsed.data.doctorSlug,
      serviceId: parsed.data.serviceId ?? null,
      dependentProfileId: parsed.data.dependentProfileId ?? null,
      startsAtIso: parsed.data.startsAt,
      notes: parsed.data.notes,
      patientPhone: parsed.data.patientPhone || undefined,
    });

    return NextResponse.json({ ok: true, hold }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "Google sign-in is required to reserve a slot.", code: "AUTH_REQUIRED" },
        { status: err.statusCode }
      );
    }
    if (err instanceof EntitlementError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    if (err instanceof BookingEngineError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to reserve this appointment slot right now." },
      { status: 500 }
    );
  }
}
