"use client";

import { useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Mic, RotateCcw, Tv } from "lucide-react";

type PromptId = "dose" | "bp" | "queue";

interface VoicePrompt {
  id: PromptId;
  quote: string;
  scope: string;
  reply: string;
}

const VOICE_PROMPTS: VoicePrompt[] = [
  {
    id: "dose",
    quote: "Decrease Metformin from 500 to 200 mg",
    scope: "This patient only",
    reply: "Updated Rahul Verma's Metformin to 200 mg.",
  },
  {
    id: "bp",
    quote: "Set sitting blood pressure to 130/85",
    scope: "Active chart",
    reply: "Logged 130/85 mmHg on today's visit.",
  },
  {
    id: "queue",
    quote: "Call Ananya Sharma next to Room 1",
    scope: "Whole clinic",
    reply: "Synced Ananya Sharma onto Waiting Room TV.",
  },
];

export function MeetNikoSection() {
  const [nikoWave, setNikoWave] = useState(false);
  const [activePrompt, setActivePrompt] = useState<PromptId>("dose");
  const prefersReducedMotion = useReducedMotion();

  const current =
    VOICE_PROMPTS.find((p) => p.id === activePrompt) ?? VOICE_PROMPTS[0];
  const doseUpdated = activePrompt === "dose";
  const bpUpdated = activePrompt === "bp";
  const queueUpdated = activePrompt === "queue";

  return (
    <section
      id="meet-niko"
      className="bg-surface pt-16 sm:pt-22 pb-16 sm:pb-20 px-6 transition-colors duration-300"
    >
      <div className="max-w-[1200px] mx-auto space-y-10">
        {/* Left-Aligned Section Heading */}
        <div className="max-w-[560px] space-y-2.5 text-left">
          <h2 className="cliniq-heading-face text-[2.1rem] sm:text-[2.65rem] font-bold text-ink">
            Meet Niko
          </h2>
          <p className="cliniq-body text-[15px] text-muted">
            Your doctor&apos;s hands-free clinic assistant. Speak naturally to
            edit only the open patient chart, or run whole-clinic updates in
            real time.
          </p>
        </div>

        {/* Spatial Orbit Composition: Prompts Left | Registered Niko Center | Live Split Outcomes Right */}
        <div className="rounded-[36px] bg-ice border border-rule p-6 sm:p-10 lg:p-12 relative overflow-hidden transition-colors duration-300">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-6 items-center relative z-10">
            {/* Left Orbit: Interactive Spoken Prompts */}
            <div className="lg:col-span-4 space-y-3.5">
              <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-card-elevated border border-rule astryx-float-shadow">
                <div className="relative h-6 w-6 shrink-0">
                  <Image
                    src="/mascot/niko/niko-listening-transparent.png"
                    alt="Niko listening"
                    fill
                    sizes="24px"
                    className="object-contain"
                  />
                </div>
                <span className="text-[12px] font-medium text-ink">
                  Tap a voice command
                </span>
              </div>

              <div className="space-y-2.5">
                {VOICE_PROMPTS.map((item, idx) => {
                  const selected = activePrompt === item.id;
                  const staggerClass =
                    idx === 0
                      ? "lg:mr-2"
                      : idx === 1
                        ? "lg:ml-3 lg:-mr-2"
                        : "lg:mr-1";

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActivePrompt(item.id)}
                      className={`relative w-full text-left rounded-2xl p-4 border transition-colors duration-200 flex items-start gap-3 astryx-float-shadow cliniq-control ${staggerClass} ${
                        selected
                          ? "bg-card-elevated border-brand"
                          : "bg-card-elevated/90 border-rule hover:border-brand/40"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="cliniq-niko-active"
                          aria-hidden="true"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0.01 }
                              : { type: "spring", stiffness: 460, damping: 34 }
                          }
                          className="absolute inset-0 rounded-2xl ring-2 ring-brand/20 pointer-events-none"
                        />
                      )}
                      <span
                        className={`mt-0.5 h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                          selected
                            ? "bg-brand text-white"
                            : "bg-recessed text-ink"
                        }`}
                      >
                        {item.id === "queue" ? (
                          <Tv className="h-3.5 w-3.5" strokeWidth={1.75} />
                        ) : (
                          <Mic className="h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="text-[13.5px] font-semibold text-ink leading-snug">
                          &ldquo;{item.quote}&rdquo;
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              item.id === "queue"
                                ? "bg-[var(--cliniq-hold)]"
                                : "bg-brand"
                            }`}
                          />
                          <span>{item.scope}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Center Orbit: Pure Pixel-Locked Niko (No outer card, zero jump on hover) */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center relative py-2">
              <div
                aria-hidden="true"
                className="niko-stage-halo absolute inset-0 pointer-events-none"
              />

              {/* Compact reply bubble floating smoothly above shoulder */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={current.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="mb-2 rounded-full bg-card-elevated border border-rule px-3.5 py-1.5 astryx-float-shadow inline-flex items-center gap-2 text-[12px] font-medium text-ink relative z-20"
                >
                  <Check
                    className="h-3.5 w-3.5 text-brand shrink-0"
                    strokeWidth={2}
                  />
                  <span>{current.reply}</span>
                </motion.div>
              </AnimatePresence>

              <div
                role="button"
                tabIndex={0}
                onClick={() => setNikoWave((w) => !w)}
                onMouseEnter={() => setNikoWave(true)}
                onMouseLeave={() => setNikoWave(false)}
                onFocus={() => setNikoWave(true)}
                onBlur={() => setNikoWave(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setNikoWave((w) => !w);
                  }
                }}
                aria-label="Niko the Cliniq assistant bear"
                className="relative w-[270px] h-[270px] sm:w-[310px] sm:h-[310px] select-none cursor-pointer focus-visible:outline-none z-10"
              >
                <motion.div
                  aria-hidden={nikoWave}
                  animate={{ opacity: nikoWave ? 0 : 1 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.2,
                    delay: nikoWave ? 0.05 : 0,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="absolute inset-0 pointer-events-none"
                >
                  <Image
                    src="/mascot/niko/niko-idle-transparent.png"
                    alt="Niko, the Cliniq assistant bear"
                    fill
                    priority
                    sizes="(max-width: 640px) 270px, 310px"
                    className="object-contain object-bottom"
                  />
                </motion.div>

                <motion.div
                  aria-hidden={!nikoWave}
                  animate={{ opacity: nikoWave ? 1 : 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.2,
                    delay: nikoWave ? 0 : 0.04,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="absolute inset-0 pointer-events-none"
                >
                  <Image
                    src="/mascot/niko/niko-wave-transparent.png"
                    alt=""
                    fill
                    priority
                    sizes="(max-width: 640px) 270px, 310px"
                    className="object-contain object-bottom"
                  />
                </motion.div>
              </div>

              <div
                aria-hidden="true"
                className="niko-floor-shadow w-44 h-4 -mt-3 rounded-full"
              />
            </div>

            {/* Right Orbit: Split Scope Outcome Stack (Patient Chart vs Whole Clinic) */}
            <div className="lg:col-span-4 space-y-3.5">
              {/* Patient Chart Scope Card */}
              <div
                className={`rounded-[22px] bg-card-elevated border p-5 astryx-float-shadow transition-colors duration-200 space-y-3.5 lg:-ml-2 ${
                  !queueUpdated ? "border-brand" : "border-rule opacity-80"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-medium text-brand">
                      Active patient chart
                    </div>
                    <div className="text-[16px] font-bold text-ink">
                      Rahul Verma
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-bento-pill text-ink text-[11px] font-medium">
                    Scoped safely
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-xl p-3 border transition-colors ${
                      doseUpdated
                        ? "bg-bento-pill/65 border-brand/40"
                        : "bg-workbench border-rule"
                    }`}
                  >
                    <div className="text-[11px] text-muted">Metformin</div>
                    <div className="font-mono text-[15px] font-bold text-ink tabular-nums mt-0.5">
                      {doseUpdated ? "200 mg" : "500 mg"}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl p-3 border transition-colors ${
                      bpUpdated
                        ? "bg-bento-pill/65 border-brand/40"
                        : "bg-workbench border-rule"
                    }`}
                  >
                    <div className="text-[11px] text-muted">Sitting BP</div>
                    <div className="font-mono text-[15px] font-bold text-ink tabular-nums mt-0.5">
                      {bpUpdated ? "130/85" : "138/88"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Clinic-Wide Queue Scope Card */}
              <div
                className={`rounded-[22px] bg-tv text-white border p-5 astryx-float-shadow transition-colors duration-200 space-y-2 lg:ml-3 ${
                  queueUpdated ? "border-brand" : "border-white/10 opacity-85"
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Waiting room screen</span>
                  <span>{queueUpdated ? "Called now" : "Up next"}</span>
                </div>
                <div className="text-[17px] font-bold text-white">
                  {queueUpdated ? "Ananya Sharma" : "Rahul Verma"}
                </div>
                <div className="flex items-center justify-between text-[12px] text-slate-300">
                  <span>
                    {queueUpdated
                      ? "Heading to Room 1"
                      : "Next up: Ananya Sharma"}
                  </span>
                  {activePrompt !== "dose" && (
                    <button
                      type="button"
                      onClick={() => setActivePrompt("dose")}
                      className="inline-flex items-center gap-1 text-[11.5px] text-[var(--cliniq-dark-blue)] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
