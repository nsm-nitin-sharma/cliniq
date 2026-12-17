"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { Lock, LogOut, ShieldCheck } from "lucide-react";
import type { EntitlementSnapshot } from "@/lib/entitlement-types";

interface PortalChromeProps {
  clinicName?: string;
  roleLabel: string;
  userEmail: string;
  entitlements?: EntitlementSnapshot;
}

export function PortalChrome({
  clinicName,
  roleLabel,
  userEmail,
  entitlements,
}: PortalChromeProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-surface/85 backdrop-blur-xl">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" className="shrink-0 inline-flex items-center">
            <Image
              src="/brand/cliniq-logo.png"
              alt="Cliniq"
              width={26}
              height={26}
              className="h-6.5 w-6.5 object-contain"
            />
          </Link>
          <div className="h-4 w-px bg-rule hidden sm:block" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-semibold text-ink truncate">
                {clinicName ?? "Cliniq Workspace"}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-ice text-brand text-[11px] font-semibold uppercase tracking-[0.04em] shrink-0">
                {roleLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {entitlements && (
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium tabular-nums ${
                entitlements.readOnlyMode
                  ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                  : "bg-recessed text-ink"
              }`}
            >
              {entitlements.readOnlyMode ? (
                <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} />
              )}
              {entitlements.planTier === "TRIAL"
                ? entitlements.readOnlyMode
                  ? "Trial expired · Read-only"
                  : `${entitlements.daysLeftInTrial}d left · Limited trial`
                : "Cliniq Pro Active"}
            </span>
          )}

          <span className="hidden lg:inline text-[12.5px] text-muted max-w-[180px] truncate">
            {userEmail}
          </span>

          <button
            type="button"
            onClick={() => signOut({ redirectTo: "/" })}
            className="h-8 px-3.5 rounded-full bg-recessed hover:bg-secondary-pill text-[12.5px] font-medium text-ink inline-flex items-center gap-1.5 cliniq-control"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {entitlements?.readOnlyMode && (
        <div className="bg-amber-500/10 border-t border-amber-500/25 px-4 py-2 text-center text-[12.5px] text-ink">
          Your 7-day limited trial has ended. Existing clinic records remain
          safely readable — upgrade to{" "}
          <span className="font-semibold">Cliniq Pro</span> to resume bookings and
          edits.
        </div>
      )}
    </header>
  );
}
