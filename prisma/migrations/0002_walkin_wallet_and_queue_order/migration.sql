-- CreateEnum
CREATE TYPE "FeeSettlementMethod" AS ENUM ('RAZORPAY_ONLINE', 'DESK_WALLET', 'DESK_QR', 'FOLLOW_UP_WAIVED');

-- CreateEnum
CREATE TYPE "WalletEntryType" AS ENUM ('TOP_UP', 'WALK_IN_FEE_DEBIT', 'REFUND_CREDIT', 'ADJUSTMENT');

-- AlterEnum
ALTER TYPE "PaymentKind" ADD VALUE 'WALLET_TOP_UP';

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "feeSettlementMethod" "FeeSettlementMethod" NOT NULL DEFAULT 'RAZORPAY_ONLINE',
ADD COLUMN     "queueOrder" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "clinic_wallets" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "balancePaise" INTEGER NOT NULL DEFAULT 0,
    "lowBalanceThresholdPaise" INTEGER NOT NULL DEFAULT 24500,
    "autoTopUpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinic_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_ledger_entries" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "paymentId" TEXT,
    "entryType" "WalletEntryType" NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "balanceAfterPaise" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "clinic_wallets_clinicId_key" ON "clinic_wallets"("clinicId");

-- CreateIndex
CREATE INDEX "wallet_ledger_entries_clinicId_createdAt_idx" ON "wallet_ledger_entries"("clinicId", "createdAt");

-- CreateIndex
CREATE INDEX "wallet_ledger_entries_walletId_createdAt_idx" ON "wallet_ledger_entries"("walletId", "createdAt");

-- CreateIndex
CREATE INDEX "appointments_clinicId_queueDate_queueOrder_idx" ON "appointments"("clinicId", "queueDate", "queueOrder");

-- AddForeignKey
ALTER TABLE "clinic_wallets" ADD CONSTRAINT "clinic_wallets_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_ledger_entries" ADD CONSTRAINT "wallet_ledger_entries_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "clinic_wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_ledger_entries" ADD CONSTRAINT "wallet_ledger_entries_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_ledger_entries" ADD CONSTRAINT "wallet_ledger_entries_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;



-- Hard non-negative wallet balance check + Supabase RLS
ALTER TABLE "clinic_wallets"
  ADD CONSTRAINT "clinic_wallets_nonnegative_balance_chk"
  CHECK ("balancePaise" >= 0);

ALTER TABLE "public"."clinic_wallets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."wallet_ledger_entries" ENABLE ROW LEVEL SECURITY;
