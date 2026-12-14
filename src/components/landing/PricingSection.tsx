"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Check, Sparkles, Shield } from "lucide-react";

interface PricingSectionProps {
  onOpenAuthModal: (mode: "google" | "demo") => void;
}

export function PricingSection({ onOpenAuthModal }: PricingSectionProps) {
  const [yearly, setYearly] = useState(true);

  const proPrice = yearly ? 1199 : 1499;

  return (
    <section id="pricing" className="py-20 sm:py-28 px-4 sm:px-6 bg-white">
      <div className="max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#0f766e]">
            Simple, Transparent Clinic Plans
          </span>
          <h2 className="heading-type text-3xl sm:text-5xl font-bold text-[#0f172a]">
            Start free. Scale when you&apos;re ready.
          </h2>
          <p className="text-[#475569] text-sm sm:text-base">
            Every clinic can launch on the Starter plan for free. Upgrade to
            Cliniq Pro to unlock Voice AI, Live TV Queue, and full EHR.
          </p>

          {/* Billing Cycle Toggle */}
          <div className="pt-3 flex items-center justify-center gap-3">
            <div className="inline-flex items-center p-1 rounded-2xl bg-slate-100 border border-slate-200/70">
              <button
                type="button"
                onClick={() => setYearly(false)}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all tactile-press ${
                  !yearly
                    ? "bg-white text-[#0f172a] shadow-xs"
                    : "text-[#475569]"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setYearly(true)}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 tactile-press ${
                  yearly
                    ? "bg-white text-[#0f172a] shadow-xs"
                    : "text-[#475569]"
                }`}
              >
                <span>Yearly</span>
                <span className="px-1.5 py-0.5 rounded-md bg-[#0f766e]/10 text-[#0f766e] text-[10px]">
                  Save 20%
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          {/* Free Starter Plan */}
          <div className="rounded-3xl border border-slate-200 bg-[#f8f9fa] p-7 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-[#0f172a]">
                  Starter (Free)
                </h3>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-200/70 text-[#475569]">
                  Limited Trial &amp; Core
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] mt-2">
                Ideal for solo doctors testing online booking and shareable
                links.
              </p>

              <div className="my-6 flex items-baseline gap-1">
                <span className="text-4xl font-bold text-[#0f172a] tabular-nums">
                  ₹0
                </span>
                <span className="text-sm text-[#475569]">/ month</span>
              </div>

              <ul className="space-y-3 text-sm text-[#334155]">
                {[
                  "1 Doctor profile & shareable booking link",
                  "Up to 30 appointments / month",
                  "Zero-double-booking slot lock engine",
                  "Google Login for clinic & patients",
                  "Basic patient list & appointment status",
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-[#0f766e] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuthModal("google")}
              className="mt-8 w-full py-3.5 rounded-2xl bg-white border border-slate-300 hover:border-slate-400 text-[#0f172a] font-semibold text-sm shadow-xs tactile-press"
            >
              Start Free with Google
            </button>
          </div>

          {/* Paid Pro Plan */}
          <motion.div
            whileHover={{ y: -2 }}
            transition={{ type: "spring", bounce: 0, duration: 0.3 }}
            className="rounded-3xl bg-[#0b0f14] text-white p-7 sm:p-8 flex flex-col justify-between relative overflow-hidden border border-teal-500/30 shadow-2xl"
          >
            <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#0f766e]/25 blur-3xl pointer-events-none" />

            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  Cliniq Pro
                </h3>
                <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30">
                  <Sparkles className="h-3 w-3" />
                  Full Enterprise Suite
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-2">
                Everything a modern clinic needs to run on autopilot.
              </p>

              <div className="my-6 flex items-baseline gap-1.5">
                <span className="text-4xl font-bold text-white tabular-nums">
                  ₹{proPrice.toLocaleString("en-IN")}
                </span>
                <span className="text-sm text-slate-400">/ month</span>
              </div>

              <ul className="space-y-3 text-sm text-slate-200">
                {[
                  "Unlimited appointments & custom service durations",
                  "Voice Agentic AI Copilot (Patient-scoped + Global)",
                  "Live Waiting Room TV Display & Mobile Tracker",
                  "Full Patient EHR: Vitals, Meds, Dosage History & Rx PDF",
                  "Multi-Staff RBAC & Chrome Installable PWA App",
                  "Razorpay payment collection & Google Reviews sync",
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuthModal("google")}
              className="mt-8 w-full py-3.5 rounded-2xl bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold text-sm shadow-lg shadow-teal-950/50 flex items-center justify-center gap-2 tactile-press"
            >
              <Shield className="h-4 w-4" />
              <span>Enroll Clinic in Pro</span>
            </button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
