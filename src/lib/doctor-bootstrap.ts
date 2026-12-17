import "server-only";
import { prisma } from "@/lib/db";
import type { DoctorWorkspaceBootstrap } from "@/lib/doctor-types";
import { getClinicEntitlements } from "@/lib/entitlements";
import { getClinicQueue } from "@/lib/queue-engine";
import type { ClinicActorContext } from "@/lib/rbac";

export async function loadDoctorWorkspaceBootstrap(
  actor: ClinicActorContext,
  queueDateStr?: string
): Promise<DoctorWorkspaceBootstrap> {
  const isoDate = queueDateStr ?? new Date().toISOString().slice(0, 10);
  const queueDate = new Date(isoDate);

  const [
    clinicRow,
    entitlements,
    allQueue,
    doctorAssignment,
    teamRows,
    invitationRows,
    walletRow,
  ] = await Promise.all([
    prisma.clinic.findUniqueOrThrow({
      where: { id: actor.clinicId },
      select: {
        id: true,
        slug: true,
        name: true,
        city: true,
        state: true,
        phone: true,
        tvPrivacyMode: true,
        bookingFeePaise: true,
        rxHeaderText: true,
        rxFooterText: true,
      },
    }),
    getClinicEntitlements(actor.clinicId),
    getClinicQueue(actor.clinicId, queueDate, { includeCompleted: true }),
    prisma.clinicDoctorAssignment.findFirst({
      where: {
        clinicId: actor.clinicId,
        isActive: true,
        ...(actor.doctorId ? { doctorId: actor.doctorId } : {}),
      },
      orderBy: { isPrimaryClinic: "desc" },
      select: {
        cabinLabel: true,
        doctor: {
          select: {
            id: true,
            slug: true,
            displayName: true,
            qualifications: true,
            specialty: true,
            registrationNumber: true,
            consultationFeePaise: true,
            defaultSlotBufferMinutes: true,
          },
        },
      },
    }),
    prisma.clinicMembership.findMany({
      where: { clinicId: actor.clinicId },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        role: true,
        isActive: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            doctorProfile: {
              select: {
                specialty: true,
                clinicAssignments: {
                  where: { clinicId: actor.clinicId },
                  select: { cabinLabel: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    }),
    prisma.clinicInvitation.findMany({
      where: { clinicId: actor.clinicId, acceptedAt: null },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
      },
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

  const activeDoctorId = doctorAssignment?.doctor.id ?? actor.doctorId;

  const [services, weeklySchedules, overrides] = activeDoctorId
    ? await Promise.all([
        prisma.service.findMany({
          where: { clinicId: actor.clinicId, doctorId: activeDoctorId },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            name: true,
            description: true,
            durationMinutes: true,
            bufferAfterMinutes: true,
            pricePaise: true,
            colorTag: true,
            isActive: true,
          },
        }),
        prisma.weeklySchedule.findMany({
          where: { clinicId: actor.clinicId, doctorId: activeDoctorId },
          orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
          select: {
            id: true,
            dayOfWeek: true,
            startMinute: true,
            endMinute: true,
            isActive: true,
          },
        }),
        prisma.scheduleOverride.findMany({
          where: {
            clinicId: actor.clinicId,
            doctorId: activeDoctorId,
            overrideDate: { gte: queueDate },
          },
          orderBy: { overrideDate: "asc" },
          take: 30,
          select: {
            id: true,
            overrideDate: true,
            isDayOff: true,
            startMinute: true,
            endMinute: true,
            reason: true,
          },
        }),
      ])
    : [[], [], []];

  const fee = Math.max(1, clinicRow.bookingFeePaise);

  return {
    clinic: clinicRow,
    actor: {
      userId: actor.userId,
      email: actor.email,
      name: actor.name,
      image: actor.image,
      role: actor.role,
    },
    doctor: doctorAssignment
      ? {
          ...doctorAssignment.doctor,
          cabinLabel: doctorAssignment.cabinLabel,
        }
      : null,
    entitlements,
    queueDate: isoDate,
    queue: allQueue.filter((q) => q.status !== "COMPLETED"),
    completedQueue: allQueue.filter((q) => q.status === "COMPLETED"),
    services,
    weeklySchedules,
    overrides: overrides.map((o) => ({
      ...o,
      overrideDate: o.overrideDate.toISOString().slice(0, 10),
    })),
    team: teamRows.map((m) => ({
      membershipId: m.id,
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      image: m.user.image,
      role: m.role,
      isActive: m.isActive,
      specialty: m.user.doctorProfile?.specialty ?? null,
      cabinLabel: m.user.doctorProfile?.clinicAssignments[0]?.cabinLabel ?? null,
    })),
    invitations: invitationRows.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      expiresAt: inv.expiresAt.toISOString(),
      acceptedAt: inv.acceptedAt ? inv.acceptedAt.toISOString() : null,
      createdAt: inv.createdAt.toISOString(),
    })),
    wallet: {
      balancePaise: walletRow.balancePaise,
      feePerWalkInPaise: clinicRow.bookingFeePaise,
      remainingWalkInCredits: Math.floor(walletRow.balancePaise / fee),
      isLowBalance: walletRow.balancePaise < walletRow.lowBalanceThresholdPaise,
      recentLedger: walletRow.ledgerEntries.map((l) => ({
        id: l.id,
        entryType: l.entryType,
        amountPaise: l.amountPaise,
        balanceAfterPaise: l.balanceAfterPaise,
        description: l.description,
        createdAt: l.createdAt.toISOString(),
      })),
    },
  };
}
