"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Mic,
  Check,
  X,
  RotateCcw,
  AlertTriangle,
  Sparkles,
  UserCheck,
  Globe,
} from "lucide-react";

interface VoiceScenario {
  id: string;
  scope: "patient" | "global";
  command: string;
  actionTitle: string;
  detail: string;
  allergyCheck: string;
  updatedDosage?: string;
  updatedBP?: string;
  updatedComplaint?: string;
  globalToast?: string;
}

const SCENARIOS: VoiceScenario[] = [
  {
    id: "dosage",
    scope: "patient",
    command: "Decrease Metformin from 500mg to 200mg",
    actionTitle: "Update Active Prescription · Rahul Verma",
    detail: "Metformin HCl: 500mg → 200mg (1-0-1, After food)",
    allergyCheck: "No conflict with Penicillin allergy",
    updatedDosage: "200mg",
  },
  {
    id: "vitals",
    scope: "patient",
    command: "Set BP to 130 over 85 and add dry cough for 3 days",
    actionTitle: "Update Vitals & SOAP Note · Rahul Verma",
    detail: "BP: 130/85 mmHg · Chief Complaint: Dry cough (3 days)",
    allergyCheck: "Vitals logged with voice timestamp",
    updatedBP: "130/85",
    updatedComplaint: "Dry cough (3 days)",
  },
  {
    id: "queue",
    scope: "global",
    command: "Call the next patient in queue",
    actionTitle: "Global Queue Action · Cabin 1",
    detail: "Advance queue: Call Token A-05 (Priya Nair) to Cabin 1",
    allergyCheck: "Broadcasts to Waiting Room TV instantly",
    globalToast: "Token A-05 (Priya Nair) called to Cabin 1",
  },
  {
    id: "block",
    scope: "global",
    command: "Block my schedule tomorrow after 4 PM",
    actionTitle: "Global Schedule Override",
    detail: "Block tomorrow 16:00 – 21:00 (No public slots)",
    allergyCheck: "0 existing bookings impacted",
    globalToast: "Tomorrow 4:00 PM onwards blocked",
  },
];

