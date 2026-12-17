import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { confirmOnlineBookingPayment } from "@/lib/booking-engine";
import { publishDoctorSlotUpdate } from "@/lib/booking-pubsub";
import { prisma } from "@/lib/db";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
  };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  const eventIdHeader = request.headers.get("x-razorpay-event-id");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const eventType = parsed.event ?? "unknown";
  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const orderId = paymentEntity?.order_id ?? orderEntity?.id ?? null;
  const paymentId = paymentEntity?.id ?? null;
  const externalEventId =
    eventIdHeader ?? `rzp_${eventType}_${orderId ?? ""}_${paymentId ?? ""}`;

  // Idempotent event registration prevents double processing on gateway retries.
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { externalEventId },
    select: { id: true, status: true },
  });
  if (existingEvent?.status === "PROCESSED") {
    return NextResponse.json({ ok: true, deduped: true });
  }

  const eventRow =
    existingEvent ??
    (await prisma.webhookEvent.create({
      data: {
        gateway: "razorpay",
        externalEventId,
        eventType,
        payload: parsed as unknown as Prisma.InputJsonValue,
        status: "RECEIVED",
      },
      select: { id: true, status: true },
    }));

  if (
    (eventType === "payment.captured" || eventType === "order.paid") &&
    orderId &&
    paymentId
  ) {
    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId: orderId },
      select: { appointmentId: true },
    });
    if (payment?.appointmentId) {
      await confirmOnlineBookingPayment({
        appointmentId: payment.appointmentId,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        viaWebhook: true,
      }).catch(() => {});
    }
  } else if (eventType === "payment.failed" && orderId) {
    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId: orderId },
      select: {
        id: true,
        appointment: {
          select: { id: true, doctorId: true, status: true, queueDate: true },
        },
      },
    });
    if (payment?.appointment?.status === "HELD") {
      await prisma.$transaction([
        prisma.appointment.update({
          where: { id: payment.appointment.id },
          data: { status: "EXPIRED" },
        }),
        prisma.payment.update({
          where: { id: payment.id },
          data: { status: "FAILED" },
        }),
      ]);
      publishDoctorSlotUpdate(
        payment.appointment.doctorId,
        payment.appointment.queueDate.toISOString().slice(0, 10)
      );
    }
  }

  await prisma.webhookEvent.update({
    where: { id: eventRow.id },
    data: { status: "PROCESSED", processedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
