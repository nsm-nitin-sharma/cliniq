import "server-only";
import { ShardedLRUCache } from "@/lib/fast-lookup/sharded-cache";

export interface SlotBroadcastEvent {
  type: "slots_changed" | "ping";
  doctorId: string;
  affectedDateIso: string;
  updatedAt: string;
}

export interface DayAvailabilitySnapshot {
  dateIso: string;
  dayOfWeek: number;
  isOpen: boolean;
  reasonClosed: string | null;
  windowLabel: string | null;
  slots: Array<{
    startsAt: string;
    endsAt: string;
    label: string;
    period: "morning" | "afternoon" | "evening";
  }>;
}

type SlotListener = (event: SlotBroadcastEvent) => void;

const globalForBooking = globalThis as unknown as {
  __cliniqDoctorPublicCache?: ShardedLRUCache<unknown>;
  __cliniqAvailabilityCache?: ShardedLRUCache<DayAvailabilitySnapshot[]>;
  __cliniqSlotListeners?: Map<string, Set<SlotListener>>;
};

export const doctorPublicCache =
  globalForBooking.__cliniqDoctorPublicCache ??
  new ShardedLRUCache<unknown>({ shardCount: 16, maxEntries: 1024 });
if (!globalForBooking.__cliniqDoctorPublicCache) {
  globalForBooking.__cliniqDoctorPublicCache = doctorPublicCache;
}

export const availabilityCache =
  globalForBooking.__cliniqAvailabilityCache ??
  new ShardedLRUCache<DayAvailabilitySnapshot[]>({
    shardCount: 32,
    maxEntries: 4096,
  });
if (!globalForBooking.__cliniqAvailabilityCache) {
  globalForBooking.__cliniqAvailabilityCache = availabilityCache;
}

const slotListeners =
  globalForBooking.__cliniqSlotListeners ?? new Map<string, Set<SlotListener>>();
if (!globalForBooking.__cliniqSlotListeners) {
  globalForBooking.__cliniqSlotListeners = slotListeners;
}

export function subscribeDoctorSlots(
  doctorId: string,
  listener: SlotListener
): () => void {
  let set = slotListeners.get(doctorId);
  if (!set) {
    set = new Set<SlotListener>();
    slotListeners.set(doctorId, set);
  }
  set.add(listener);

  return () => {
    const existing = slotListeners.get(doctorId);
    if (!existing) return;
    existing.delete(listener);
    if (existing.size === 0) {
      slotListeners.delete(doctorId);
    }
  };
}

export function publishDoctorSlotUpdate(
  doctorId: string,
  affectedDateIso: string
): void {
  // Invalidate cached availability globally so next query computes crisp free slots.
  availabilityCache.clear();

  const subs = slotListeners.get(doctorId);
  if (!subs || subs.size === 0) return;

  const event: SlotBroadcastEvent = {
    type: "slots_changed",
    doctorId,
    affectedDateIso,
    updatedAt: new Date().toISOString(),
  };

  for (const listener of subs) {
    try {
      listener(event);
    } catch {
      // ignore disconnected listeners cleanly
    }
  }
}

export function invalidateDoctorPublicCache(doctorSlug?: string | null): void {
  if (doctorSlug) {
    doctorPublicCache.delete(`slug:${doctorSlug}`);
  } else {
    doctorPublicCache.clear();
  }
  availabilityCache.clear();
}
