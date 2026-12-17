"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, X } from "lucide-react";
import { useLandingViewer } from "@/components/landing/ViewerProvider";
import type { AuthRoleIntent } from "@/lib/viewer-types";

interface PricingSectionProps {
  onOpenDialog: (
    mode: "google" | "search",
    authRole?: AuthRoleIntent
  ) => void;
}

export function PricingSection({ onOpenDialog }: PricingSectionProps) {
  const [yearly, setYearly] = useState(true);
  const prefersReducedMotion = useReducedMotion();
  const proPrice = yearly ? 1999 : 2499;

  return (
    <section
      id="pricing"
      className="bg-surface py-16 sm:py-20 px-6 transition-colors duration-300"
    >
      <div className="max-w-[1200px] mx-auto space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2 text-left">
            <h2 className="cliniq-heading-face text-[2.1rem] sm:text-[2.65rem] font-bold text-ink">
              Simple clinic pricing
            </h2>
            <p className="text-[15px] text-muted">
              Start with a 7-day limited-feature trial, then upgrade to Cliniq Pro.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto p-1 rounded-full bg-recessed border border-rule self-start">
            <button
              type="button"
              onClick={() => setYearly(true)}
              className={`relative px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors duration-150 ${
                yearly ? "text-white" : "text-muted hover:text-ink"
              }`}
            >
              {yearly && (
                <motion.span
                  layoutId="cliniq-billing-pill"
                  aria-hidden="true"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: "spring", stiffness: 500, damping: 36 }
                  }
                  className="absolute inset-0 rounded-full bg-brand pointer-events-none"
                />
              )}
              <span className="relative z-10">Yearly (save 20%)</span>
            </button>
            <button
              type="button"
              onClick={() => setYearly(false)}
              className={`relative px-4 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors duration-150 ${
                !yearly ? "text-white" : "text-muted hover:text-ink"
              }`}
            >
              {!yearly && (
                <motion.span
                  layoutId="cliniq-billing-pill"
                  aria-hidden="true"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: "spring", stiffness: 500, damping: 36 }
                  }
                  className="absolute inset-0 rounded-full bg-brand pointer-events-none"
                />
              )}
              <span className="relative z-10">Monthly</span>
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-12 gap-6 items-stretch">
          {/* Free 7-day trial */}
          <div className="md:col-span-5 rounded-[24px] bg-workbench border border-rule p-8 flex flex-col justify-between transition-colors duration-300">
            <div className="space-y-5">
              <div>
                <h3 className="text-[20px] font-semibold text-ink">
                  Free trial
                </h3>
                <p className="text-[14px] text-muted mt-1">
                  7-day limited-feature trial only. Requires Cliniq Pro afterward.
                </p>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="cliniq-heading-face text-[2.75rem] font-bold text-ink tabular-nums">
                  ₹0
                </span>
                <span className="text-[14px] text-muted">for 7 days</span>
              </div>

              <ul className="space-y-3 text-[14px] text-ink pt-2">
                {[
                  { label: "Limited Cliniq access for 7 days", included: true },
                  {
                    label: "Shareable clinic & doctor booking links",
                    included: true,
                  },
                  { label: "Google login & desktop clinic app", included: true },
                  { label: "Voice Agentic AI copilot: Niko", included: false },
                ].map((item) => (
                  <li key={item.label} className="flex items-start gap-2.5">
                    {item.included ? (
                      <Check
                        aria-hidden="true"
                        className="h-4 w-4 text-brand shrink-0 mt-0.5"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <X
                        aria-hidden="true"
                        className="h-4 w-4 text-muted shrink-0 mt-0.5"
                        strokeWidth={1.75}
                      />
                    )}
                    <span className={item.included ? undefined : "text-muted"}>
                      {!item.included && (
                        <span className="sr-only">Not included: </span>
                      )}
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <Suspense
              fallback={
                <button
                  type="button"
                  onClick={() => onOpenDialog("google", "doctor")}
                  className="mt-8 h-10 w-full rounded-full bg-pill hover:opacity-90 text-pill-ink text-[13.5px] font-medium cliniq-control"
                >
                  Start 7-day trial
                </button>
              }
            >
              <PricingTrialCTA onOpenDialog={onOpenDialog} />
            </Suspense>
          </div>

          {/* Paid Cliniq Pro */}
          <div className="md:col-span-7 rounded-[24px] bg-ice border border-rule p-8 flex flex-col justify-between transition-colors duration-300">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[20px] font-semibold text-ink">
                  Cliniq Pro
                </h3>
                <span className="px-3 py-1 rounded-full bg-card-elevated text-brand text-[12px] font-semibold">
                  Up to 3 doctors and 1 staff
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={proPrice}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="cliniq-heading-face text-[2.75rem] font-bold text-ink tabular-nums inline-block"
                  >
                    ₹{proPrice.toLocaleString("en-IN")}
                  </motion.span>
                </AnimatePresence>
                <span className="text-[14px] text-muted">
                  / month {yearly ? "billed yearly" : "billed monthly"}
                </span>
              </div>

              <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-[14px] text-ink pt-2">
                {[
                  "Unlimited bookings & durations",
                  "Voice Agentic AI copilot: Niko",
                  "Live waiting room TV display",
                  "Full EHR, dosages & Rx PDFs",
                  "Send prescription directly to patients by mail",
                  "Separate controls for doctors & front desk",
                  "Google Reviews profile sync",
                  "Full control over data",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="h-4 w-4 text-brand shrink-0 mt-0.5"
                      strokeWidth={1.75}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Suspense
              fallback={
                <button
                  type="button"
                  onClick={() => onOpenDialog("google", "doctor")}
                  className="mt-8 h-10 w-full rounded-full bg-pill hover:opacity-90 text-pill-ink text-[13.5px] font-medium cliniq-control"
                >
                  Get Cliniq Pro
                </button>
              }
            >
              <PricingProCTA yearly={yearly} onOpenDialog={onOpenDialog} />
            </Suspense>
          </div>
        </div>

        <p className="text-[13px] text-muted">
          Patients pay a fixed platform booking fee to lock their slot.
        </p>
      </div>
    </section>
  );
}

function PricingTrialCTA({
  onOpenDialog,
}: {
  onOpenDialog: (
    mode: "google" | "search",
    authRole?: AuthRoleIntent
  ) => void;
}) {
  const viewer = useLandingViewer();
  const btnClass =
    "mt-8 h-10 w-full rounded-full bg-pill hover:opacity-90 text-pill-ink text-[13.5px] font-medium inline-flex items-center justify-center cliniq-control";

  if (viewer.kind === "patient") {
    return (
      <button
        type="button"
        onClick={() => onOpenDialog("search")}
        className={btnClass}
      >
        Search doctor
      </button>
    );
  }
  if (viewer.kind === "doctor_no_plan") {
    return (
      <Link href="/onboarding?plan=trial" className={btnClass}>
        Start 7-day trial
      </Link>
    );
  }
  if (viewer.kind === "clinic_member") {
    return (
      <Link href={viewer.workspacePath} className={btnClass}>
        Open dashboard
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpenDialog("google", "doctor")}
      className={btnClass}
    >
      Start 7-day trial
    </button>
  );
}

function PricingProCTA({
  yearly,
  onOpenDialog,
}: {
  yearly: boolean;
  onOpenDialog: (
    mode: "google" | "search",
    authRole?: AuthRoleIntent
  ) => void;
}) {
  const viewer = useLandingViewer();
  const btnClass =
    "mt-8 h-10 w-full rounded-full bg-pill hover:opacity-90 text-pill-ink text-[13.5px] font-medium inline-flex items-center justify-center cliniq-control";

  if (viewer.kind === "patient") {
    return (
      <Link href="/profile" className={btnClass}>
        Go to profile
      </Link>
    );
  }
  if (viewer.kind === "doctor_no_plan") {
    return (
      <Link
        href={`/onboarding?plan=pro&cycle=${yearly ? "yearly" : "monthly"}`}
        className={btnClass}
      >
        Get Cliniq Pro
      </Link>
    );
  }
  if (viewer.kind === "clinic_member") {
    return (
      <Link href={viewer.workspacePath} className={btnClass}>
        Manage workspace
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpenDialog("google", "doctor")}
      className={btnClass}
    >
      Get Cliniq Pro
    </button>
  );
}
