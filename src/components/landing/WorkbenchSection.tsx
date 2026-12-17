"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mic,
  RotateCcw,
  Tv,
  X,
} from "lucide-react";

type WorkbenchTab = "voice" | "booking" | "queue" | "ehr";

const MODES: { id: WorkbenchTab; label: string }[] = [
  { id: "voice", label: "Doctor voice AI" },
  { id: "booking", label: "Smart booking" },
  { id: "queue", label: "Waiting room TV" },
  { id: "ehr", label: "Patient record" },
];

const SERVICES = [
  { id: "consult", label: "First consultation", mins: 50 },
  { id: "followup", label: "Quick follow-up", mins: 20 },
  { id: "review", label: "Full review", mins: 60 },
];

const WEEK = [
  {
    day: "Mon",
    date: "14",
    slots: ["09:30", "10:30", "11:30", "17:00"],
    taken: ["11:30"],
  },
  {
    day: "Tue",
    date: "15",
    slots: ["09:00", "10:15", "16:30", "17:30"],
    taken: ["09:00"],
  },
  {
    day: "Wed",
    date: "16",
    slots: ["10:00", "11:15", "17:00", "18:00"],
    taken: ["18:00"],
  },
  { day: "Thu", date: "17", slots: [], taken: [] },
  {
    day: "Fri",
    date: "18",
    slots: ["09:30", "10:45", "16:30"],
    taken: ["10:45"],
  },
  { day: "Sat", date: "19", slots: ["10:00", "11:15"], taken: [] },
  { day: "Sun", date: "20", slots: [], taken: [] },
];

const WAITING_PATIENTS = [
  {
    name: "Rahul Verma",
    shortName: "Rahul V.",
    room: "Room 1",
    visit: "Cardiology review",
  },
  {
    name: "Ananya Sharma",
    shortName: "Ananya S.",
    room: "Room 1",
    visit: "Follow-up consult",
  },
  {
    name: "Vikram Patel",
    shortName: "Vikram P.",
    room: "Room 2",
    visit: "Blood work check",
  },
  {
    name: "Meera Nair",
    shortName: "Meera N.",
    room: "Room 1",
    visit: "Routine checkup",
  },
];

function computeEndTime(start: string, mins: number): string {
  const [h, m] = start.split(":").map(Number);
  const total = h * 60 + m + mins;
  const eh = Math.floor(total / 60)
    .toString()
    .padStart(2, "0");
  const em = (total % 60).toString().padStart(2, "0");
  return `${eh}:${em}`;
}

