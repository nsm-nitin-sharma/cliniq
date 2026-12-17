import "server-only";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { decryptPhi, encryptPhi, hashPhone } from "@/lib/crypto";
import type { QueueItemDTO } from "@/lib/doctor-types";
import { assertClinicEntitlement } from "@/lib/entitlements";
import { publishDoctorSlotUpdate } from "@/lib/booking-pubsub";
import { invalidateClinicPatientIndex } from "@/lib/fast-lookup/patient-search";
import { recordAuditLog } from "@/lib/security";
import { publishClinicTvUpdate } from "@/lib/tv-pubsub";

export type { QueueItemDTO };

export class QueueEngineError extends Error {
  readonly code:
    | "INSUFFICIENT_WALLET_CREDITS"
    | "SLOT_CONFLICT"
    | "DOCTOR_NOT_IN_CLINIC"
    | "INVALID_QUEUE_REORDER"
    | "QUEUE_ITEM_NOT_FOUND";
  readonly statusCode: number;

  constructor(
    code: QueueEngineError["code"],
    message: string,
    statusCode: number
  ) {
    super(message);
    this.name = "QueueEngineError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function safePhoneLast4(enc: string | null): string | null {
  if (!enc) return null;
  try {
    const raw = decryptPhi(enc);
    return raw.length >= 4 ? raw.slice(-4) : raw;
  } catch {
    return null;
  }
}

export async function getClinicQueue(
  clinicId: string,
  queueDate: Date,
  options?: { doctorId?: string; includeCompleted?: boolean }
): Promise<QueueItemDTO[]> {
  const statuses = options?.includeCompleted
    ? (["CONFIRMED", "CHECKED_IN", "IN_CONSULTATION", "COMPLETED"] as const)
    : (["CONFIRMED", "CHECKED_IN", "IN_CONSULTATION"] as const);

  const rows = await prisma.appointment.findMany({
    where: {
      clinicId,
      queueDate,
      ...(options?.doctorId ? { doctorId: options.doctorId } : {}),
      status: { in: [...statuses] },
    },
    orderBy: [{ queueOrder: "asc" }, { startsAt: "asc" }],
    select: {
      id: true,
      doctorId: true,
      cabinLabel: true,
      clinicPatientId: true,
      serviceId: true,
      tokenNumber: true,
      tokenLabel: true,
      queueOrder: true,
      queuePriority: true,
      status: true,
      bookingSource: true,
      feeSettlementMethod: true,
      startsAt: true,
      endsAt: true,
      notes: true,
      doctor: { select: { displayName: true } },
      service: { select: { name: true, durationMinutes: true } },
      clinicPatient: {
        select: { fullName: true, patientCode: true, phoneEncrypted: true },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    doctorId: r.doctorId,
    doctorName: r.doctor.displayName,
    cabinLabel: r.cabinLabel,
    clinicPatientId: r.clinicPatientId,
    patientName: r.clinicPatient.fullName,
    patientCode: r.clinicPatient.patientCode,
    phoneLast4: safePhoneLast4(r.clinicPatient.phoneEncrypted),
    serviceId: r.serviceId,
    serviceName: r.service?.name ?? null,
    durationMinutes: r.service?.durationMinutes ?? null,
    tokenNumber: r.tokenNumber,
    tokenLabel: r.tokenLabel,
    queueOrder: r.queueOrder,
    queuePriority: r.queuePriority,
    status: r.status,
    bookingSource: r.bookingSource,
    feeSettlementMethod: r.feeSettlementMethod,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    notes: r.notes,
  }));
}

/**
 * 1-Tap Staff Walk-In Booking:
 * Atomically debits the fixed platform booking fee from the clinic's prepaid wallet
 * and acquires the strict PostgreSQL `btree_gist` 1-person-per-slot exclusion lock.
 */
export async function createWalkInWithWallet(params: {
  clinicId: string;
  actorUserId: string;
  doctorId: string;
  serviceId?: string;
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  startsAt: Date;
  endsAt: Date;
  notes?: string;
}): Promise<{ appointmentId: string; tokenLabel: string; balanceAfterPaise: number }> {
  await assertClinicEntitlement(params.clinicId, {
    feature: "ONLINE_BOOKING",
    requireWrite: true,
    checkNewBookingQuota: true,
  });

  const assignment = await prisma.clinicDoctorAssignment.findUnique({
    where: {
      clinicId_doctorId: {
        clinicId: params.clinicId,
        doctorId: params.doctorId,
      },
    },
    select: { isActive: true, cabinLabel: true },
  });

  if (!assignment || !assignment.isActive) {
    throw new QueueEngineError(
      "DOCTOR_NOT_IN_CLINIC",
      "Selected doctor is not active in this clinic.",
      404
    );
  }

  const clinic = await prisma.clinic.findUniqueOrThrow({
    where: { id: params.clinicId },
    select: { bookingFeePaise: true },
  });
  const fee = clinic.bookingFeePaise;
  const phoneDigest = hashPhone(params.patientPhone);
  const phoneEnc = encryptPhi(params.patientPhone);
  const queueDate = new Date(params.startsAt.toISOString().slice(0, 10));

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // Atomic conditional debit prevents negative balance under concurrent staff clicks.
        const debitedWallets = await tx.$queryRaw<
          Array<{ id: string; balancePaise: number }>
        >`
          UPDATE "clinic_wallets"
          SET "balancePaise" = "balancePaise" - ${fee}, "updatedAt" = now()
          WHERE "clinicId" = ${params.clinicId} AND "balancePaise" >= ${fee}
          RETURNING "id", "balancePaise"
        `;

        if (debitedWallets.length === 0) {
          throw new QueueEngineError(
            "INSUFFICIENT_WALLET_CREDITS",
            "Prepaid walk-in wallet balance is too low. Top up wallet credits or let the patient scan the desk QR to pay directly.",
            402
          );
        }
        const wallet = debitedWallets[0];

        let clinicPatient = await tx.clinicPatient.findFirst({
          where: {
            clinicId: params.clinicId,
            phoneHash: phoneDigest,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!clinicPatient) {
          clinicPatient = await tx.clinicPatient.create({
            data: {
              clinicId: params.clinicId,
              fullName: params.patientName,
              email: params.patientEmail ?? null,
              phoneHash: phoneDigest,
              phoneEncrypted: phoneEnc,
            },
            select: { id: true },
          });
        }

        const queueAgg = await tx.appointment.aggregate({
          where: { clinicId: params.clinicId, queueDate },
          _max: { tokenNumber: true, queueOrder: true },
        });
        const nextToken = (queueAgg._max.tokenNumber ?? 0) + 1;
        const nextOrder = (queueAgg._max.queueOrder ?? 0) + 1;
        const tokenLabel = `W-${String(nextToken).padStart(2, "0")}`;

        const appointment = await tx.appointment.create({
          data: {
            clinicId: params.clinicId,
            doctorId: params.doctorId,
            serviceId: params.serviceId ?? null,
            clinicPatientId: clinicPatient.id,
            bookedByUserId: params.actorUserId,
            bookingSource: "WALK_IN",
            feeSettlementMethod: "DESK_WALLET",
            status: "CHECKED_IN",
            startsAt: params.startsAt,
            endsAt: params.endsAt,
            idempotencyKey: `walkin_${crypto.randomUUID()}`,
            queueDate,
            queueOrder: nextOrder,
            tokenNumber: nextToken,
            tokenLabel,
            cabinLabel: assignment.cabinLabel,
            bookingFeePaise: fee,
            checkedInAt: new Date(),
            notes: params.notes ?? null,
          },
          select: { id: true },
        });

        await tx.walletLedgerEntry.create({
          data: {
            walletId: wallet.id,
            clinicId: params.clinicId,
            appointmentId: appointment.id,
            entryType: "WALK_IN_FEE_DEBIT",
            amountPaise: -fee,
            balanceAfterPaise: wallet.balancePaise,
            description: `Walk-in slot fee (${tokenLabel})`,
            createdByUserId: params.actorUserId,
          },
        });

        await tx.clinicSubscription.updateMany({
          where: { clinicId: params.clinicId, planTier: "TRIAL" },
          data: { trialBookingsUsed: { increment: 1 } },
        });

        return {
          appointmentId: appointment.id,
          tokenLabel,
          balanceAfterPaise: wallet.balancePaise,
        };
      },
      { timeout: 15000 }
    );

    await recordAuditLog({
      clinicId: params.clinicId,
      actorUserId: params.actorUserId,
      action: "WALK_IN_CREATED_VIA_WALLET",
      resourceType: "Appointment",
      resourceId: result.appointmentId,
      details: { tokenLabel: result.tokenLabel, feePaise: fee },
    });

    invalidateClinicPatientIndex(params.clinicId);
    publishDoctorSlotUpdate(params.doctorId, queueDate.toISOString().slice(0, 10));
    void publishClinicTvUpdate(params.clinicId, queueDate);

    return result;
  } catch (err) {
    if (err instanceof QueueEngineError) throw err;
    if (
      err instanceof Prisma.PrismaClientKnownRequestError ||
      (err instanceof Error &&
        /23P01|appointments_single_person_slot_excl|exclusion constraint/i.test(
          err.message
        ))
    ) {
      throw new QueueEngineError(
        "SLOT_CONFLICT",
        "This doctor already has an overlapping booking for that time slot.",
        409
      );
    }
    throw err;
  }
}

/**
 * Persists a drag-and-drop queue order atomically for the clinic & queueDate.
 */
export async function reorderClinicQueue(params: {
  clinicId: string;
  actorUserId: string;
  queueDate: Date;
  orderedAppointmentIds: string[];
}): Promise<QueueItemDTO[]> {
  await assertClinicEntitlement(params.clinicId, { requireWrite: true });

  if (params.orderedAppointmentIds.length === 0) {
    throw new QueueEngineError(
      "INVALID_QUEUE_REORDER",
      "At least one appointment ID is required.",
      400
    );
  }

  const uniqueIds = new Set(params.orderedAppointmentIds);
  if (uniqueIds.size !== params.orderedAppointmentIds.length) {
    throw new QueueEngineError(
      "INVALID_QUEUE_REORDER",
      "Duplicate appointment IDs in reorder list.",
      400
    );
  }

  await prisma.$transaction(
    async (tx) => {
      const owned = await tx.appointment.findMany({
        where: {
          clinicId: params.clinicId,
          queueDate: params.queueDate,
          id: { in: params.orderedAppointmentIds },
          status: { in: ["CONFIRMED", "CHECKED_IN", "IN_CONSULTATION"] },
        },
        select: { id: true },
      });

      if (owned.length !== params.orderedAppointmentIds.length) {
        throw new QueueEngineError(
          "INVALID_QUEUE_REORDER",
          "One or more appointments do not belong to this clinic's active queue.",
          403
        );
      }

      for (let i = 0; i < params.orderedAppointmentIds.length; i++) {
        await tx.appointment.update({
          where: { id: params.orderedAppointmentIds[i] },
          data: { queueOrder: i + 1 },
        });
      }
    },
    { timeout: 15000 }
  );

  await recordAuditLog({
    clinicId: params.clinicId,
    actorUserId: params.actorUserId,
    action: "QUEUE_REORDERED",
    resourceType: "ClinicQueue",
    details: {
      queueDate: params.queueDate.toISOString().slice(0, 10),
      count: params.orderedAppointmentIds.length,
    },
  });

  void publishClinicTvUpdate(params.clinicId, params.queueDate);

  return getClinicQueue(params.clinicId, params.queueDate);
}

/**
 * Transitions the doctor consultation stage (START, NEXT, PREVIOUS, COMPLETE),
 * ensures an Encounter row exists for the active consultation, and fans out
 * live Waiting Room TV updates immediately over SSE.
 */
export async function transitionDoctorQueue(params: {
  clinicId: string;
  actorUserId: string;
  doctorId?: string | null;
  queueDate: Date;
  action: "START" | "NEXT" | "PREVIOUS" | "COMPLETE";
  appointmentId?: string;
}): Promise<{
  activeAppointmentId: string | null;
  activeEncounterId: string | null;
  queue: QueueItemDTO[];
  completedQueue: QueueItemDTO[];
}> {
  await assertClinicEntitlement(params.clinicId, { requireWrite: true });

  const now = new Date();
  let activeAppointmentId: string | null = null;
  let activeEncounterId: string | null = null;

  await prisma.$transaction(
    async (tx) => {
      const todayRows = await tx.appointment.findMany({
        where: {
          clinicId: params.clinicId,
          queueDate: params.queueDate,
          ...(params.doctorId ? { doctorId: params.doctorId } : {}),
          status: {
            in: ["CONFIRMED", "CHECKED_IN", "IN_CONSULTATION", "COMPLETED"],
          },
        },
        orderBy: [{ queueOrder: "asc" }, { startsAt: "asc" }],
        select: {
          id: true,
          doctorId: true,
          clinicPatientId: true,
          status: true,
          completedAt: true,
        },
      });

      const currentInConsult = todayRows.find(
        (r) => r.status === "IN_CONSULTATION"
      );
      const waitingRows = todayRows.filter(
        (r) => r.status === "CONFIRMED" || r.status === "CHECKED_IN"
      );
      const completedRows = todayRows.filter((r) => r.status === "COMPLETED");

      let targetRow: (typeof todayRows)[number] | undefined;

      if (params.action === "START") {
        targetRow = params.appointmentId
          ? todayRows.find((r) => r.id === params.appointmentId)
          : waitingRows[0] ?? currentInConsult;

        if (!targetRow) {
          throw new QueueEngineError(
            "QUEUE_ITEM_NOT_FOUND",
            "No patient is currently waiting in the queue.",
            404
          );
        }

        if (currentInConsult && currentInConsult.id !== targetRow.id) {
          await tx.appointment.update({
            where: { id: currentInConsult.id },
            data: { status: "CHECKED_IN" },
          });
        }
      } else if (params.action === "NEXT") {
        const toComplete = params.appointmentId
          ? todayRows.find((r) => r.id === params.appointmentId)
          : currentInConsult;

        if (toComplete) {
          await tx.appointment.update({
            where: { id: toComplete.id },
            data: { status: "COMPLETED", completedAt: now },
          });
          await tx.encounter.updateMany({
            where: { appointmentId: toComplete.id, completedAt: null },
            data: { completedAt: now },
          });
        }

        targetRow = waitingRows.find((r) => r.id !== toComplete?.id);
      } else if (params.action === "PREVIOUS") {
        const lastCompleted = completedRows[completedRows.length - 1];
        if (!lastCompleted) {
          throw new QueueEngineError(
            "QUEUE_ITEM_NOT_FOUND",
            "No earlier completed consultation found for today.",
            404
          );
        }
        if (currentInConsult && currentInConsult.id !== lastCompleted.id) {
          await tx.appointment.update({
            where: { id: currentInConsult.id },
            data: { status: "CHECKED_IN" },
          });
        }
        targetRow = lastCompleted;
      } else if (params.action === "COMPLETE") {
        const toComplete = params.appointmentId
          ? todayRows.find((r) => r.id === params.appointmentId)
          : currentInConsult;
        if (toComplete) {
          await tx.appointment.update({
            where: { id: toComplete.id },
            data: { status: "COMPLETED", completedAt: now },
          });
          await tx.encounter.updateMany({
            where: { appointmentId: toComplete.id, completedAt: null },
            data: { completedAt: now },
          });
        }
      }

      if (targetRow) {
        await tx.appointment.update({
          where: { id: targetRow.id },
          data: { status: "IN_CONSULTATION" },
        });
        activeAppointmentId = targetRow.id;

        const existingEnc = await tx.encounter.findUnique({
          where: { appointmentId: targetRow.id },
          select: { id: true },
        });
        if (existingEnc) {
          activeEncounterId = existingEnc.id;
        } else {
          const createdEnc = await tx.encounter.create({
            data: {
              clinicId: params.clinicId,
              appointmentId: targetRow.id,
              doctorId: targetRow.doctorId,
              clinicPatientId: targetRow.clinicPatientId,
            },
            select: { id: true },
          });
          activeEncounterId = createdEnc.id;
        }
      }
    },
    { timeout: 15000 }
  );

  await recordAuditLog({
    clinicId: params.clinicId,
    actorUserId: params.actorUserId,
    action: `QUEUE_CONSULT_${params.action}`,
    resourceType: "Appointment",
    resourceId: activeAppointmentId ?? params.appointmentId,
    details: { queueDate: params.queueDate.toISOString().slice(0, 10) },
  });

  await publishClinicTvUpdate(params.clinicId, params.queueDate);

  const allRows = await getClinicQueue(params.clinicId, params.queueDate, {
    includeCompleted: true,
  });

  return {
    activeAppointmentId,
    activeEncounterId,
    queue: allRows.filter((r) => r.status !== "COMPLETED"),
    completedQueue: allRows.filter((r) => r.status === "COMPLETED"),
  };
}

/**
 * Path 2 & 3 Walk-In QR Hold:
 * Locks a 7-minute HELD slot under PostgreSQL `btree_gist` exclusion so the
 * walk-in patient can scan & pay the fixed platform fee directly on their phone.
 */
export async function createWalkInQrHold(params: {
  clinicId: string;
  actorUserId: string;
  doctorId: string;
  serviceId?: string;
  patientName: string;
  patientPhone: string;
  patientEmail?: string;
  startsAt: Date;
  endsAt: Date;
  notes?: string;
}): Promise<{
  appointmentId: string;
  holdExpiresAt: string;
  feePaise: number;
  qrPayPath: string;
}> {
  await assertClinicEntitlement(params.clinicId, {
    feature: "ONLINE_BOOKING",
    requireWrite: true,
    checkNewBookingQuota: true,
  });

  const assignment = await prisma.clinicDoctorAssignment.findUnique({
    where: {
      clinicId_doctorId: {
        clinicId: params.clinicId,
        doctorId: params.doctorId,
      },
    },
    select: { isActive: true, cabinLabel: true },
  });

  if (!assignment || !assignment.isActive) {
    throw new QueueEngineError(
      "DOCTOR_NOT_IN_CLINIC",
      "Selected doctor is not active in this clinic.",
      404
    );
  }

  const clinic = await prisma.clinic.findUniqueOrThrow({
    where: { id: params.clinicId },
    select: { slug: true, bookingFeePaise: true },
  });

  const phoneDigest = hashPhone(params.patientPhone);
  const phoneEnc = encryptPhi(params.patientPhone);
  const queueDate = new Date(params.startsAt.toISOString().slice(0, 10));
  const holdExpiresAt = new Date(Date.now() + 7 * 60 * 1000);

  try {
    const appointment = await prisma.$transaction(
      async (tx) => {
        let clinicPatient = await tx.clinicPatient.findFirst({
          where: {
            clinicId: params.clinicId,
            phoneHash: phoneDigest,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!clinicPatient) {
          clinicPatient = await tx.clinicPatient.create({
            data: {
              clinicId: params.clinicId,
              fullName: params.patientName,
              email: params.patientEmail ?? null,
              phoneHash: phoneDigest,
              phoneEncrypted: phoneEnc,
            },
            select: { id: true },
          });
        }

        return tx.appointment.create({
          data: {
            clinicId: params.clinicId,
            doctorId: params.doctorId,
            serviceId: params.serviceId ?? null,
            clinicPatientId: clinicPatient.id,
            bookedByUserId: params.actorUserId,
            bookingSource: "WALK_IN",
            feeSettlementMethod: "DESK_QR",
            status: "HELD",
            startsAt: params.startsAt,
            endsAt: params.endsAt,
            holdExpiresAt,
            idempotencyKey: `walkin_qr_${crypto.randomUUID()}`,
            queueDate,
            cabinLabel: assignment.cabinLabel,
            bookingFeePaise: clinic.bookingFeePaise,
            notes: params.notes ?? null,
          },
          select: { id: true },
        });
      },
      { timeout: 15000 }
    );

    await recordAuditLog({
      clinicId: params.clinicId,
      actorUserId: params.actorUserId,
      action: "WALK_IN_QR_HOLD_CREATED",
      resourceType: "Appointment",
      resourceId: appointment.id,
      details: { feePaise: clinic.bookingFeePaise },
    });

    publishDoctorSlotUpdate(params.doctorId, queueDate.toISOString().slice(0, 10));

    return {
      appointmentId: appointment.id,
      holdExpiresAt: holdExpiresAt.toISOString(),
      feePaise: clinic.bookingFeePaise,
      qrPayPath: `/c/${clinic.slug}/walkin?hold=${encodeURIComponent(appointment.id)}`,
    };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError ||
      (err instanceof Error &&
        /23P01|appointments_single_person_slot_excl|exclusion constraint/i.test(
          err.message
        ))
    ) {
      throw new QueueEngineError(
        "SLOT_CONFLICT",
        "This doctor already has an overlapping booking for that time slot.",
        409
      );
    }
    throw err;
  }
}
