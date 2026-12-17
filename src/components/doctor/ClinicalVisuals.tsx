"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";

const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ":": ["000", "010", "010", "000", "010", "010", "000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "-": ["000", "000", "000", "111", "000", "000", "000"],
  ".": ["00", "00", "00", "00", "00", "11", "11"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "+": ["000", "010", "010", "111", "010", "010", "000"],
  "₹": ["11111", "00100", "11111", "01000", "00100", "00010", "00001"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
};

export interface DotNumberProps {
  value: string | number;
  size?: "sm" | "md" | "lg";
  tone?: "ivory" | "ink" | "brand" | "ok" | "hold" | "alert";
  className?: string;
}

const DOT_TONE_ON: Record<NonNullable<DotNumberProps["tone"]>, string> = {
  ivory: "bg-ivory",
  ink: "bg-ink",
  brand: "bg-brand",
  ok: "bg-ok",
  hold: "bg-hold",
  alert: "bg-alert",
};

const DOT_TONE_OFF: Record<NonNullable<DotNumberProps["tone"]>, string> = {
  ivory: "bg-ivory/15",
  ink: "bg-ink/10",
  brand: "bg-brand/15",
  ok: "bg-ok/15",
  hold: "bg-hold/15",
  alert: "bg-alert/15",
};

/**
 * 5x7 dot-matrix instrument display for high-contrast vitals, queue tokens, and wallet figures.
 */
export function DotNumber({
  value,
  size = "md",
  tone = "ivory",
  className = "",
}: DotNumberProps) {
  const reducedMotion = useReducedMotion();
  const str = String(value);
  const dotSizeClass =
    size === "lg" ? "h-1.5 w-1.5" : size === "sm" ? "h-0.5 w-0.5" : "h-1 w-1";
  const gapClass =
    size === "lg" ? "gap-0.5" : size === "sm" ? "gap-px" : "gap-0.5";

  return (
    <span
      className={`inline-flex items-end ${size === "lg" ? "gap-2.5" : size === "sm" ? "gap-1.5" : "gap-2"} select-none ${className}`}
      aria-label={str}
    >
      <span className="sr-only">{str}</span>
      {Array.from(str).map((ch, charIdx) => {
        const pattern = GLYPHS[ch.toUpperCase()] ?? GLYPHS["0"];
        const cols = pattern[0]?.length ?? 5;
        return (
          <span
            key={`${charIdx}-${ch}`}
            aria-hidden="true"
            className={`inline-grid ${gapClass}`}
            style={{ gridTemplateColumns: `repeat(${cols}, max-content)` }}
          >
            {pattern.map((row, rowIdx) =>
              Array.from(row).map((bit, colIdx) => {
                const on = bit === "1";
                const delay = ((charIdx * 7 + rowIdx * 3 + colIdx) % 8) * 0.015;
                return (
                  <motion.span
                    key={`${rowIdx}-${colIdx}`}
                    initial={reducedMotion ? false : { opacity: on ? 0.35 : 1 }}
                    animate={{ opacity: 1 }}
                    transition={
                      reducedMotion
                        ? undefined
                        : { duration: 0.25, delay, ease: [0.22, 1, 0.36, 1] }
                    }
                    className={`rounded-full ${dotSizeClass} ${
                      on ? DOT_TONE_ON[tone] : DOT_TONE_OFF[tone]
                    }`}
                  />
                );
              })
            )}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Optical clinical blood-pressure scale showing reading position against reference band.
 */
export function BpOpticalRuler({
  systolic,
}: {
  systolic: number | null;
}) {
  const reducedMotion = useReducedMotion();
  const minVal = 80;
  const maxVal = 180;
  const reading = systolic && Number.isFinite(systolic) ? systolic : 120;
  const clamped = Math.max(minVal, Math.min(maxVal, reading));
  const pct = ((clamped - minVal) / (maxVal - minVal)) * 100;
  const elevated = reading >= 135;
  const low = reading < 92;

  return (
    <div className="relative pt-3 pb-1 select-none" aria-hidden="true">
      <div className="relative h-7 flex items-end justify-between gap-1">
        {Array.from({ length: 21 }).map((_, idx) => {
          const tickVal = minVal + idx * 5;
          const isMajor = idx % 5 === 0;
          const inOptimal = tickVal >= 95 && tickVal <= 125;
          return (
            <div key={tickVal} className="flex flex-col items-center gap-1 flex-1">
              <span
                className={`w-px rounded-full transition-colors ${
                  isMajor ? "h-4" : "h-2"
                } ${inOptimal ? "bg-brand/60" : "bg-ink/20"}`}
              />
            </div>
          );
        })}

        <motion.div
          animate={{ left: `${pct}%` }}
          transition={
            reducedMotion
              ? { duration: 0.05 }
              : { type: "spring", stiffness: 320, damping: 28 }
          }
          className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
        >
          <span
            className={`h-6 w-2 rounded-full border border-surface shadow-sm ${
              elevated ? "bg-hold" : low ? "bg-alert" : "bg-brand"
            }`}
          />
        </motion.div>
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[10px] tabular-nums text-muted">
        <span>80</span>
        <span className="font-medium text-ink">Target 120</span>
        <span>180</span>
      </div>
    </div>
  );
}

/**
 * Dual-harmonic pulse / waiting-room telemetry curve with live terminal pulse beacon.
 */
export function ClinicalFlowWave({
  tone = "ok",
}: {
  tone?: "ok" | "brand" | "ivory";
}) {
  const accentClass =
    tone === "ivory"
      ? "text-ivory"
      : tone === "brand"
        ? "text-brand"
        : "text-ok";
  const dotBgClass =
    tone === "ivory"
      ? "bg-ivory"
      : tone === "brand"
        ? "bg-brand"
        : "bg-ok";

  return (
    <div className={`relative h-14 w-full overflow-hidden ${accentClass}`} aria-hidden="true">
      <svg
        viewBox="0 0 260 56"
        className="h-full w-full"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M 4 38 C 36 38, 48 18, 78 24 C 108 30, 122 44, 152 34 C 182 24, 196 14, 248 20"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1.75"
          strokeDasharray="3 4"
        />
        <path
          d="M 4 42 C 34 42, 54 14, 86 22 C 118 30, 134 40, 166 24 C 192 11, 214 10, 248 14"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute right-2.5 top-2 flex items-center justify-center">
        <span
          className={`absolute h-4 w-4 rounded-full ${dotBgClass} opacity-45 cliniq-pulse-ring`}
        />
        <span
          className={`relative h-2 w-2 rounded-full ${dotBgClass} ring-2 ring-surface/80`}
        />
      </div>
    </div>
  );
}

/**
 * Tactile three-sheet medical file stack representing longitudinal patient records.
 */
export function StackedChartFolders({
  encounterCount,
  rxCount,
}: {
  encounterCount: number;
  rxCount: number;
}) {
  return (
    <div className="relative h-20 w-full select-none" aria-hidden="true">
      <div className="absolute left-3 right-3 top-0 h-12 rounded-xl cliniq-stack-paper-back -rotate-2" />
      <div className="absolute left-2 right-2 top-2 h-13 rounded-xl cliniq-stack-paper-mid rotate-1" />
      <div className="relative mt-4 h-14 rounded-2xl cliniq-stack-paper-front px-3.5 py-2.5 flex items-center justify-between shadow-sm">
        <div className="flex flex-col gap-1">
          <div className="h-2 w-16 rounded-full bg-ink/80" />
          <div className="h-1.5 w-24 rounded-full bg-ink/25" />
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
          <span className="px-2 py-0.5 rounded-full bg-ink/10 text-ink">
            {encounterCount}v
          </span>
          <span className="px-2 py-0.5 rounded-full bg-brand text-white">
            {rxCount} Rx
          </span>
        </div>
      </div>
    </div>
  );
}
