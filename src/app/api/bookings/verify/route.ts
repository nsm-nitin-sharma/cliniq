import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  BookingEngineError,
  confirmOnlineBookingPayment,
} from "@/lib/booking-engine";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";

const verifySchema = z.object({
  appointmentId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireAuthenticatedUser();
    const body = await request.json().catch(() => null);
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payment confirmation payload." },
        { status: 400 }
      );
    }

    const ticket = await confirmOnlineBookingPayment({
      appointmentId: parsed.data.appointmentId,
      razorpayOrderId: parsed.data.razorpayOrderId,
      razorpayPaymentId: parsed.data.razorpayPaymentId,
      razorpaySignature: parsed.data.razorpaySignature,
      actorUserId: actor.userId,
    });

    return NextResponse.json({ ok: true, ticket });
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
      { error: "Unable to verify payment right now." },
      { status: 500 }
    );
  }
}
