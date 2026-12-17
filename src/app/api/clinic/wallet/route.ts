import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";

export async function GET() {
  try {
    const actor = await requireClinicAccess({ permission: "clinic:read" });

    const [clinic, wallet] = await Promise.all([
      prisma.clinic.findUniqueOrThrow({
        where: { id: actor.clinicId },
        select: { bookingFeePaise: true },
      }),
      prisma.clinicWallet.upsert({
        where: { clinicId: actor.clinicId },
        update: {},
        create: { clinicId: actor.clinicId, balancePaise: 0 },
        include: {
          ledgerEntries: {
            orderBy: { createdAt: "desc" },
            take: 15,
            select: {
              id: true,
              entryType: true,
              amountPaise: true,
              balanceAfterPaise: true,
              description: true,
              createdAt: true,
            },
          },
        },
      }),
    ]);

    const fee = Math.max(1, clinic.bookingFeePaise);
    return NextResponse.json({
      ok: true,
      balancePaise: wallet.balancePaise,
      feePerWalkInPaise: clinic.bookingFeePaise,
      remainingWalkInCredits: Math.floor(wallet.balancePaise / fee),
      isLowBalance: wallet.balancePaise < wallet.lowBalanceThresholdPaise,
      recentLedger: wallet.ledgerEntries,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to load clinic wallet." },
      { status: 500 }
    );
  }
}
