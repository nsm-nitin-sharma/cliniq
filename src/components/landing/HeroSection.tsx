"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUp, Plus, Lock, Check } from "lucide-react";
import { useLandingViewer } from "@/components/landing/ViewerProvider";
import type { AuthRoleIntent } from "@/lib/viewer-types";

export type HeroMood = "ivory" | "sage" | "sunshine" | "obsidian" | "lilac";

const MOOD_ORDER: HeroMood[] = [
  "ivory",
  "sage",
  "sunshine",
  "obsidian",
  "lilac",
];

interface HeroSectionProps {
  onOpenDialog: (
    mode: "google" | "search" | "privacy" | "terms",
    authRole?: AuthRoleIntent
  ) => void;
  mood: HeroMood;
  onChangeMood: (m: HeroMood) => void;
  darkMode: boolean;
}

const WORDMARKS = [
  "/brand/cliniq-wordmark.png",
  "/brand/cliniq-wordmark-sage.png",
  "/brand/cliniq-wordmark-dark-sage.png",
  "/brand/cliniq-wordmark-dark-warm.png",
  "/brand/cliniq-wordmark-white.png",
  "/brand/cliniq-wordmark-espresso.png",
] as const;

interface MoodSlideStyle {
  bgClass: string;
  glowClass: string;
  wordmark: (typeof WORDMARKS)[number];
  isDarkSlide: boolean;
  label: string;
  headlineColor: string;
  primaryBtn: string;
  secondaryBtn: string;
  cardBg: string;
  subCardBg: string;
  innerRowBg: string;
  badgeBg: string;
  badgeInk: string;
  accentColor: string;
}

const LIGHT_MOODS: Record<HeroMood, MoodSlideStyle> = {
  ivory: {
    bgClass: "hero-surface-ivory",
    glowClass: "astryx-hero-glow-ivory",
    wordmark: "/brand/cliniq-wordmark.png",
    isDarkSlide: false,
    label: "Ivory",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-pill text-pill-ink hover:opacity-90",
    secondaryBtn: "bg-secondary-pill text-ink hover:opacity-85",
    cardBg: "var(--cliniq-surface)",
    subCardBg: "var(--cliniq-surface)",
    innerRowBg: "var(--cliniq-ivory)",
    badgeBg: "var(--cliniq-badge-green-bg)",
    badgeInk: "var(--cliniq-badge-green-ink)",
    accentColor: "var(--cliniq-blue)",
  },
  sage: {
    bgClass: "hero-surface-sage",
    glowClass: "astryx-hero-glow-sage",
    wordmark: "/brand/cliniq-wordmark-sage.png",
    isDarkSlide: false,
    label: "Sage",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-[var(--cliniq-sage-cta)] text-white hover:opacity-90",
    secondaryBtn:
      "bg-[var(--cliniq-sage-secondary)] text-ink hover:opacity-85",
    cardBg: "var(--cliniq-surface)",
    subCardBg: "var(--cliniq-surface)",
    innerRowBg: "var(--cliniq-sage)",
    badgeBg: "var(--cliniq-sage-badge-bg)",
    badgeInk: "var(--cliniq-sage-ink)",
    accentColor: "var(--cliniq-sage-ink)",
  },
  sunshine: {
    bgClass: "hero-surface-sunshine",
    glowClass: "astryx-hero-glow-sunshine",
    wordmark: "/brand/cliniq-wordmark.png",
    isDarkSlide: false,
    label: "Warm",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-pill text-pill-ink hover:opacity-90",
    secondaryBtn:
      "bg-[var(--cliniq-sunshine-secondary)] text-ink hover:opacity-85",
    cardBg: "var(--cliniq-surface)",
    subCardBg: "var(--cliniq-surface)",
    innerRowBg: "var(--cliniq-sunshine)",
    badgeBg: "var(--cliniq-badge-green-bg)",
    badgeInk: "var(--cliniq-badge-green-ink)",
    accentColor: "var(--cliniq-blue)",
  },
  obsidian: {
    bgClass: "hero-surface-obsidian",
    glowClass: "astryx-hero-glow-obsidian",
    wordmark: "/brand/cliniq-wordmark-white.png",
    isDarkSlide: true,
    label: "Night",
    headlineColor: "#f3f5f8",
    primaryBtn:
      "bg-[var(--cliniq-obsidian-cta)] text-[#111318] hover:bg-white",
    secondaryBtn: "bg-white/14 text-white hover:bg-white/22",
    cardBg: "var(--cliniq-obsidian-card)",
    subCardBg: "var(--cliniq-obsidian-card-alt)",
    innerRowBg: "rgba(255, 255, 255, 0.06)",
    badgeBg: "var(--cliniq-badge-green-bg)",
    badgeInk: "var(--cliniq-badge-green-ink)",
    accentColor: "var(--cliniq-dark-blue)",
  },
  lilac: {
    bgClass: "hero-surface-lilac",
    glowClass: "astryx-hero-glow-lilac",
    wordmark: "/brand/cliniq-wordmark-espresso.png",
    isDarkSlide: false,
    label: "Lilac",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn:
      "bg-[var(--cliniq-lilac-cta)] text-[#f8f4ed] hover:opacity-90",
    secondaryBtn:
      "bg-[var(--cliniq-lilac-secondary)] text-ink hover:opacity-85",
    cardBg: "var(--cliniq-surface)",
    subCardBg: "var(--cliniq-surface)",
    innerRowBg: "var(--cliniq-lilac)",
    badgeBg: "var(--cliniq-lilac-badge-bg)",
    badgeInk: "var(--cliniq-lilac-ink)",
    accentColor: "var(--cliniq-lilac-ink)",
  },
};

