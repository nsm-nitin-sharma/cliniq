import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

const topUpSchema = z.object({
  packSlots: z.enum(["20", "50", "100"]),
});

export async function POST(request: Request) {
  try {
    const actor = await requireClinicAccess({ permission: "clinic:read" });
    if (actor.role === "RECEPTION_STAFF") {
      // Both admins/doctors and authorized desk staff may initiate prepaid pack intents,
      // while actual ledger credits settle only on verified Razorpay webhook in Phase 3.
    }
    await assertClinicEntitlement(actor.clinicId, { requireWrite: true });

    const body = await request.json().catch(() => null);
    const parsed = topUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Select a valid walk-in credit bundle (20, 50, or 100 slots)." },
        { status: 400 }
      );
    }

    const slotCount = Number(parsed.data.packSlots);
    const clinic = await prisma.clinic.findUniqueOrThrow({
      where: { id: actor.clinicId },
      select: { bookingFeePaise: true },
    });

    const amountPaise = slotCount * clinic.bookingFeePaise;
    const payment = await prisma.payment.create({
      data: {
        clinicId: actor.clinicId,
        payerUserId: actor.userId,
        kind: "WALLET_TOP_UP",
        status: "CREATED",
        amountPaise,
        currency: "INR",
        gateway: "razorpay",
        metadata: {
          packSlots: slotCount,
          feePerSlotPaise: clinic.bookingFeePaise,
        },
      },
      select: {
        id: true,
        amountPaise: true,
        status: true,
      },
    });

    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "WALLET_TOP_UP_INTENT_CREATED",
      resourceType: "Payment",
      resourceId: payment.id,
      details: { slotCount, amountPaise },
    });

    return NextResponse.json(
      {
        ok: true,
        paymentId: payment.id,
        slotCount,
        amountPaise,
        status: payment.status,
      },
      { status: 201 }
    );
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
      { error: "Unable to prepare wallet top-up intent." },
      { status: 500 }
    );
  }
}
