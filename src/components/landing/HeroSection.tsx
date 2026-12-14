"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShieldCheck,
  Clock,
  Mic,
  Tv,
  MonitorDown,
  Lock,
  CheckCircle2,
  Sparkles,
  Calendar,
  CreditCard,
} from "lucide-react";
import { Quincy3D } from "../mascot/Quincy3D";

interface HeroSectionProps {
  onOpenAuthModal: (mode: "google" | "demo") => void;
}

const SERVICES = [
  { id: "cardiac", name: "Comprehensive Consult", duration: 50, price: 1200 },
  { id: "followup", name: "Quick Follow-Up", duration: 15, price: 450 },
];

const DAYS = [
  { label: "Mon", date: "14", slots: ["09:30", "10:30", "11:45", "17:00"] },
  { label: "Tue", date: "15", slots: ["09:00", "11:00", "17:30"] },
  { label: "Wed", date: "16", slots: ["10:00", "12:00", "18:00"] },
  { label: "Thu", date: "17", slots: [] }, // Off day
  { label: "Fri", date: "18", slots: ["09:30", "10:45", "16:30"] },
  { label: "Sat", date: "19", slots: ["10:00", "11:15"] },
  { label: "Sun", date: "20", slots: [] },
];

const QUINCY_LINES = [
  "Hi! I'm Quincy — drag me around or click me!",
  "No two patients can ever book the same slot. Zero collisions.",
  "Doctors just press Space and talk — I update the chart!",
  "Razorpay holds your slot for 7 minutes while you pay.",
];