const DARK_MOODS: Record<HeroMood, MoodSlideStyle> = {
  ivory: {
    bgClass: "hero-surface-ivory",
    glowClass: "astryx-hero-glow-ivory",
    wordmark: "/brand/cliniq-wordmark.png",
    isDarkSlide: true,
    label: "Slate",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-pill text-pill-ink hover:bg-white",
    secondaryBtn: "bg-secondary-pill text-ink hover:opacity-90",
    cardBg: "var(--cliniq-dark-card-base)",
    subCardBg: "var(--cliniq-dark-card-alt)",
    innerRowBg: "rgba(255, 255, 255, 0.06)",
    badgeBg: "var(--cliniq-badge-green-ink)",
    badgeInk: "var(--cliniq-badge-green-bg)",
    accentColor: "var(--cliniq-dark-blue)",
  },
  sage: {
    bgClass: "hero-surface-sage",
    glowClass: "astryx-hero-glow-sage",
    wordmark: "/brand/cliniq-wordmark-dark-sage.png",
    isDarkSlide: true,
    label: "Matcha Night",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-pill text-pill-ink hover:bg-white",
    secondaryBtn: "bg-white/12 text-white hover:bg-white/20",
    cardBg: "var(--cliniq-dark-card-sage)",
    subCardBg: "var(--cliniq-dark-card-alt)",
    innerRowBg: "rgba(195, 212, 172, 0.08)",
    badgeBg: "var(--cliniq-sage-cta)",
    badgeInk: "var(--cliniq-dark-sage-accent)",
    accentColor: "var(--cliniq-dark-sage-accent)",
  },
  sunshine: {
    bgClass: "hero-surface-sunshine",
    glowClass: "astryx-hero-glow-sunshine",
    wordmark: "/brand/cliniq-wordmark-dark-warm.png",
    isDarkSlide: true,
    label: "Espresso Gold",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-pill text-pill-ink hover:bg-white",
    secondaryBtn: "bg-white/12 text-white hover:bg-white/20",
    cardBg: "var(--cliniq-dark-card-warm)",
    subCardBg: "var(--cliniq-dark-card-alt)",
    innerRowBg: "rgba(243, 226, 133, 0.08)",
    badgeBg: "var(--cliniq-badge-green-ink)",
    badgeInk: "var(--cliniq-sage-badge-bg)",
    accentColor: "var(--cliniq-dark-warm-accent)",
  },
  obsidian: {
    bgClass: "hero-surface-obsidian",
    glowClass: "astryx-hero-glow-obsidian",
    wordmark: "/brand/cliniq-wordmark-white.png",
    isDarkSlide: true,
    label: "Obsidian",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-pill text-pill-ink hover:bg-white",
    secondaryBtn: "bg-white/12 text-white hover:bg-white/20",
    cardBg: "var(--cliniq-obsidian-card)",
    subCardBg: "var(--cliniq-obsidian-card-alt)",
    innerRowBg: "rgba(255, 255, 255, 0.06)",
    badgeBg: "var(--cliniq-sage-cta)",
    badgeInk: "var(--cliniq-sage-badge-bg)",
    accentColor: "var(--cliniq-dark-blue)",
  },
  lilac: {
    bgClass: "hero-surface-lilac",
    glowClass: "astryx-hero-glow-lilac",
    wordmark: "/brand/cliniq-wordmark-white.png",
    isDarkSlide: true,
    label: "Midnight",
    headlineColor: "var(--cliniq-ink)",
    primaryBtn: "bg-pill text-pill-ink hover:bg-white",
    secondaryBtn: "bg-white/12 text-white hover:bg-white/20",
    cardBg: "var(--cliniq-dark-card-lilac)",
    subCardBg: "var(--cliniq-dark-card-alt)",
    innerRowBg: "rgba(207, 213, 252, 0.08)",
    badgeBg: "var(--cliniq-lilac-badge-bg)",
    badgeInk: "var(--cliniq-lilac-ink)",
    accentColor: "var(--cliniq-lilac-badge-bg)",
  },
};

