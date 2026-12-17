"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Search, Send, Check, Star } from "lucide-react";
import { useLandingViewer } from "@/components/landing/ViewerProvider";
import type { AuthRoleIntent } from "@/lib/viewer-types";

interface AstryxBentoSectionProps {
  onOpenDialog: (
    mode: "google" | "search",
    authRole?: AuthRoleIntent
  ) => void;
}

export function AstryxBentoSection({ onOpenDialog }: AstryxBentoSectionProps) {
  const [privacyOn, setPrivacyOn] = useState(true);
  const [voiceCmdDone, setVoiceCmdDone] = useState(false);

  return (
    <section id="platform" className="bg-surface pt-12 sm:pt-16 pb-16 sm:pb-20 px-6 transition-colors duration-300">
      <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Column 1: Editorial Lead + Clinic Theme/Profile Ice-Blue Card */}
        <div className="flex flex-col justify-between gap-5">
          <div className="py-2 pr-4 space-y-3">
            <h2 className="cliniq-heading-face text-[2.1rem] sm:text-[2.6rem] font-bold text-ink">
              Start anywhere.
              <br />
              Run smoothly.
              <br />
              Focus more.
            </h2>
            <p className="cliniq-body text-[15px] text-muted max-w-[34ch]">
              A complete clinic operating system built for zero double-booking,
              live waiting rooms, and hands-free charting.
            </p>
          </div>

          {/* Left Bottom Ice-Blue Card: Clinic Profile & Google Reviews */}
          <div className="rounded-[24px] bg-ice p-6 flex flex-col justify-between gap-5 flex-1 transition-colors duration-300">
            <div className="space-y-2">
              <h3 className="text-[19px] font-semibold text-ink">
                Clinic links that build trust
              </h3>
              <p className="text-[14px] text-muted">
                Share your clinic link with services, live 7-day slots, and
                Google Reviews in one place.
              </p>
              <button
                type="button"
                onClick={() => onOpenDialog("search")}
                className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink hover:text-brand pt-1 cliniq-control"
              >
                <span>Explore</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex items-end gap-3 pt-1">
              <div className="flex-1 rounded-2xl bg-card-elevated p-4 astryx-float-shadow space-y-2.5 transition-colors duration-300">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-brand">
                    Dr. Arjun Rao
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-ink">
                    <Star className="h-3 w-3 text-hold" strokeWidth={1.75} />
                    4.9
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[11px] tabular-nums text-ink">
                  <div className="rounded-lg bg-recessed py-1.5">09:30</div>
                  <div className="rounded-lg bg-brand text-white py-1.5">
                    10:30
                  </div>
                  <div className="rounded-lg bg-recessed py-1.5">11:45</div>
                </div>
              </div>

              {/* Swatch palette preview circles (Astryx signature detail) */}
              <div className="flex flex-col gap-2 pb-1 shrink-0">
                <span className="h-5 w-5 rounded-full bg-brand block" />
                <span className="h-5 w-5 rounded-full bg-ivory border border-rule block" />
                <span className="h-5 w-5 rounded-full bg-pill block" />
              </div>
            </div>
          </div>
        </div>

        {/* Column 2: Stacked Ice-Blue Cards (Live Controls + Voice AI Composer) */}
        <div className="flex flex-col gap-5">
          {/* Top Ice-Blue Card: Live Slot & Queue Controls */}
          <div className="rounded-[24px] bg-ice p-6 space-y-5 transition-colors duration-300">
            <div className="space-y-2">
              <h3 className="text-[19px] font-semibold text-ink">
                Zero-collision scheduling
              </h3>
              <p className="text-[14px] text-muted">
                Matches every service duration automatically and locks the exact
                slot during Razorpay checkout so zero double-bookings happen.
              </p>
              <a
                href="#workbench"
                className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink hover:text-brand pt-1"
              >
                <span>Explore</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>

            {/* Interactive Controls directly inside Ice-Blue card (Astryx Screenshot 8 style) */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-recessed text-ink text-[11px] font-medium">
                  Held 07:00
                </span>
                <span className="px-2.5 py-1 rounded-full bg-bento-pill text-ink text-[11px] font-medium">
                  Confirmed
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={privacyOn}
                  aria-label="Toggle privacy initials"
                  onClick={() => setPrivacyOn((p) => !p)}
                  className={`h-6 w-11 rounded-full p-0.5 flex items-center cliniq-control ${
                    privacyOn
                      ? "bg-pill justify-end"
                      : "bg-black/20 justify-start"
                  }`}
                >
                  <span className="h-5 w-5 rounded-full bg-surface block" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href="#workbench"
                  className="h-9 rounded-full bg-bento-pill text-ink text-[13px] font-medium flex items-center justify-center cliniq-control"
                >
                  50 min slot
                </a>
                <Suspense
                  fallback={
                    <button
                      type="button"
                      onClick={() => onOpenDialog("google", "patient")}
                      className="h-9 rounded-full bg-pill text-pill-ink text-[13px] font-medium flex items-center justify-center cliniq-control"
                    >
                      Lock slot
                    </button>
                  }
                >
                  <BentoPrimarySlot onOpenDialog={onOpenDialog} />
                </Suspense>
              </div>

              <button
                type="button"
                onClick={() => onOpenDialog("search")}
                className="w-full h-9 px-3.5 rounded-full bg-card-elevated border border-rule text-[13px] text-muted flex items-center gap-2 text-left whitespace-nowrap cliniq-control"
              >
                <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Search doctors or clinics…</span>
              </button>
            </div>
          </div>

          {/* Bottom Ice-Blue Card: Voice AI Copilot */}
          <div className="rounded-[24px] bg-ice p-6 flex flex-col justify-between gap-5 flex-1 transition-colors duration-300">
            <div className="space-y-2">
              <h3 className="text-[19px] font-semibold text-ink">
                An AI copilot beside your doctor
              </h3>
              <p className="text-[14px] text-muted">
                Speak naturally to update the active patient chart or manage the
                waiting room queue.
              </p>
              <a
                href="#workbench"
                className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink hover:text-brand pt-1"
              >
                <span>Explore</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="relative h-9 w-9 shrink-0">
                  <Image
                    src="/mascot/niko/niko-listening-transparent.png"
                    alt="Niko listening"
                    fill
                    sizes="36px"
                    className="object-contain"
                  />
                </div>
                <span className="text-[12px] text-muted">
                  {voiceCmdDone
                    ? "Updated Metformin to 200 mg for Rahul Verma"
                    : "Try the doctor voice command"}
                </span>
              </div>

              <div className="rounded-full bg-card-elevated p-1.5 pl-4 flex items-center justify-between gap-2 astryx-float-shadow">
                <span className="text-[13px] text-ink truncate">
                  Decrease Metformin 500mg to 200mg
                </span>
                <button
                  type="button"
                  onClick={() => setVoiceCmdDone((v) => !v)}
                  aria-label="Run voice preset"
                  className="h-8 w-8 rounded-full bg-pill text-pill-ink flex items-center justify-center shrink-0 cliniq-control"
                >
                  {voiceCmdDone ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ) : (
                    <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Column 3: Tall Ice-Blue Card — Multi-Surface Product Collage */}
        <div className="rounded-[24px] bg-ice p-6 flex flex-col justify-between gap-6 transition-colors duration-300">
          <div className="space-y-2">
            <h3 className="text-[19px] font-semibold text-ink">
              Ready for every clinic screen
            </h3>
            <p className="text-[14px] text-muted">
              Waiting room TV, doctor EHR, staff check-in desk, and patient
              booking portal, installed in Chrome.
            </p>
            <a
              href="#workbench"
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-ink hover:text-brand pt-1"
            >
              <span>Explore</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
          </div>

          {/* Curated Mini-Window Product Grid (Astryx Right Card Style) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-tv text-white p-3.5 astryx-float-shadow space-y-1 border border-white/10">
              <div className="text-[10px] text-slate-400">Waiting Room TV</div>
              <div className="text-[15px] font-bold text-white leading-tight">
                Rahul Verma
              </div>
              <div className="text-[11px] text-slate-300">
                Up next: Ananya Sharma
              </div>
            </div>

            <div className="rounded-2xl bg-card-elevated p-3.5 astryx-float-shadow space-y-1 border border-rule">
              <div className="text-[10px] text-muted">Active Rx</div>
              <div className="text-[13px] font-semibold text-ink">
                Metformin
              </div>
              <div className="font-mono text-[12px] text-brand font-semibold tabular-nums">
                200 mg · 1-0-1
              </div>
            </div>

            <div className="col-span-2 rounded-2xl bg-card-elevated p-4 astryx-float-shadow space-y-2 border border-rule">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-ink">
                  Rahul Verma · 34M
                </span>
                <span className="text-alert font-medium">
                  Penicillin allergy
                </span>
              </div>
              <div className="text-[11px] text-muted tabular-nums">
                +91 98765 43210, BP 130/85, Branded Rx PDF ready
              </div>
            </div>

            <div className="col-span-2 rounded-2xl bg-recessed p-3.5 flex items-center justify-between text-[12px]">
              <span className="font-medium text-ink">
                Desktop &amp; tablet app
              </span>
              <span className="text-brand font-medium">Google Login</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function BentoPrimarySlot({
  onOpenDialog,
}: {
  onOpenDialog: (
    mode: "google" | "search",
    authRole?: AuthRoleIntent
  ) => void;
}) {
  const viewer = useLandingViewer();
  const btnClass =
    "h-9 rounded-full bg-pill text-pill-ink text-[13px] font-medium flex items-center justify-center cliniq-control";

  if (viewer.kind === "patient") {
    return (
      <Link href="/profile" className={btnClass}>
        Go to profile
      </Link>
    );
  }
  if (viewer.kind === "doctor_no_plan") {
    return (
      <a href="#pricing" className={btnClass}>
        Choose a plan
      </a>
    );
  }
  if (viewer.kind === "clinic_member") {
    return (
      <Link href={viewer.workspacePath} className={btnClass}>
        Dashboard
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpenDialog("google", "patient")}
      className={btnClass}
    >
      Lock slot
    </button>
  );
}
