import { NextRequest, NextResponse } from "next/server";
import {
  BookingEngineError,
  releaseOnlineBookingHold,
} from "@/lib/booking-engine";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ appointmentId: string }> }
) {
  try {
    const actor = await requireAuthenticatedUser();
    const { appointmentId } = await context.params;
    const result = await releaseOnlineBookingHold({
      appointmentId,
      actorUserId: actor.userId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof BookingEngineError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to release slot reservation." },
      { status: 500 }
    );
  }
}
