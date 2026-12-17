import "server-only";
import type { TvPrivacyMode } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { TvBoardPayload, TvQueueEntry } from "@/lib/doctor-types";
import { getClinicEntitlements } from "@/lib/entitlements";
import { ShardedLRUCache } from "@/lib/fast-lookup/sharded-cache";

type TvListener = (payload: TvBoardPayload) => void;

const globalForTv = globalThis as unknown as {
  __cliniqTvListeners?: Map<string, Set<TvListener>>;
  __cliniqTvBoardCache?: ShardedLRUCache<TvBoardPayload>;
};

const tvListeners =
  globalForTv.__cliniqTvListeners ?? new Map<string, Set<TvListener>>();
if (!globalForTv.__cliniqTvListeners) {
  globalForTv.__cliniqTvListeners = tvListeners;
}

const tvBoardCache =
  globalForTv.__cliniqTvBoardCache ??
  new ShardedLRUCache<TvBoardPayload>({ shardCount: 8, maxEntries: 512 });
if (!globalForTv.__cliniqTvBoardCache) {
  globalForTv.__cliniqTvBoardCache = tvBoardCache;
}

export function formatTvDisplayName(
  fullName: string,
  privacyMode: TvPrivacyMode,
  tokenLabel: string | null
): string {
  if (privacyMode === "TOKEN_ONLY") {
    return tokenLabel ?? "Waiting Patient";
  }
  const clean = fullName.trim();
  if (!clean) return tokenLabel ?? "Waiting Patient";
  if (privacyMode === "FULL_NAME") {
    return clean;
  }
  // FIRST_NAME_INITIAL: e.g. "Rahul Verma" -> "Rahul V."
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0];
  const lastInitial = parts[parts.length - 1]?.charAt(0).toUpperCase();
  return lastInitial ? `${parts[0]} ${lastInitial}.` : parts[0];
}

function todayUtcDate(): Date {
  return new Date(new Date().toISOString().slice(0, 10));
}

async function computeTvBoard(
  clinicId: string,
  queueDate: Date = todayUtcDate()
): Promise<TvBoardPayload> {
  const [clinic, activeRows, completedCount] = await Promise.all([
    prisma.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: {
        id: true,
        slug: true,
        name: true,
        tvPrivacyMode: true,
      },
    }),
    prisma.appointment.findMany({
      where: {
        clinicId,
        queueDate,
        status: { in: ["IN_CONSULTATION", "CHECKED_IN", "CONFIRMED"] },
      },
      orderBy: [{ queueOrder: "asc" }, { startsAt: "asc" }],
      take: 14,
      select: {
        id: true,
        status: true,
        tokenLabel: true,
        cabinLabel: true,
        doctor: { select: { displayName: true } },
        clinicPatient: { select: { fullName: true } },
        service: { select: { name: true } },
      },
    }),
    prisma.appointment.count({
      where: {
        clinicId,
        queueDate,
        status: "COMPLETED",
      },
    }),
  ]);

  const toEntry = (row: (typeof activeRows)[number]): TvQueueEntry => ({
    appointmentId: row.id,
    tokenLabel: row.tokenLabel,
    displayName: formatTvDisplayName(
      row.clinicPatient.fullName,
      clinic.tvPrivacyMode,
      row.tokenLabel
    ),
    doctorName: row.doctor.displayName,
    cabinLabel: row.cabinLabel ?? "Consult Room 1",
    serviceName: row.service?.name ?? null,
    status: row.status,
  });

  const inConsultRow = activeRows.find((r) => r.status === "IN_CONSULTATION");
  const waitingRows = activeRows.filter((r) => r.id !== inConsultRow?.id);

  const nowServing = inConsultRow ? toEntry(inConsultRow) : null;
  const upNext = waitingRows.slice(0, 6).map(toEntry);

  const doctorStatus: TvBoardPayload["doctorStatus"] = inConsultRow
    ? "IN_CONSULT"
    : waitingRows.length > 0
      ? "READY"
      : "AWAY";

  return {
    clinicId: clinic.id,
    clinicSlug: clinic.slug,
    clinicName: clinic.name,
    privacyMode: clinic.tvPrivacyMode,
    nowServing,
    upNext,
    waitingCount: waitingRows.length,
    completedTodayCount: completedCount,
    doctorStatus,
    updatedAt: new Date().toISOString(),
  };
}

export async function getClinicTvBoard(
  clinicId: string,
  queueDate?: Date
): Promise<TvBoardPayload> {
  const dateKey = (queueDate ?? todayUtcDate()).toISOString().slice(0, 10);
  const cacheKey = `tv:${clinicId}:${dateKey}`;
  return tvBoardCache.getOrLoad(
    cacheKey,
    () => computeTvBoard(clinicId, new Date(dateKey)),
    3000
  );
}

export async function getClinicTvBoardBySlug(slug: string): Promise<{
  found: boolean;
  clinicId: string | null;
  clinicName: string;
  tvEnabled: boolean;
  board: TvBoardPayload | null;
}> {
  const clinic = await prisma.clinic.findUnique({
    where: { slug, deletedAt: null },
    select: { id: true, name: true },
  });
  if (!clinic) {
    return {
      found: false,
      clinicId: null,
      clinicName: "Cliniq",
      tvEnabled: false,
      board: null,
    };
  }
  const entitlements = await getClinicEntitlements(clinic.id);
  if (!entitlements.features.WAITING_ROOM_TV) {
    return {
      found: true,
      clinicId: clinic.id,
      clinicName: clinic.name,
      tvEnabled: false,
      board: null,
    };
  }
  const board = await getClinicTvBoard(clinic.id);
  return {
    found: true,
    clinicId: clinic.id,
    clinicName: clinic.name,
    tvEnabled: true,
    board,
  };
}

/**
 * Recomputes the TV board once, updates ShardedLRUCache, and fans out
 * over all live SSE streams for the clinic in <1ms (zero DB polling).
 */
export async function publishClinicTvUpdate(
  clinicId: string,
  queueDate?: Date
): Promise<TvBoardPayload> {
  const dateKey = (queueDate ?? todayUtcDate()).toISOString().slice(0, 10);
  const cacheKey = `tv:${clinicId}:${dateKey}`;
  const board = await computeTvBoard(clinicId, new Date(dateKey));
  tvBoardCache.set(cacheKey, board, 5000);

  const listeners = tvListeners.get(clinicId);
  if (listeners && listeners.size > 0) {
    for (const listener of listeners) {
      try {
        listener(board);
      } catch {
        // Closed streams clean themselves up via abort handler.
      }
    }
  }
  return board;
}

export function subscribeClinicTv(
  clinicId: string,
  listener: TvListener
): () => void {
  let set = tvListeners.get(clinicId);
  if (!set) {
    set = new Set();
    tvListeners.set(clinicId, set);
  }
  set.add(listener);

  return () => {
    const current = tvListeners.get(clinicId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      tvListeners.delete(clinicId);
    }
  };
}
