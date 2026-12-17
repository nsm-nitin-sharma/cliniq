"use client";

import { useState, type FormEvent } from "react";
import { Copy, Check, Loader2, UserPlus } from "lucide-react";

interface TeamInviteFormProps {
  disabled?: boolean;
}

export function TeamInviteForm({ disabled = false }: TeamInviteFormProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"DOCTOR" | "RECEPTION_STAFF">("RECEPTION_STAFF");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (disabled || loading) return;
    setLoading(true);
    setError(null);
    setInviteLink(null);

    try {
      const res = await fetch("/api/clinic/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Unable to create invitation.");
        setLoading(false);
        return;
      }
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      setInviteLink(`${origin}${json.invitePath}`);
      setEmail("");
      setLoading(false);
    } catch {
      setError("Network error while creating team invite.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6">
          <label htmlFor="invite-email" className="sr-only">
            Team member Google email
          </label>
          <input
            id="invite-email"
            type="email"
            required
            disabled={disabled}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="doctor-or-staff@gmail.com"
            className="w-full h-10 px-3.5 rounded-xl border border-rule bg-workbench text-[13.5px] text-ink placeholder:text-muted focus:outline-none focus:border-brand disabled:opacity-60"
          />
        </div>

        <div className="sm:col-span-3">
          <label htmlFor="invite-role" className="sr-only">
            Role
          </label>
          <select
            id="invite-role"
            disabled={disabled}
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "DOCTOR" | "RECEPTION_STAFF")
            }
            className="w-full h-10 px-3 rounded-xl border border-rule bg-workbench text-[13.5px] text-ink focus:outline-none focus:border-brand disabled:opacity-60"
          >
            <option value="RECEPTION_STAFF">Front-desk Staff</option>
            <option value="DOCTOR">Doctor</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={disabled || loading}
          className="sm:col-span-3 h-10 px-4 rounded-full bg-pill text-pill-ink text-[13px] font-medium hover:opacity-90 disabled:opacity-55 inline-flex items-center justify-center gap-1.5 cliniq-control"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Invite</span>
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-[13px] text-ink"
        >
          {error}
        </p>
      )}

      {inviteLink && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rule bg-ice px-3.5 py-2.5 text-[12.5px]">
          <span className="text-ink truncate font-mono">{inviteLink}</span>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(inviteLink);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="px-2.5 py-1 rounded-full bg-surface border border-rule text-ink font-medium inline-flex items-center gap-1 shrink-0"
          >
            {copied ? (
              <Check className="h-3 w-3 text-brand" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copied ? "Copied" : "Copy link"}</span>
          </button>
        </div>
      )}
    </form>
  );
}
