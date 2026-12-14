"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Tv,
  Lock,
  FileText,
  MonitorDown,
  Star,
  ArrowRight,
  CheckCircle2,
  Activity,
  Pill,
} from "lucide-react";

const QUEUE_TOKENS = [
  { token: "A-04", cabin: "Cabin 2", doctor: "Dr. Meera Iyer", wait: "Now" },
  { token: "A-05", cabin: "Cabin 2", doctor: "Dr. Meera Iyer", wait: "~8m" },
  { token: "A-06", cabin: "Cabin 1", doctor: "Dr. Arjun Rao", wait: "~14m" },
  { token: "A-07", cabin: "Cabin 2", doctor: "Dr. Meera Iyer", wait: "~22m" },
];

export function FeaturesBento() {
  const [queueOffset, setQueueOffset] = useState(0);

  const currentToken = QUEUE_TOKENS[queueOffset % QUEUE_TOKENS.length];
  const nextOne = QUEUE_TOKENS[(queueOffset + 1) % QUEUE_TOKENS.length];
  const nextTwo = QUEUE_TOKENS[(queueOffset + 2) % QUEUE_TOKENS.length];

  return (
    <section id="features" className="py-20 sm:py-28 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-12 space-y-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#0f766e]">
            Built for Real Clinics Under Real Load
          </span>
          <h2 className="heading-type text-3xl sm:text-5xl font-bold text-[#0f172a]">
            Every detail thoughtfully engineered.
          </h2>
          <p className="text-[#475569] text-sm sm:text-base">
            From waiting room TVs to Chrome-installable staff dashboards and
            Razorpay-secured slots — nothing is generic, nothing is bolted on.
          </p>
        </div>

        {/* Bento Grid */}
        <div className="grid md:grid-cols-12 gap-5">
          {/* Card 1: Live Waiting Room TV Display */}
          <div className="md:col-span-7 glass-card rounded-3xl p-6 flex flex-col justify-between overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f766e] mb-1">
                  <Tv className="h-4 w-4" />
                  Live Waiting Room TV (/tv/your-clinic)
                </div>
                <h3 className="text-xl font-bold text-[#0f172a]">
                  Calm, real-time token display.
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQueueOffset((q) => q + 1)}
                className="px-3.5 py-2 rounded-xl bg-[#0f766e] hover:bg-[#115e59] text-white text-xs font-semibold inline-flex items-center gap-1.5 tactile-press"
              >
                <span>Call Next Token</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Simulated Dark TV Screen */}
            <div className="rounded-2xl bg-[#0b0f14] text-white p-5 border border-slate-800 shadow-inner">
              <div className="flex items-center justify-between text-[11px] text-slate-400 pb-3 border-b border-white/10">
                <span className="font-semibold text-teal-400">
                  AURA HEART &amp; CARE CLINIC
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE SSE SYNC
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-4 items-center">
                <div className="rounded-2xl bg-teal-500/15 border border-teal-400/30 p-4">
                  <div className="text-[10px] uppercase tracking-wider text-teal-300 font-semibold">
                    Now Serving
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentToken.token}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                    >
                      <div className="text-4xl font-bold font-mono tabular-nums text-white mt-1">
                        {currentToken.token}
                      </div>
                      <div className="text-xs text-slate-300 mt-1">
                        {currentToken.cabin} · {currentToken.doctor}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="space-y-2">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Up Next
                  </div>
                  {[nextOne, nextTwo].map((item) => (
                    <div
                      key={item.token}
                      className="flex items-center justify-between rounded-xl bg-white/[0.05] px-3 py-2 text-xs"
                    >
                      <span className="font-mono font-bold tabular-nums text-white">
                        {item.token}
                      </span>
                      <span className="text-slate-400">{item.cabin}</span>
                      <span className="text-amber-300 font-medium tabular-nums">
                        {item.wait}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Zero Double-Booking Engine */}
          <div className="md:col-span-5 glass-card rounded-3xl p-6 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1d4ed8] mb-1">
                <Lock className="h-4 w-4" />
                Supabase PostgreSQL GiST Lock
              </div>
              <h3 className="text-xl font-bold text-[#0f172a]">
                Double-booking is physically impossible.
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] mt-2 leading-relaxed">
                A 50-minute service reserves{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 text-[#0f172a] font-mono text-[11px]">
                  [10:00, 10:50)
                </code>{" "}
                + buffer at the database exclusion layer. Concurrent requests
                get an instant, clean conflict response.
              </p>
            </div>

            <div className="mt-6 space-y-2.5">
              <div className="rounded-2xl bg-[#0f766e]/10 border border-[#0f766e]/25 p-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0f172a]">
                  Patient A · Razorpay Paid
                </span>
                <span className="font-mono font-semibold text-[#0f766e] tabular-nums">
                  10:00 – 10:50
                </span>
              </div>
              <div className="rounded-2xl bg-red-50 border border-red-200/80 p-3 flex items-center justify-between text-xs">
                <span className="font-medium text-red-700">
                  Patient B · Concurrent Attempt
                </span>
                <span className="font-mono font-semibold text-red-600">
                  409 BLOCKED
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Rich Patient EHR & Digital Rx */}
          <div className="md:col-span-5 glass-card rounded-3xl p-6 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] mb-1">
                <FileText className="h-4 w-4" />
                Complete Patient EHR &amp; Branded Rx
              </div>
              <h3 className="text-xl font-bold text-[#0f172a]">
                Full clinical history in one glance.
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] mt-2 leading-relaxed">
                Demographics, allergies, active medications, dosage audit
                trails, vitals trends, lab uploads, and 1-click printable PDF
                prescriptions.
              </p>
            </div>

            <div className="mt-5 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0f172a]">
                  <Pill className="h-3.5 w-3.5 text-[#0f766e]" />
                  Metformin 200mg
                </span>
                <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full text-[10px] font-semibold">
                  Dosage Updated
                </span>
              </div>
              <div className="flex items-center justify-between text-[#475569]">
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-[#1d4ed8]" />
                  BP 130/85 · SpO2 98%
                </span>
                <span className="tabular-nums">Today</span>
              </div>
            </div>
          </div>

          {/* Card 4: Chrome Installable Web App + Google Reviews */}
          <div className="md:col-span-7 glass-card rounded-3xl p-6 flex flex-col justify-between">
            <div className="grid sm:grid-cols-2 gap-5 items-center h-full">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d97706]">
                  <MonitorDown className="h-4 w-4" />
                  Chrome Installable Web App (PWA)
                </div>
                <h3 className="text-xl font-bold text-[#0f172a]">
                  Install on your clinic desk in 1 click.
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  Doctor &amp; Staff dashboards install directly from Chrome
                  onto Windows, Mac, or iPad — launching in their own standalone
                  app window with instant Google Login.
                </p>
                <div className="pt-1 flex items-center gap-2 text-xs font-medium text-[#0f172a]">
                  <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                  <span>Direct Razorpay collection · Route-ready</span>
                </div>
              </div>

              {/* Public Profile + Google Reviews Preview Card */}
              <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-[#0f172a]">
                      Dr. Arjun Rao, MD
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      Cardiology · Indiranagar
                    </div>
                  </div>
                  <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700 text-xs font-bold tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                    4.9
                  </div>
                </div>
                <p className="text-[11px] text-[#475569] italic leading-snug">
                  &ldquo;Booked online in 30 seconds, saw the live token on my
                  phone, zero waiting room chaos.&rdquo; — Google Review
                </p>
                <div className="text-[11px] font-semibold text-[#0f766e]">
                  cliniq.app/d/dr-arjun-rao →
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