export function HeroSection({
  onOpenDialog,
  mood,
  onChangeMood,
  darkMode,
}: HeroSectionProps) {
  const [slotLocked, setSlotLocked] = useState(false);
  const [manualHold, setManualHold] = useState(false);
  const [clickSeq, setClickSeq] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const current = (darkMode ? DARK_MOODS : LIGHT_MOODS)[mood];

  useEffect(() => {
    const delay = manualHold ? 12000 : 8000;
    const timer = window.setTimeout(() => {
      setManualHold(false);
      const idx = MOOD_ORDER.indexOf(mood);
      const next = MOOD_ORDER[(idx + 1) % MOOD_ORDER.length];
      onChangeMood(next);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [mood, manualHold, clickSeq, onChangeMood]);

  return (
    <section
      aria-label="Cliniq overview"
      className={`md:sticky md:top-0 z-0 overflow-x-clip md:min-h-svh flex flex-col justify-between transition-colors duration-500 ${current.bgClass}`}
    >
      {/* Multi-radial Astryx ambient glow layers crossfading cleanly across slides */}
      {(Object.keys(LIGHT_MOODS) as HeroMood[]).map((key) => (
        <div
          key={key}
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ${
            LIGHT_MOODS[key].glowClass
          } ${mood === key ? "opacity-100" : "opacity-0"}`}
        />
      ))}

      <div className="relative z-10 max-w-[1380px] w-full mx-auto px-6 pt-24 sm:pt-28 lg:pt-[118px] pb-12 sm:pb-14 flex-1 flex flex-col justify-between">
        {/* Centered Oversized Astryx-Scale Wordmark, Asymmetric Line-Split Tagline, and Sleek Capsule CTAs */}
        <div className="relative z-20 flex flex-col items-center text-center max-w-[820px] mx-auto lg:mt-8">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative mb-5 h-20 sm:h-[106px] lg:h-[120px] w-[300px] sm:w-[410px] lg:w-[475px]"
          >
            {WORDMARKS.map((src) => {
              const active = current.wordmark === src;
              return (
                <Image
                  key={src}
                  src={src}
                  alt={active ? "Cliniq" : ""}
                  aria-hidden={!active}
                  width={475}
                  height={120}
                  priority
                  className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${
                    active ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                />
              );
            })}
          </motion.div>

          <motion.h1
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.45,
              delay: 0.05,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ color: current.headlineColor }}
            className="font-sans tracking-[-0.025em] leading-[1.15] text-[1.65rem] sm:text-[2.2rem] lg:text-[2.5rem] transition-colors duration-300"
          >
            <span className="font-normal">
              Patients wait less and doctors focus
            </span>
            <br />
            <span className="font-bold">more with AI doing busywork</span>
          </motion.h1>

          <Suspense
            fallback={
              <>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenDialog("google", "doctor")}
                    className={`h-[38px] min-w-[164px] px-6 rounded-full text-[13px] font-medium inline-flex items-center justify-center cliniq-control ${current.primaryBtn}`}
                  >
                    Start 7-day trial
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDialog("search")}
                    className={`h-[38px] min-w-[164px] px-6 rounded-full text-[13px] font-medium inline-flex items-center justify-center cliniq-control ${current.secondaryBtn}`}
                  >
                    Find a doctor
                  </button>
                </div>
                <p
                  className={`mt-3 text-[12px] ${
                    current.isDarkSlide ? "text-slate-300" : "text-muted"
                  }`}
                >
                  7-day limited trial ·{" "}
                  <a href="#meet-niko" className="underline underline-offset-2">
                    Meet Niko
                  </a>
                </p>
              </>
            }
          >
            <HeroActionArea
              current={current}
              onOpenDialog={onOpenDialog}
              prefersReducedMotion={Boolean(prefersReducedMotion)}
            />
          </Suspense>
        </div>

        {/* Taller Astryx-Scale Flanking Product Cards */}
        <div className="mt-8 lg:-mt-16 flex flex-col md:flex-row items-center md:items-end justify-between gap-8 relative pointer-events-none">
          {/* Far Left Taller Floating Card: Spoken Chart Updates */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.55,
              delay: 0.14,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative w-full max-w-[276px] pointer-events-auto"
          >
            <span
              style={{
                backgroundColor: current.badgeBg,
                color: current.badgeInk,
              }}
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium mb-2 transition-colors duration-300"
            >
              Voice charting
            </span>

            <div
              style={{ backgroundColor: current.cardBg }}
              className={`rounded-[22px] p-4.5 astryx-float-shadow transition-colors duration-300 ${
                current.isDarkSlide
                  ? "text-white border border-white/10"
                  : "text-ink"
              }`}
            >
              <div className="space-y-0.5">
                <div className="text-[16px] font-semibold">Consult notes</div>
                <p
                  className={`text-[12px] leading-snug ${
                    current.isDarkSlide ? "text-slate-300" : "text-muted"
                  }`}
                >
                  Speak to adjust prescriptions cleanly for the active patient.
                </p>
              </div>

              <div
                style={{ backgroundColor: current.innerRowBg }}
                className="mt-3.5 rounded-2xl p-3.5 min-h-[144px] flex flex-col justify-between transition-colors duration-300"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold">
                    Rahul Verma
                  </span>
                  <span className="text-[10.5px] font-medium text-alert">
                    Penicillin allergy
                  </span>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span
                      className={
                        current.isDarkSlide ? "text-slate-300" : "text-muted"
                      }
                    >
                      Metformin HCl
                    </span>
                    <span
                      style={{ color: current.accentColor }}
                      className="font-mono font-semibold tabular-nums"
                    >
                      500 → 200 mg
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span
                      className={
                        current.isDarkSlide ? "text-slate-300" : "text-muted"
                      }
                    >
                      Sitting BP
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      130/85
                    </span>
                  </div>
                </div>
              </div>

              <a
                href="#workbench"
                style={{ backgroundColor: current.subCardBg }}
                className={`-mt-4 -mr-6 relative z-10 rounded-2xl px-3.5 py-2.5 astryx-float-shadow flex items-center justify-between gap-2 cliniq-control ${
                  current.isDarkSlide
                    ? "text-white border border-white/10"
                    : "text-ink border border-black/5"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-6 w-6 rounded-full flex items-center justify-center shrink-0 ${
                      current.isDarkSlide
                        ? "bg-white/10 text-white"
                        : "bg-recessed text-ink"
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <span className="text-[12px] truncate">
                    Call Niko by Spacebar…
                  </span>
                </div>
                <span
                  className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${current.primaryBtn}`}
                >
                  <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
              </a>
            </div>
          </motion.div>

          {/* Far Right Taller Floating Card: 7-Day Schedule + Live Queue */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.55,
              delay: 0.18,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative w-full max-w-[276px] pointer-events-auto"
          >
            <div className="flex justify-end mb-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                  current.isDarkSlide ? "text-slate-300" : "text-ink"
                }`}
              >
                <span
                  style={{ backgroundColor: current.accentColor }}
                  className="h-2 w-2 rounded-full"
                />
                Zero double-booking
              </span>
            </div>

            <div
              style={{ backgroundColor: current.cardBg }}
              className={`rounded-[22px] p-4.5 astryx-float-shadow transition-colors duration-300 ${
                current.isDarkSlide
                  ? "text-white border border-white/10"
                  : "text-ink"
              }`}
            >
              {/* Tall Visual Top Block Matching Astryx Right Card Proportions */}
              <div
                style={{ backgroundColor: current.innerRowBg }}
                className="rounded-2xl p-3.5 min-h-[138px] flex flex-col justify-between transition-colors duration-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[13.5px] font-semibold">
                      Dr. Meera Iyer
                    </div>
                    <div
                      className={`text-[11px] ${
                        current.isDarkSlide ? "text-slate-300" : "text-muted"
                      }`}
                    >
                      Orthopedics · Reviews 4.8
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center text-[10.5px] font-medium">
                  <div
                    className={`rounded-lg py-1.5 ${
                      current.isDarkSlide ? "bg-white/8" : "bg-surface/80"
                    }`}
                  >
                    Mon 10:00
                  </div>
                  <div
                    style={{ backgroundColor: current.accentColor }}
                    className="rounded-lg py-1.5 text-white font-semibold"
                  >
                    Tue 11:00
                  </div>
                  <div className="rounded-lg py-1.5 opacity-55">Thu Away</div>
                </div>
              </div>

              {/* Overlapping Horizontal Slot Hold Popover */}
              <div
                style={{ backgroundColor: current.subCardBg }}
                className={`-ml-7 -mt-7 mb-3.5 relative z-10 rounded-2xl p-3 astryx-float-shadow space-y-2 ${
                  current.isDarkSlide
                    ? "text-white border border-white/10"
                    : "text-ink border border-black/5"
                }`}
              >
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold">Sports review, 40m</span>
                  <span
                    style={{ color: current.accentColor }}
                    className="font-mono font-semibold tabular-nums"
                  >
                    11:00
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSlotLocked((s) => !s)}
                  className={`w-full h-8 rounded-full text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cliniq-control whitespace-nowrap ${
                    slotLocked
                      ? "bg-[var(--cliniq-ok)] text-white"
                      : current.primaryBtn
                  }`}
                >
                  {slotLocked ? (
                    <>
                      <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Held 06:59</span>
                      <span className="opacity-75">₹49</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" strokeWidth={1.75} />
                      <span>Hold slot</span>
                      <span className="opacity-75">₹49</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium">Waiting room</span>
                  <span
                    className={`font-medium ${
                      current.isDarkSlide ? "text-slate-300" : "text-muted"
                    }`}
                  >
                    Rahul Verma
                  </span>
                </div>
                <div
                  className={`h-1.5 w-full rounded-full overflow-hidden ${
                    current.isDarkSlide ? "bg-white/12" : "bg-black/8"
                  }`}
                >
                  <div
                    style={{ backgroundColor: current.accentColor }}
                    className="h-full w-3/4 rounded-full transition-colors duration-300"
                  />
                </div>
                <div
                  className={`text-[10.5px] ${
                    current.isDarkSlide ? "text-slate-400" : "text-muted"
                  }`}
                >
                  Up next: Ananya Sharma
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Astryx 5-Dot Live Theme Switcher */}
        <div
          role="group"
          aria-label="Preview clinic theme"
          className="mt-6 lg:mt-4 flex items-center justify-center gap-1.5"
        >
          {(Object.keys(LIGHT_MOODS) as HeroMood[]).map((key) => {
            const active = mood === key;
            return (
              <motion.button
                key={key}
                type="button"
                aria-label={`Switch hero theme to ${
                  (darkMode ? DARK_MOODS : LIGHT_MOODS)[key].label
                }`}
                aria-pressed={active}
                onClick={() => {
                  setManualHold(true);
                  setClickSeq((n) => n + 1);
                  onChangeMood(key);
                }}
                animate={{ width: active ? 24 : 10 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.01 }
                    : { type: "spring", stiffness: 520, damping: 34 }
                }
                className={`relative h-2.5 rounded-full border-[1.75px] transition-colors duration-200 cliniq-control before:content-[''] before:absolute before:-inset-y-2 before:-inset-x-0.5 ${
                  active
                    ? current.isDarkSlide
                      ? "bg-white border-white"
                      : "bg-pill border-pill"
                    : current.isDarkSlide
                      ? "bg-transparent border-white/50 hover:border-white/85"
                      : "bg-transparent border-black/50 hover:border-black/85"
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}

function HeroActionArea({
  current,
  onOpenDialog,
  prefersReducedMotion,
}: {
  current: MoodSlideStyle;
  onOpenDialog: (
    mode: "google" | "search" | "privacy" | "terms",
    authRole?: AuthRoleIntent
  ) => void;
  prefersReducedMotion: boolean;
}) {
  const viewer = useLandingViewer();
  const primaryClass = `h-[38px] min-w-[164px] px-6 rounded-full text-[13px] font-medium inline-flex items-center justify-center cliniq-control ${current.primaryBtn}`;
  const secondaryClass = `h-[38px] min-w-[164px] px-6 rounded-full text-[13px] font-medium inline-flex items-center justify-center cliniq-control ${current.secondaryBtn}`;
  const metaTextClass = current.isDarkSlide ? "text-slate-300" : "text-muted";

  return (
    <>
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.45,
          delay: 0.1,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="mt-6 flex flex-wrap items-center justify-center gap-2.5"
      >
        {viewer.kind === "patient" ? (
          <>
            <button
              type="button"
              onClick={() => onOpenDialog("search")}
              className={primaryClass}
            >
              Search doctor
            </button>
            <Link href="/profile" className={secondaryClass}>
              Go to profile
            </Link>
          </>
        ) : viewer.kind === "doctor_no_plan" ? (
          <>
            <a href="#pricing" className={primaryClass}>
              Choose a plan
            </a>
            <a href="#workbench" className={secondaryClass}>
              Explore Cliniq
            </a>
          </>
        ) : viewer.kind === "clinic_member" ? (
          <>
            <Link href={viewer.workspacePath} className={primaryClass}>
              Open dashboard
            </Link>
            <button
              type="button"
              onClick={() => onOpenDialog("search")}
              className={secondaryClass}
            >
              Find a doctor
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onOpenDialog("google", "doctor")}
              className={primaryClass}
            >
              Start 7-day trial
            </button>
            <button
              type="button"
              onClick={() => onOpenDialog("search")}
              className={secondaryClass}
            >
              Find a doctor
            </button>
          </>
        )}
      </motion.div>

      <p className={`mt-3 text-[12px] ${metaTextClass}`}>
        {viewer.kind === "patient" ? (
          <>
            Signed in as {viewer.firstName} (Patient) ·{" "}
            <button
              type="button"
              onClick={() => signOut({ redirectTo: "/" })}
              className="underline underline-offset-2"
            >
              Sign out
            </button>
          </>
        ) : viewer.kind === "doctor_no_plan" ? (
          <>
            Signed in as {viewer.firstName} · Pick a plan below to launch your
            clinic ·{" "}
            <button
              type="button"
              onClick={() => signOut({ redirectTo: "/" })}
              className="underline underline-offset-2"
            >
              Sign out
            </button>
          </>
        ) : viewer.kind === "clinic_member" ? (
          <>
            {viewer.clinicName} · Signed in as {viewer.firstName} ·{" "}
            <button
              type="button"
              onClick={() => signOut({ redirectTo: "/" })}
              className="underline underline-offset-2"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            7-day limited trial ·{" "}
            <a href="#meet-niko" className="underline underline-offset-2">
              Meet Niko
            </a>
          </>
        )}
      </p>
    </>
  );
}
