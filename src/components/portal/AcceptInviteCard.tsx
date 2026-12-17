"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";

interface AcceptInviteCardProps {
  token: string;
  clinicName: string;
  roleLabel: string;
}

export function AcceptInviteCard({
  token,
  clinicName,
  roleLabel,
}: AcceptInviteCardProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function acceptInvite() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/clinic/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Unable to accept clinic invitation.");
        setLoading(false);
        return;
      }
      router.push(json.redirectTo ?? "/dashboard");
      router.refresh();
    } catch {
      setError("Network error while joining clinic.");
      setLoading(false);
    }
  }

  return (
    <div className="rounded-[22px] bg-ice border border-rule p-6 space-y-4">
      <div className="space-y-1">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
          Clinic team invitation
        </p>
        <h2 className="text-[20px] font-semibold text-ink">
          Join {clinicName} as {roleLabel}
        </h2>
        <p className="text-[14px] text-muted">
          Accept this invite to access your team&apos;s workspace with role-scoped
          permissions.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-surface px-3 py-2 text-[13px] text-ink">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={acceptInvite}
        disabled={loading}
        className="h-10 px-5 rounded-full bg-pill text-pill-ink text-[13.5px] font-medium hover:opacity-90 disabled:opacity-65 inline-flex items-center gap-2 cliniq-control"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{loading ? "Joining workspace..." : "Accept & enter workspace"}</span>
      </button>
    </div>
  );
}
