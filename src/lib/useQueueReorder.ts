"use client";

import { useCallback, useState } from "react";
import type { QueueItemDTO } from "@/lib/queue-engine";

/**
 * Headless drag-and-drop & keyboard queue reordering hook with optimistic updates
 * and automatic rollback on server rejection. Ready for Staff Queue UI integration.
 */
export function useQueueReorder(
  initialItems: QueueItemDTO[],
  queueDate: string
) {
  const [items, setItems] = useState<QueueItemDTO[]>(initialItems);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const moveItem = useCallback(
    async (fromIndex: number, toIndex: number) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= items.length ||
        toIndex >= items.length
      ) {
        return;
      }

      const previous = items;
      const reordered = [...items];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);

      const normalized = reordered.map((entry, idx) => ({
        ...entry,
        queueOrder: idx + 1,
      }));

      setItems(normalized);
      setSaving(true);
      setError(null);

      try {
        const res = await fetch("/api/staff/queue/reorder", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            queueDate,
            orderedAppointmentIds: normalized.map((item) => item.id),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setItems(previous);
          setError(json.error ?? "Unable to save new queue order.");
          setSaving(false);
          return;
        }
        if (Array.isArray(json.items)) {
          setItems(json.items);
        }
        setSaving(false);
      } catch {
        setItems(previous);
        setError("Network error while saving queue order.");
        setSaving(false);
      }
    },
    [items, queueDate]
  );

  return {
    items,
    setItems,
    moveItem,
    saving,
    error,
  };
}