export function HeroSection({ onOpenAuthModal }: HeroSectionProps) {
  const [selectedService, setSelectedService] = useState(SERVICES[0]);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [heldSlot, setHeldSlot] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(420); // 7:00 hold timer
  const [quincyLineIdx, setQuincyLineIdx] = useState(0);

  useEffect(() => {
    if (!heldSlot) return;
    setCountdown(420);
    const id = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [heldSlot]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const activeDay = DAYS[selectedDayIdx];

  return (
    <section
      id="booking-engine"
      className="relative pt-28 pb-20 sm:pt-36 sm:pb-28 px-4 sm:px-6 overflow-hidden porcelain-mesh"
    >
      <div className="max-w-6xl mx-auto grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
        {/* Left Copy & Interactive Slot Simulator */}
        <div className="lg:col-span-7 space-y-7">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", bounce: 0, duration: 0.45 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0f766e]/10 border border-[#0f766e]/20 text-[#0f766e] text-xs font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Free Plan Available · Installable Chrome App</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              type: "spring",
              bounce: 0,
              duration: 0.5,
              delay: 0.05,
            }}
            className="display-type text-4xl sm:text-6xl font-bold text-[#0f172a]"
          >
            The Operating System for{" "}
            <span className="text-[#0f766e]">Modern Clinics.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              type: "spring",
              bounce: 0,
              duration: 0.5,
              delay: 0.1,
            }}
            className="text-base sm:text-lg text-[#475569] max-w-2xl leading-relaxed"
          >
            Zero-double-booking Razorpay appointments, live Waiting Room TV
            queues, complete patient EHR, and a{" "}
            <span className="font-semibold text-[#0f172a]">
              voice-activated Agentic AI
            </span>{" "}
            that updates prescriptions hands-free while you focus on your
            patient.
          </motion.p>

          {/* Primary CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              type: "spring",
              bounce: 0,
              duration: 0.5,
              delay: 0.15,
            }}
            className="flex flex-wrap items-center gap-3"
          >
            <button
              type="button"
              onClick={() => onOpenAuthModal("google")}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold text-sm sm:text-base shadow-lg shadow-teal-900/20 tactile-press"
            >
              <span>Launch Your Clinic Free</span>
            </button>
            <a
              href="#voice-ai"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl glass-card text-[#0f172a] font-semibold text-sm sm:text-base hover:bg-white tactile-press"
            >
              <Mic className="h-4 w-4 text-[#0f766e]" />
              <span>Try Voice AI Live</span>
            </a>
          </motion.div>

          {/* Capability Badges */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.25, duration: 0.4 }}
            className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs font-medium text-[#475569]"
          >
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
              Zero Double-Booking Lock
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CreditCard className="h-4 w-4 text-[#1d4ed8]" />
              Razorpay Verified Holds
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Tv className="h-4 w-4 text-[#0f766e]" />
              Live Waiting Room TV
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MonitorDown className="h-4 w-4 text-[#d97706]" />
              Chrome PWA App
            </span>
          </motion.div>

          {/* Interactive 7-Day Slot Locking Mini-Widget */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              type: "spring",
              bounce: 0,
              duration: 0.55,
              delay: 0.2,
            }}
            className="glass-card rounded-3xl p-4 sm:p-5 max-w-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#0f766e]" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                  Interactive 7-Day Slot Engine
                </span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                {SERVICES.map((svc) => {
                  const active = svc.id === selectedService.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => {
                        setSelectedService(svc);
                        setHeldSlot(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors tactile-press ${
                        active
                          ? "bg-white text-[#0f172a] shadow-xs"
                          : "text-[#475569] hover:text-[#0f172a]"
                      }`}
                    >
                      {svc.name} ·{" "}
                      <span className="tabular-nums">{svc.duration}m</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 7-day selector */}
            <div className="grid grid-cols-7 gap-1.5 my-3">
              {DAYS.map((day, idx) => {
                const isSelected = idx === selectedDayIdx;
                const isOff = day.slots.length === 0;
                return (
                  <button
                    key={day.date}
                    type="button"
                    disabled={isOff}
                    onClick={() => {
                      setSelectedDayIdx(idx);
                      setHeldSlot(null);
                    }}
                    className={`py-2 rounded-xl flex flex-col items-center justify-center text-xs transition-all tactile-press ${
                      isOff
                        ? "opacity-40 bg-slate-100 cursor-not-allowed"
                        : isSelected
                          ? "bg-[#0f766e] text-white shadow-sm"
                          : "bg-slate-50 hover:bg-slate-100 text-[#0f172a]"
                    }`}
                  >
                    <span className="text-[10px] opacity-80">{day.label}</span>
                    <span className="font-semibold tabular-nums">
                      {day.date}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Slots */}
            <div className="flex flex-wrap items-center gap-2">
              {activeDay.slots.map((slot) => {
                const isHeld = heldSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setHeldSlot(slot)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold tabular-nums flex items-center gap-1.5 tactile-press ${
                      isHeld
                        ? "bg-[#d97706]/15 text-[#b45309] border border-[#d97706]/40"
                        : "bg-white border border-slate-200 hover:border-[#0f766e] text-[#0f172a]"
                    }`}
                  >
                    {isHeld ? (
                      <Lock className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3 text-[#0f766e]" />
                    )}
                    {slot}
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              {heldSlot && (
                <motion.div
                  initial={{ opacity: 0, height: 0, marginTop: 0 }}
                  animate={{ opacity: 1, height: "auto", marginTop: 12 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                  className="overflow-hidden"
                >
                  <div className="rounded-2xl bg-[#0f766e]/[0.07] border border-[#0f766e]/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-[#0f172a]">
                      <CheckCircle2 className="h-4 w-4 text-[#059669] shrink-0" />
                      <span>
                        Locked <strong>{heldSlot}</strong> for{" "}
                        <strong className="tabular-nums">
                          {selectedService.duration}m
                        </strong>{" "}
                        (₹
                        <span className="tabular-nums">
                          {selectedService.price}
                        </span>
                        )
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-[#b45309] tabular-nums">
                      Hold expires in {formatTimer(countdown)}
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        {/* Right 3D Quincy Hero Stage */}
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", bounce: 0.15, duration: 0.6 }}
          className="lg:col-span-5 flex flex-col items-center justify-center relative"
        >
          {/* Ambient Glow Ring */}
          <div className="absolute inset-8 rounded-full bg-gradient-to-tr from-[#0f766e]/20 via-[#14b8a6]/10 to-[#1d4ed8]/15 blur-3xl -z-10" />

          {/* Interactive Speech Bubble */}
          <AnimatePresence mode="wait">
            <motion.div
              key={quincyLineIdx}
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.95 }}
              transition={{ type: "spring", bounce: 0, duration: 0.28 }}
              className="glass-card rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-medium text-[#0f172a] shadow-md mb-2 max-w-xs text-center"
            >
              {QUINCY_LINES[quincyLineIdx]}
            </motion.div>
          </AnimatePresence>

          {/* 3D Canvas */}
          <div className="w-full max-w-[380px] aspect-square relative flex items-center justify-center">
            <Quincy3D
              size="hero"
              className="w-full h-full"
              onInteract={() =>
                setQuincyLineIdx((i) => (i + 1) % QUINCY_LINES.length)
              }
            />
          </div>

          <span className="text-[11px] font-medium text-[#64748b] -mt-3">
            Drag to rotate Quincy · Click for a hop
          </span>
        </motion.div>
      </div>
    </section>
  );
}