export function WorkbenchSection() {
  const prefersReducedMotion = useReducedMotion();
  const [tab, setTab] = useState<WorkbenchTab>("voice");

  // Voice copilot state
  const [voiceScope, setVoiceScope] = useState<"patient" | "global">("patient");
  const [listening, setListening] = useState(false);
  const [dosage, setDosage] = useState("500 mg");
  const [bp, setBp] = useState("138/88");
  const [calciumAdded, setCalciumAdded] = useState(false);
  const [visitDone, setVisitDone] = useState(false);
  const [bookingsPaused, setBookingsPaused] = useState(false);
  const [eveningExtended, setEveningExtended] = useState(false);
  const [staged, setStaged] = useState<{
    title: string;
    detail: string;
    safety: string;
    apply: () => void;
  } | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Booking state
  const [service, setService] = useState(SERVICES[0]);
  const [dayIdx, setDayIdx] = useState(0);
  const [heldSlot, setHeldSlot] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(420);

  // Waiting room queue state (real patient names shown immediately)
  const [queueIdx, setQueueIdx] = useState(0);
  const [showInitials, setShowInitials] = useState(false);

  useEffect(() => {
    if (!heldSlot) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [heldSlot]);

  const runVoicePreset = (
    kind:
      | "dose"
      | "bp"
      | "calcium"
      | "complete"
      | "next"
      | "block"
      | "hours"
      | "checkin"
  ) => {
    setListening(true);
    setVoiceNotice(null);
    window.setTimeout(() => {
      setListening(false);
      if (kind === "dose") {
        setVoiceScope("patient");
        setStaged({
          title: "Rahul Verma, Active prescription",
          detail: "Metformin HCl: 500 mg to 200 mg (after meals)",
          safety: "Penicillin allergy check clear",
          apply: () => setDosage("200 mg"),
        });
      } else if (kind === "bp") {
        setVoiceScope("patient");
        setStaged({
          title: "Rahul Verma, Vitals",
          detail: "Log sitting blood pressure at 130/85 mmHg",
          safety: "Saved with today's visit note",
          apply: () => setBp("130/85"),
        });
      } else if (kind === "calcium") {
        setVoiceScope("patient");
        setStaged({
          title: "Rahul Verma, Add supplement",
          detail: "Add Calcium + D3 500 mg (once daily after breakfast)",
          safety: "No conflict with active medicines",
          apply: () => setCalciumAdded(true),
        });
      } else if (kind === "complete") {
        setVoiceScope("patient");
        setStaged({
          title: "Rahul Verma, Visit sign-off",
          detail: "Complete visit and ready printable Rx summary",
          safety: "Locks today's clinical notes",
          apply: () => setVisitDone(true),
        });
      } else if (kind === "next") {
        setVoiceScope("global");
        setStaged({
          title: "Clinic queue update",
          detail: "Call next waiting patient to consultation room",
          safety: "Updates waiting room TV screen right away",
          apply: () => setQueueIdx((q) => q + 1),
        });
      } else if (kind === "block") {
        setVoiceScope("global");
        setStaged({
          title: "Clinic schedule",
          detail: "Pause online bookings tomorrow after 4:00 PM",
          safety: "Existing confirmed patients stay untouched",
          apply: () => setBookingsPaused(true),
        });
      } else if (kind === "hours") {
        setVoiceScope("global");
        setStaged({
          title: "Evening clinic hours",
          detail: "Keep Friday slots open until 8:00 PM",
          safety: "Syncs across doctor booking page immediately",
          apply: () => setEveningExtended(true),
        });
      } else {
        setVoiceScope("global");
        setStaged({
          title: "Front desk check-in",
          detail: "Move queued patient up on the reception board",
          safety: "Notifies clinic console and TV display",
          apply: () => setQueueIdx((q) => q + 1),
        });
      }
    }, 320);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (
        tab === "voice" &&
        e.code === "Space" &&
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        tag !== "BUTTON" &&
        tag !== "A"
      ) {
        const el = document.getElementById("workbench");
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.7 && rect.bottom > 100) {
          e.preventDefault();
          runVoicePreset(voiceScope === "patient" ? "dose" : "next");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab, voiceScope]);

  const activeDay = WEEK[dayIdx];
  const currentPatient = WAITING_PATIENTS[queueIdx % WAITING_PATIENTS.length];
  const upNextPatient =
    WAITING_PATIENTS[(queueIdx + 1) % WAITING_PATIENTS.length];
  const thirdPatient =
    WAITING_PATIENTS[(queueIdx + 2) % WAITING_PATIENTS.length];

  const formatTimer = (sec: number) =>
    `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, "0")}`;

  return (
    <section
      id="workbench"
      className="bg-surface py-16 sm:py-24 px-6 transition-colors duration-300"
    >
      <div className="max-w-[1200px] mx-auto space-y-10">
        {/* Left-Aligned Section Header + Spatial Spring Segmented Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-[480px] text-left">
            <h2 className="cliniq-heading-face text-[2.1rem] sm:text-[2.65rem] font-bold text-ink">
              Inside Cliniq
            </h2>
            <p className="cliniq-body text-[15px] text-muted">
              Every part of your clinic runs in harmony, from first online slot
              to waiting room screen and voice charting.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Inside Cliniq interactive previews"
            className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto gap-1 p-1.5 rounded-2xl sm:rounded-full bg-recessed border border-rule"
          >
            {MODES.map((m) => {
              const active = tab === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(m.id)}
                  className={`relative px-3 sm:px-5 py-2 rounded-xl sm:rounded-full text-[12.5px] sm:text-[13.5px] font-medium whitespace-nowrap text-center transition-colors duration-150 ${
                    active ? "text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="cliniq-inside-pill"
                      aria-hidden="true"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 480, damping: 36 }
                      }
                      className="absolute inset-0 rounded-xl sm:rounded-full bg-card-elevated astryx-float-shadow border border-rule pointer-events-none"
                    />
                  )}
                  <span className="relative z-10">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Spatial Gallery Frame on Consistent White Background */}
        <div className="rounded-[28px] sm:rounded-[32px] bg-ice border border-rule p-4 sm:p-8 lg:p-10 transition-colors duration-300">
          <AnimatePresence mode="wait" initial={false}>
            {tab === "voice" && (
              <motion.div
                key="voice"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="grid lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Left Voice Copilot Console */}
                <div className="lg:col-span-7 rounded-[24px] bg-card-elevated border border-rule p-6 sm:p-7 flex flex-col justify-between gap-6 astryx-float-shadow">
                  <div className="flex flex-col items-start gap-4 pb-4 border-b border-rule">
                    <div className="flex items-center gap-3.5">
                      <div className="relative h-14 w-14 shrink-0">
                        <Image
                          src="/mascot/niko/niko-listening-transparent.png"
                          alt="Niko listening during consultation"
                          fill
                          sizes="56px"
                          className="object-contain"
                        />
                      </div>
                      <div>
                        <div className="text-[15px] font-semibold text-ink">
                          {listening
                            ? "Listening to your voice…"
                            : "Call Niko or press Spacebar"}
                        </div>
                        <div className="text-[12.5px] text-muted">
                          {voiceScope === "patient"
                            ? "Updates stay locked to Rahul Verma's open visit chart"
                            : "Runs clinic-wide actions across TV, queue, and booking link"}
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex p-1 rounded-full bg-recessed border border-rule">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceScope("patient");
                          setStaged(null);
                          setVoiceNotice(null);
                        }}
                        className={`relative px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors duration-150 ${
                          voiceScope === "patient"
                            ? "text-pill-ink"
                            : "text-muted hover:text-ink"
                        }`}
                      >
                        {voiceScope === "patient" && (
                          <motion.span
                            layoutId="cliniq-voice-scope-pill"
                            aria-hidden="true"
                            transition={
                              prefersReducedMotion
                                ? { duration: 0.01 }
                                : { type: "spring", stiffness: 500, damping: 36 }
                            }
                            className="absolute inset-0 rounded-full bg-pill pointer-events-none"
                          />
                        )}
                        <span className="relative z-10">This patient</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceScope("global");
                          setStaged(null);
                          setVoiceNotice(null);
                        }}
                        className={`relative px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors duration-150 ${
                          voiceScope === "global"
                            ? "text-pill-ink"
                            : "text-muted hover:text-ink"
                        }`}
                      >
                        {voiceScope === "global" && (
                          <motion.span
                            layoutId="cliniq-voice-scope-pill"
                            aria-hidden="true"
                            transition={
                              prefersReducedMotion
                                ? { duration: 0.01 }
                                : { type: "spring", stiffness: 500, damping: 36 }
                            }
                            className="absolute inset-0 rounded-full bg-pill pointer-events-none"
                          />
                        )}
                        <span className="relative z-10">Whole clinic</span>
                      </button>
                    </div>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {voiceScope === "patient" ? (
                      <motion.div
                        key="scope-patient-presets"
                        initial={
                          prefersReducedMotion ? false : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? undefined
                            : { opacity: 0, y: -6 }
                        }
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="grid sm:grid-cols-2 gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => runVoicePreset("dose")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-bento-pill text-brand flex items-center justify-center shrink-0">
                            <Mic className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Decrease Metformin to 200 mg&rdquo;
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runVoicePreset("bp")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-bento-pill text-brand flex items-center justify-center shrink-0">
                            <Mic className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Set blood pressure to 130/85&rdquo;
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runVoicePreset("calcium")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-bento-pill text-brand flex items-center justify-center shrink-0">
                            <FileText
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Add morning Calcium 500 mg&rdquo;
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runVoicePreset("complete")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-recessed text-ink flex items-center justify-center shrink-0">
                            <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Mark today&apos;s visit complete&rdquo;
                          </span>
                        </button>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="scope-global-presets"
                        initial={
                          prefersReducedMotion ? false : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? undefined
                            : { opacity: 0, y: -6 }
                        }
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="grid sm:grid-cols-2 gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => runVoicePreset("next")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-bento-pill text-brand flex items-center justify-center shrink-0">
                            <Tv className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Call next patient to Room 1&rdquo;
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runVoicePreset("block")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-recessed text-ink flex items-center justify-center shrink-0">
                            <Calendar
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Pause bookings after 4 PM&rdquo;
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runVoicePreset("hours")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-bento-pill text-brand flex items-center justify-center shrink-0">
                            <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Extend Friday hours to 8 PM&rdquo;
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runVoicePreset("checkin")}
                          className="rounded-2xl border border-rule bg-workbench hover:border-brand/40 p-3.5 text-left flex items-center gap-3 cliniq-control"
                        >
                          <span className="h-8 w-8 rounded-full bg-recessed text-ink flex items-center justify-center shrink-0">
                            <Mic className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </span>
                          <span className="text-[13px] font-medium text-ink">
                            &ldquo;Check in walk-in patient&rdquo;
                          </span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {staged ? (
                    <div className="rounded-2xl bg-bento-pill p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-[13px] font-semibold text-ink">
                          {staged.title}: {staged.detail}
                        </div>
                        <div className="text-[12px] text-muted">
                          {staged.safety}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            staged.apply();
                            setVoiceNotice(`Applied: ${staged.detail}`);
                            setStaged(null);
                          }}
                          className="h-8 px-4 rounded-full bg-pill text-pill-ink text-[12px] font-medium inline-flex items-center gap-1.5 cliniq-control"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setStaged(null)}
                          className="h-8 px-3 rounded-full bg-card-elevated text-ink text-[12px] font-medium inline-flex items-center gap-1 cliniq-control"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Undo
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[13px] text-muted flex items-center justify-between gap-3">
                      <span>
                        {voiceNotice ??
                          "Niko stages every change for one-tap confirmation first."}
                      </span>
                      {(dosage !== "500 mg" ||
                        bp !== "138/88" ||
                        calciumAdded ||
                        visitDone ||
                        bookingsPaused ||
                        eveningExtended ||
                        queueIdx > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDosage("500 mg");
                            setBp("138/88");
                            setCalciumAdded(false);
                            setVisitDone(false);
                            setBookingsPaused(false);
                            setEveningExtended(false);
                            setQueueIdx(0);
                            setVoiceNotice(null);
                          }}
                          className="inline-flex items-center gap-1 text-brand font-medium shrink-0 cliniq-control"
                        >
                          <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                          Reset sample
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Live Scope Preview Card (Switches cleanly between Patient Chart & Clinic Operations) */}
                <div className="lg:col-span-5 rounded-[24px] bg-card-elevated border border-rule p-6 sm:p-7 flex flex-col justify-between astryx-float-shadow">
                  <AnimatePresence mode="wait" initial={false}>
                    {voiceScope === "patient" ? (
                      <motion.div
                        key="scope-patient-card"
                        initial={
                          prefersReducedMotion ? false : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? undefined
                            : { opacity: 0, y: -6 }
                        }
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="flex flex-col justify-between gap-5 h-full"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-medium text-brand">
                              {visitDone
                                ? "Visit completed"
                                : "Open consultation"}
                            </div>
                            <h3 className="text-[20px] font-bold text-ink mt-0.5">
                              Rahul Verma
                            </h3>
                            <div className="text-[13px] text-muted tabular-nums">
                              34M, +91 98765 43210 (Indiranagar)
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-recessed text-alert text-[11px] font-medium">
                            <AlertTriangle
                              className="h-3 w-3"
                              strokeWidth={1.75}
                            />
                            Penicillin
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          <div className="rounded-2xl bg-workbench border border-rule p-4 flex items-center justify-between">
                            <div>
                              <div className="text-[11.5px] text-muted">
                                Active medicine
                              </div>
                              <div className="text-[15px] font-semibold text-ink">
                                Metformin HCl
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-[20px] font-bold text-brand tabular-nums">
                                {dosage}
                              </div>
                              <div className="text-[11px] text-muted">
                                {dosage === "200 mg"
                                  ? "Updated just now"
                                  : "Current"}
                              </div>
                            </div>
                          </div>

                          {calciumAdded && (
                            <div className="rounded-2xl bg-bento-pill/60 border border-brand/30 px-4 py-3 flex items-center justify-between">
                              <span className="text-[13.5px] font-medium text-ink">
                                Calcium + D3
                              </span>
                              <span className="font-mono text-[13px] font-semibold text-brand tabular-nums">
                                500 mg (Morning)
                              </span>
                            </div>
                          )}

                          <div className="rounded-2xl bg-workbench border border-rule p-4 flex items-center justify-between">
                            <div>
                              <div className="text-[11.5px] text-muted">
                                Blood pressure
                              </div>
                              <div className="text-[15px] font-semibold text-ink">
                                Sitting reading
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-[20px] font-bold text-ink tabular-nums">
                                {bp}
                              </div>
                              <div className="text-[11px] text-muted">mmHg</div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="scope-global-card"
                        initial={
                          prefersReducedMotion ? false : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? undefined
                            : { opacity: 0, y: -6 }
                        }
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="flex flex-col justify-between gap-5 h-full"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-medium text-brand">
                              Whole clinic controls
                            </div>
                            <h3 className="text-[20px] font-bold text-ink mt-0.5">
                              Example Care Clinic
                            </h3>
                            <div className="text-[13px] text-muted">
                              Queue, waiting screen &amp; live booking schedule
                            </div>
                          </div>

                          <span className="px-2.5 py-1 rounded-full bg-bento-pill text-ink text-[11px] font-medium">
                            Clinic-wide
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          <div className="rounded-2xl bg-tv text-white p-4 flex items-center justify-between">
                            <div>
                              <div className="text-[11px] text-slate-400">
                                Waiting Room TV · Now
                              </div>
                              <div className="text-[16px] font-bold mt-0.5">
                                {currentPatient.name}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[11px] text-slate-400">
                                Up next
                              </div>
                              <div className="text-[13px] font-semibold text-[var(--cliniq-dark-blue)]">
                                {upNextPatient.name}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-2xl bg-workbench border border-rule p-4 flex items-center justify-between">
                            <div>
                              <div className="text-[11.5px] text-muted">
                                Tomorrow afternoon
                              </div>
                              <div className="text-[14px] font-semibold text-ink">
                                Online booking
                              </div>
                            </div>
                            <span
                              className={`text-[13px] font-semibold ${
                                bookingsPaused ? "text-hold" : "text-brand"
                              }`}
                            >
                              {bookingsPaused ? "Paused after 4 PM" : "Open all day"}
                            </span>
                          </div>

                          <div className="rounded-2xl bg-workbench border border-rule p-4 flex items-center justify-between">
                            <div>
                              <div className="text-[11.5px] text-muted">
                                Friday clinic hours
                              </div>
                              <div className="text-[14px] font-semibold text-ink">
                                Evening shift
                              </div>
                            </div>
                            <span className="text-[13px] font-semibold text-ink">
                              {eveningExtended
                                ? "Extended to 8:00 PM"
                                : "Standard until 6:00 PM"}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}

            {tab === "booking" && (
              <motion.div
                key="booking"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-[24px] bg-card-elevated border border-rule p-6 sm:p-8 astryx-float-shadow space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-[20px] font-bold text-ink">
                      Dr. Arjun Rao, Cardiology
                    </h3>
                    <p className="text-[13.5px] text-muted">
                      Choose a service length to view open 7-day booking windows
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:inline-flex w-full sm:w-auto gap-1 p-1 rounded-2xl sm:rounded-full bg-recessed border border-rule">
                    {SERVICES.map((s) => {
                      const active = service.id === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setService(s);
                            setHeldSlot(null);
                          }}
                          className={`relative px-3.5 py-2 sm:py-1.5 rounded-xl sm:rounded-full text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors duration-150 ${
                            active
                              ? "text-pill-ink"
                              : "text-muted hover:text-ink"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="cliniq-booking-service-pill"
                              aria-hidden="true"
                              transition={
                                prefersReducedMotion
                                  ? { duration: 0.01 }
                                  : {
                                      type: "spring",
                                      stiffness: 480,
                                      damping: 36,
                                    }
                              }
                              className="absolute inset-0 rounded-xl sm:rounded-full bg-pill pointer-events-none"
                            />
                          )}
                          <Clock
                            className="h-3.5 w-3.5 relative z-10"
                            strokeWidth={1.75}
                          />
                          <span className="relative z-10">{s.label}</span>
                          <span className="opacity-75 relative z-10">
                            {s.mins}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 7-Day Availability Strip */}
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {WEEK.map((d, idx) => {
                    const active = idx === dayIdx;
                    const off = d.slots.length === 0;
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => {
                          setDayIdx(idx);
                          setHeldSlot(null);
                        }}
                        className={`rounded-2xl py-3 px-2 border text-center transition-colors cliniq-control ${
                          active
                            ? "bg-brand text-white border-brand"
                            : off
                              ? "bg-workbench text-muted border-rule opacity-55"
                              : "bg-workbench text-ink border-rule hover:border-brand/40"
                        }`}
                      >
                        <div className="text-[11px] font-medium">{d.day}</div>
                        <div className="text-[16px] font-bold tabular-nums mt-0.5">
                          {d.date}
                        </div>
                        <div className="text-[10px] opacity-80 mt-0.5">
                          {off ? "Away" : `${d.slots.length - d.taken.length} open`}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Time Spans Showing Exact Service Duration Lock */}
                {activeDay.slots.length === 0 ? (
                  <div className="rounded-2xl bg-workbench border border-rule p-6 text-center text-[14px] text-muted">
                    Dr. Arjun Rao is unavailable on {activeDay.day}. Select an
                    open day above.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {activeDay.slots.map((slot) => {
                      const isTaken = activeDay.taken.includes(slot);
                      const isHeld = heldSlot === slot;
                      const end = computeEndTime(slot, service.mins);

                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={isTaken}
                          onClick={() => {
                            setHeldSlot(slot);
                            setSecondsLeft(420);
                          }}
                          className={`rounded-2xl p-4 border text-left transition-colors cliniq-control ${
                            isTaken
                              ? "bg-workbench border-rule text-muted opacity-55"
                              : isHeld
                                ? "bg-brand text-white border-brand"
                                : "bg-workbench border-rule text-ink hover:border-brand"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[15px] font-bold tabular-nums">
                              {slot} to {end}
                            </span>
                            {isHeld && <Lock className="h-3.5 w-3.5" />}
                          </div>
                          <div className="text-[12px] opacity-85 mt-1">
                            {isTaken
                              ? "Already booked"
                              : isHeld
                                ? `Locked ${formatTimer(secondsLeft)} · ₹49 fee`
                                : `${service.mins} min exclusive slot`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {tab === "queue" && (
              <motion.div
                key="queue"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-[24px] bg-tv text-white border border-white/10 p-6 sm:p-9 space-y-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div>
                    <div className="text-[11px] font-medium text-slate-400">
                      Waiting Room TV Display
                    </div>
                    <div className="text-[16px] font-semibold">
                      Example Care Clinic · Dr. Arjun Rao
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowInitials((p) => !p)}
                      className="h-9 px-4 rounded-full bg-white/10 hover:bg-white/18 text-[12.5px] font-medium inline-flex items-center gap-1.5 cliniq-control"
                    >
                      {showInitials ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>Privacy short names</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>Full patient names</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setQueueIdx((q) => q + 1)}
                      className="h-9 px-4 rounded-full bg-brand hover:opacity-90 text-white text-[12.5px] font-medium cliniq-control"
                    >
                      Call next patient
                    </button>
                  </div>
                </div>

                {/* Main Split TV Cards Showing Real Patient Names */}
                <div className="grid md:grid-cols-12 gap-5 items-stretch">
                  <div className="md:col-span-7 rounded-2xl bg-white/[0.06] border border-brand/40 p-6 flex flex-col justify-between gap-4">
                    <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--cliniq-dark-blue)]">
                      <span className="h-2 w-2 rounded-full bg-[var(--cliniq-tv-live)]" />
                      Now in consultation · {currentPatient.room}
                    </div>
                    <div className="cliniq-heading-face text-[2.25rem] sm:text-[3rem] font-bold text-white">
                      {showInitials
                        ? currentPatient.shortName
                        : currentPatient.name}
                    </div>
                    <div className="text-[13px] text-slate-300">
                      {currentPatient.visit}
                    </div>
                  </div>

                  <div className="md:col-span-5 rounded-2xl bg-white/[0.04] border border-white/10 p-6 flex flex-col justify-between gap-4">
                    <div className="text-[12px] font-medium text-slate-400">
                      Up next · Please get ready
                    </div>
                    <div className="cliniq-heading-face text-[1.65rem] sm:text-[2rem] font-bold text-[var(--cliniq-dark-blue)]">
                      {showInitials
                        ? upNextPatient.shortName
                        : upNextPatient.name}
                    </div>
                    <div className="text-[13px] text-slate-300">
                      {upNextPatient.room} · Est. 12 min
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-slate-400">
                  <span>
                    Following next:{" "}
                    <strong className="text-slate-200 font-medium">
                      {showInitials
                        ? thirdPatient.shortName
                        : thirdPatient.name}
                    </strong>
                  </span>
                  <span>Automatic live sync across reception &amp; TV</span>
                </div>
              </motion.div>
            )}

            {tab === "ehr" && (
              <motion.div
                key="ehr"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-[24px] bg-card-elevated border border-rule p-6 sm:p-8 astryx-float-shadow grid md:grid-cols-12 gap-6"
              >
                <div className="md:col-span-5 space-y-4">
                  <div>
                    <div className="text-[11px] font-medium text-brand">
                      Complete patient profile
                    </div>
                    <h3 className="text-[22px] font-bold text-ink mt-1">
                      Rahul Verma
                    </h3>
                    <p className="text-[13px] text-muted tabular-nums mt-1">
                      +91 98765 43210
                    </p>
                    <p className="text-[13px] text-muted">
                      24, 12th Main Road, Indiranagar, Bengaluru
                    </p>
                  </div>

                  <div className="rounded-2xl bg-workbench border border-rule p-4 space-y-2">
                    <div className="text-[12px] font-semibold text-ink">
                      Desktop &amp; tablet clinic app
                    </div>
                    <p className="text-[12.5px] text-muted">
                      Install right onto your clinic screen with Google login
                      and instant access to past prescriptions.
                    </p>
                  </div>
                </div>

                <div className="md:col-span-7 space-y-3">
                  <div className="rounded-2xl bg-workbench border border-rule p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[14px] font-semibold text-ink">
                        Metformin HCl
                      </div>
                      <div className="text-[12px] text-muted">
                        Updated today after consultation
                      </div>
                    </div>
                    <span className="font-mono text-[13px] font-semibold text-brand tabular-nums">
                      500 mg → 200 mg
                    </span>
                  </div>

                  <div className="rounded-2xl bg-workbench border border-rule p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[14px] font-semibold text-ink">
                        Amlodipine
                      </div>
                      <div className="text-[12px] text-muted">
                        Ongoing daily morning dose
                      </div>
                    </div>
                    <span className="font-mono text-[13px] font-semibold text-ink tabular-nums">
                      5 mg (1-0-0)
                    </span>
                  </div>

                  <div className="rounded-2xl bg-workbench border border-rule p-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <FileText
                        className="h-4 w-4 text-brand shrink-0"
                        strokeWidth={1.75}
                      />
                      <span className="text-[13.5px] font-medium text-ink">
                        Latest branded visit summary &amp; prescription
                      </span>
                    </div>
                    <span className="text-[12px] font-medium text-brand">
                      Printable PDF ready
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
