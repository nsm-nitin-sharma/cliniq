"use client";

import { Check, Lock } from "lucide-react";
import type {
  EntitlementSnapshot,
  PlanFeatureKey,
} from "@/lib/entitlement-types";
import { usePlanFeature } from "@/lib/usePlanFeature";

interface PlanEntitlementPanelProps {
  entitlements: EntitlementSnapshot;
  activeDoctors: number;
  activeStaff: number;
}

const MONITORED_FEATURES: PlanFeatureKey[] = [
  "ONLINE_BOOKING",
  "VOICE_AI_NIKO",
  "WAITING_ROOM_TV",
  "DIRECT_EMAIL_RX",
  "FULL_DATA_EXPORT",
  "UNLIMITED_BOOKINGS",
  "GOOGLE_REVIEWS_SYNC",
];

export function PlanEntitlementPanel({
  entitlements,
  activeDoctors,
  activeStaff,
}: PlanEntitlementPanelProps) {
  const plan = usePlanFeature(entitlements);

  return (
    <section className="rounded-[24px] bg-surface border border-rule astryx-float-shadow p-6 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[19px] font-semibold text-ink">
            Plan &amp; Seat Entitlements
          </h2>
          <p className="text-[13.5px] text-muted">
            {plan.planTier === "TRIAL"
              ? plan.readOnlyMode
                ? "Limited 7-day trial ended — read-only grace mode active."
                : `${plan.daysLeftInTrial} day(s) remaining on 7-day limited trial.`
              : "Cliniq Pro workspace unlocked."}
          </p>
        </div>

        <span className="px-3.5 py-1 rounded-full bg-pill text-pill-ink text-[12px] font-medium">
          {plan.planTier === "TRIAL" ? "Limited Trial" : "Cliniq Pro"}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-workbench border border-rule p-4">
          <p className="text-[12px] text-muted">Doctor seats</p>
          <p className="cliniq-heading-face text-[22px] font-bold text-ink tabular-nums mt-1">
            {activeDoctors} / {plan.maxDoctors}
          </p>
        </div>
        <div className="rounded-2xl bg-workbench border border-rule p-4">
          <p className="text-[12px] text-muted">Front-desk staff</p>
          <p className="cliniq-heading-face text-[22px] font-bold text-ink tabular-nums mt-1">
            {activeStaff} / {plan.maxStaff}
          </p>
        </div>
        <div className="rounded-2xl bg-workbench border border-rule p-4">
          <p className="text-[12px] text-muted">Bookings used</p>
          <p className="cliniq-heading-face text-[22px] font-bold text-ink tabular-nums mt-1">
            {plan.planTier === "TRIAL"
              ? `${plan.trialBookingsUsed} / ${plan.trialBookingQuota}`
              : "Unlimited"}
          </p>
        </div>
      </div>

      <ul className="grid sm:grid-cols-2 gap-3 text-[13.5px]">
        {MONITORED_FEATURES.map((key) => {
          const enabled = plan.canUse(key);
          return (
            <li
              key={key}
              className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border ${
                enabled
                  ? "border-rule bg-workbench text-ink"
                  : "border-rule bg-surface text-muted"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {enabled ? (
                  <Check
                    className="h-4 w-4 text-brand shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Lock
                    className="h-4 w-4 text-muted shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{plan.featureLabel(key)}</span>
              </span>
              {!enabled && (
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-brand shrink-0">
                  Pro
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