export function VoiceAIShowcase() {
  const [activeScenario, setActiveScenario] = useState<VoiceScenario | null>(
    SCENARIOS[0]
  );
  const [isListening, setIsListening] = useState(false);
  const [dosage, setDosage] = useState("500mg");
  const [bp, setBp] = useState("138/88");
  const [complaint, setComplaint] = useState("Routine diabetes follow-up");
  const [toast, setToast] = useState<string | null>(null);

  const triggerScenario = (scenario: VoiceScenario) => {
    setIsListening(true);
    setActiveScenario(null);
    setTimeout(() => {
      setIsListening(false);
      setActiveScenario(scenario);
    }, 550);
  };

  const confirmAction = () => {
    if (!activeScenario) return;
    if (activeScenario.updatedDosage) setDosage(activeScenario.updatedDosage);
    if (activeScenario.updatedBP) setBp(activeScenario.updatedBP);
    if (activeScenario.updatedComplaint)
      setComplaint(activeScenario.updatedComplaint);
    if (activeScenario.globalToast) setToast(activeScenario.globalToast);
    else setToast(`Confirmed: ${activeScenario.detail}`);
    setActiveScenario(null);
  };

  const resetDemo = () => {
    setDosage("500mg");
    setBp("138/88");
    setComplaint("Routine diabetes follow-up");
    setToast(null);
    setActiveScenario(SCENARIOS[0]);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "BUTTON"
      ) {
        // Only intercept when section is roughly in view
        const el = document.getElementById("voice-ai");
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.7 && rect.bottom > 100) {
          e.preventDefault();
          triggerScenario(SCENARIOS[0]);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <section
      id="voice-ai"
      className="py-20 sm:py-28 px-4 sm:px-6 bg-[#0b0f14] text-white relative overflow-hidden"
    >
      {/* Subtle dark ambient glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[340px] bg-[#0f766e]/20 blur-[120px] pointer-events-none" />

      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/25 text-teal-300 text-xs font-semibold">
            <Mic className="h-3.5 w-3.5" />
            Cliniq Copilot · Hands-Free Agentic AI
          </span>
          <h2 className="heading-type text-3xl sm:text-5xl font-bold">
            Speak naturally.{" "}
            <span className="text-teal-400">Your chart updates itself.</span>
          </h2>
          <p className="text-slate-400 text-sm sm:text-base">
            Patient-scoped commands only touch the chart on your screen. Global
            commands manage your queue and schedule — always with instant
            visual confirmation and allergy safety checks.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Sample Voice Commands */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Click a voice command to simulate
            </div>
            {SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => triggerScenario(sc)}
                className="text-left p-4 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition-colors tactile-press group"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      sc.scope === "patient"
                        ? "bg-teal-500/20 text-teal-300"
                        : "bg-blue-500/20 text-blue-300"
                    }`}
                  >
                    {sc.scope === "patient" ? (
                      <UserCheck className="h-3 w-3" />
                    ) : (
                      <Globe className="h-3 w-3" />
                    )}
                    {sc.scope === "patient"
                      ? "Active Patient Scope"
                      : "Global Clinic Scope"}
                  </span>
                  <Mic className="h-3.5 w-3.5 text-slate-500 group-hover:text-teal-400 transition-colors" />
                </div>
                <div className="text-sm font-medium text-slate-100">
                  &ldquo;{sc.command}&rdquo;
                </div>
              </button>
            ))}

            <button
              type="button"
              onClick={resetDemo}
              className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white self-start px-2 py-1"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Chart
            </button>
          </div>

          {/* Right: Simulated Doctor Chart + Dynamic Island Voice Orb */}
          <div className="lg:col-span-7 glass-dark rounded-3xl p-5 sm:p-6 flex flex-col justify-between relative">
            {/* Patient Header */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold text-white">
                      Rahul Verma
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-white/10 text-slate-300 tabular-nums">
                      34M · ID #CLQ-409
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    +91 98765 43210 · Indiranagar, Bengaluru
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Allergy: Penicillin
                </div>
              </div>

              {/* Chart Grid */}
              <div className="grid sm:grid-cols-2 gap-3 my-4">
                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Active Medication
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="font-semibold text-sm text-white">
                      Metformin HCl
                    </span>
                    <motion.span
                      key={dosage}
                      initial={{ scale: 1.2, color: "#5eead4" }}
                      animate={{ scale: 1, color: "#2dd4bf" }}
                      className="font-mono font-bold text-base tabular-nums"
                    >
                      {dosage}
                    </motion.span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    1-0-1 · After food
                  </div>
                </div>

                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Latest Vitals (BP)
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="font-semibold text-sm text-white">
                      Blood Pressure
                    </span>
                    <motion.span
                      key={bp}
                      initial={{ scale: 1.2, color: "#5eead4" }}
                      animate={{ scale: 1, color: "#ffffff" }}
                      className="font-mono font-bold text-base tabular-nums"
                    >
                      {bp}
                    </motion.span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    mmHg · Sitting
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 mb-4">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Chief Complaint
                </div>
                <div className="text-sm text-slate-200 mt-1">{complaint}</div>
              </div>
            </div>

            {/* Dynamic Island Staged Action Card */}
            <div className="pt-2">
              <AnimatePresence mode="wait">
                {isListening ? (
                  <motion.div
                    key="listening"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="rounded-2xl bg-teal-500/15 border border-teal-400/30 p-3.5 flex items-center gap-3"
                  >
                    <span className="h-3 w-3 rounded-full bg-teal-400 animate-ping" />
                    <span className="text-sm font-medium text-teal-200">
                      Listening &amp; parsing clinical intent...
                    </span>
                  </motion.div>
                ) : activeScenario ? (
                  <motion.div
                    key={activeScenario.id}
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                    className="rounded-2xl bg-slate-900/95 border border-teal-400/35 p-4 shadow-xl"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          {activeScenario.actionTitle}
                        </div>
                        <div className="text-sm font-medium text-white">
                          {activeScenario.detail}
                        </div>
                        <div className="text-[11px] text-emerald-400">
                          ✓ {activeScenario.allergyCheck}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveScenario(null)}
                          className="h-8 w-8 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-300 tactile-press"
                          aria-label="Cancel staged action"
                        >
                          <X className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={confirmAction}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0f766e] hover:bg-[#115e59] text-white text-xs font-semibold tactile-press"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Confirm
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  toast && (
                    <motion.div
                      key="toast"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl bg-emerald-500/15 border border-emerald-400/30 px-4 py-2.5 text-xs font-medium text-emerald-300"
                    >
                      ✓ {toast}
                    </motion.div>
                  )
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
