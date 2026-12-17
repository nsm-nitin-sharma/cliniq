"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CornerDownLeft,
  Keyboard,
  Mic,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import type {
  DashboardSectionKey,
  ParsedVoiceCommand,
  PrescriptionItemDTO,
  VoiceOrbState,
  VoiceStagedActionPayload,
} from "@/lib/doctor-types";
import {
  parseClinicalVoiceCommand,
  stripWakeWordPrefix,
} from "@/lib/voice/copilot-parser";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface VoiceOrbProps {
  currentSection: DashboardSectionKey;
  activePatientName: string | null;
  patientAllergies: string[];
  activeMedications: PrescriptionItemDTO[];
  voiceEntitled: boolean;
  sidebarOffsetPx: number;
  onUpgradeRequest: () => void;
  onExecuteAction: (
    action: VoiceStagedActionPayload,
    transcript: string
  ) => Promise<{ ok: boolean; logId?: string; message?: string }>;
  onUndoLast?: (logId: string) => Promise<void>;
}

interface OrbPalette {
  rim: string;
  cyanAccent: string;
  body: string;
  pinch: string;
  glow: string;
}

const STATE_PALETTES: Record<VoiceOrbState, OrbPalette> = {
  idle: {
    rim: "rgba(34, 91, 255, 0.55)",
    cyanAccent: "#38BDF8",
    body: "#225BFF",
    pinch: "#F8F4ED",
    glow: "rgba(34, 91, 255, 0.24)",
  },
  listening: {
    rim: "rgba(56, 189, 248, 0.85)",
    cyanAccent: "#67E8F9",
    body: "#225BFF",
    pinch: "#FFFFFF",
    glow: "rgba(56, 189, 248, 0.36)",
  },
  thinking: {
    rim: "rgba(96, 165, 250, 0.78)",
    cyanAccent: "#93C5FD",
    body: "#1D4ED8",
    pinch: "#FEF08A",
    glow: "rgba(34, 91, 255, 0.34)",
  },
  working: {
    rim: "rgba(34, 91, 255, 0.88)",
    cyanAccent: "#38BDF8",
    body: "#1E40AF",
    pinch: "#FFFFFF",
    glow: "rgba(34, 91, 255, 0.42)",
  },
  confirmed: {
    rim: "rgba(16, 185, 129, 0.85)",
    cyanAccent: "#6EE7B7",
    body: "#10B981",
    pinch: "#ECFDF5",
    glow: "rgba(16, 185, 129, 0.32)",
  },
  canceled: {
    rim: "rgba(239, 68, 68, 0.75)",
    cyanAccent: "#FCA5A5",
    body: "#DC2626",
    pinch: "#FEE2E2",
    glow: "rgba(239, 68, 68, 0.26)",
  },
};

const QUICK_PHRASES_CONSULT = [
  "Decrease Metformin from 500 to 200",
  "BP 122/78 pulse 74",
  "Next patient",
];

const QUICK_PHRASES_CLINIC = [
  "Start consultation",
  "Open schedule",
  "Waiting room TV",
];

export function VoiceOrb({
  currentSection,
  activePatientName,
  patientAllergies,
  activeMedications,
  voiceEntitled,
  sidebarOffsetPx,
  onUpgradeRequest,
  onExecuteAction,
  onUndoLast,
}: VoiceOrbProps) {
  const [orbState, setOrbState] = useState<VoiceOrbState>("idle");
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [manualInput, setManualInput] = useState("");
  const [staged, setStaged] = useState<ParsedVoiceCommand | null>(null);
  const [lastUndo, setLastUndo] = useState<{
    logId: string;
    summary: string;
  } | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isRendered, setIsRendered] = useState(true);

  const dockRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const levelRef = useRef(0);
  const timeRef = useRef(0);
  const lastFrameMsRef = useRef<number | null>(null);

  const activeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const stateTimerRef = useRef<number | null>(null);
  const orbStateRef = useRef<VoiceOrbState>("idle");

  useEffect(() => {
    orbStateRef.current = orbState;
  }, [orbState]);

  const getSpeechCtor = useCallback((): SpeechRecognitionCtor | null => {
    if (typeof window === "undefined") return null;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const raf = window.requestAnimationFrame(() => {
      setSpeechSupported(Boolean(getSpeechCtor()));
      setReducedMotion(mq.matches);
    });
    const onMqChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onMqChange);
    return () => {
      window.cancelAnimationFrame(raf);
      mq.removeEventListener("change", onMqChange);
    };
  }, [getSpeechCtor]);

  // Modern Web Guidance: pause canvas particle loop if tab is hidden or element is skipped.
  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;

    const onVisibility = () => setIsRendered(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);

    const onCv = (event: Event) => {
      const ev = event as Event & { skipped?: boolean };
      if (typeof ev.skipped === "boolean") {
        setIsRendered(!ev.skipped && !document.hidden);
      }
    };
    el.addEventListener("contentvisibilityautostatechange", onCv);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      el.removeEventListener("contentvisibilityautostatechange", onCv);
    };
  }, []);

  const stopAudioMeter = useCallback(() => {
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      void audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    analyserRef.current = null;
    levelRef.current = 0;
  }, []);

  const startAudioMeter = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia)
      return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (orbStateRef.current !== "listening") {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      analyserRef.current = analyser;
    } catch {
      // Fallback cadence animation runs if microphone is unavailable.
    }
  }, []);

  const evaluateCommand = useCallback(
    (rawTranscript: string) => {
      setOrbState("thinking");
      if (stateTimerRef.current) window.clearTimeout(stateTimerRef.current);

      stateTimerRef.current = window.setTimeout(() => {
        const parsed = parseClinicalVoiceCommand({
          transcript: rawTranscript,
          currentSection,
          activePatientName,
          patientAllergies,
          activeMedications,
        });

        if (parsed.action?.kind === "CANCEL_VOICE") {
          setStaged(null);
          setLiveTranscript("");
          setComposerOpen(false);
          setOrbState("canceled");
          stateTimerRef.current = window.setTimeout(
            () => setOrbState("idle"),
            1000
          );
          return;
        }

        setStaged(parsed);
        setOrbState("idle");
      }, 240);
    },
    [currentSection, activePatientName, patientAllergies, activeMedications]
  );

  const cancelAll = useCallback(() => {
    if (stateTimerRef.current) window.clearTimeout(stateTimerRef.current);
    try {
      activeRecRef.current?.abort();
    } catch {
      // ignore
    }
    activeRecRef.current = null;
    stopAudioMeter();
    setStaged(null);
    setLiveTranscript("");
    setComposerOpen(false);
    setOrbState("canceled");
    stateTimerRef.current = window.setTimeout(() => setOrbState("idle"), 1100);
  }, [stopAudioMeter]);

  const stopListeningAndParse = useCallback(
    (finalText?: string) => {
      try {
        activeRecRef.current?.stop();
      } catch {
        // ignore
      }
      activeRecRef.current = null;
      stopAudioMeter();
      const chosen = (finalText ?? liveTranscript).trim();
      if (!chosen) {
        setOrbState("idle");
        return;
      }
      evaluateCommand(chosen);
    },
    [evaluateCommand, liveTranscript, stopAudioMeter]
  );

  const startListening = useCallback(() => {
    if (orbStateRef.current === "working") return;
    if (stateTimerRef.current) window.clearTimeout(stateTimerRef.current);
    setStaged(null);
    setLiveTranscript("");
    setOrbState("listening");
    void startAudioMeter();

    const SpeechCtor = getSpeechCtor();
    if (!SpeechCtor) {
      setComposerOpen(true);
      return;
    }

    try {
      wakeRecRef.current?.abort();
    } catch {
      // pause wake detector cleanly
    }

    const rec = new SpeechCtor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-IN";
    activeRecRef.current = rec;

    let latest = "";
    rec.onresult = (event) => {
      let combined = "";
      let hasFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript + " ";
        if (event.results[i].isFinal) hasFinal = true;
      }
      latest = combined.trim();
      setLiveTranscript(latest);
      if (hasFinal && latest) {
        stopListeningAndParse(latest);
      }
    };
    rec.onerror = () => {
      stopAudioMeter();
      if (orbStateRef.current === "listening") {
        setOrbState("idle");
        setComposerOpen(true);
      }
    };
    rec.onend = () => {
      if (orbStateRef.current === "listening" && latest) {
        stopListeningAndParse(latest);
      } else if (orbStateRef.current === "listening") {
        stopAudioMeter();
        setOrbState("idle");
      }
    };
    try {
      rec.start();
    } catch {
      stopAudioMeter();
      setOrbState("idle");
      setComposerOpen(true);
    }
  }, [getSpeechCtor, startAudioMeter, stopAudioMeter, stopListeningAndParse]);

  const confirmStaged = useCallback(async () => {
    if (!staged?.action) return;
    if (!voiceEntitled && staged.action.scope === "PATIENT") {
      onUpgradeRequest();
      return;
    }

    setOrbState("working");
    const result = await onExecuteAction(staged.action, staged.transcript);
    if (result.ok) {
      if (result.logId) {
        setLastUndo({ logId: result.logId, summary: staged.action.summary });
      }
      setStaged(null);
      setLiveTranscript("");
      setComposerOpen(false);
      setOrbState("confirmed");
      stateTimerRef.current = window.setTimeout(() => setOrbState("idle"), 1300);
    } else {
      setOrbState("canceled");
      stateTimerRef.current = window.setTimeout(() => setOrbState("idle"), 1200);
    }
  }, [onExecuteAction, onUpgradeRequest, staged, voiceEntitled]);

  // Global Space to speak, Escape to cancel.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (
          orbStateRef.current !== "idle" ||
          staged !== null ||
          composerOpen ||
          liveTranscript.length > 0
        ) {
          e.preventDefault();
          cancelAll();
        }
        return;
      }

      if (e.code === "Space" && !inField && !e.repeat) {
        e.preventDefault();
        if (orbStateRef.current === "listening") {
          stopListeningAndParse();
        } else if (orbStateRef.current === "idle") {
          startListening();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cancelAll,
    composerOpen,
    liveTranscript.length,
    staged,
    startListening,
    stopListeningAndParse,
  ]);

  // Hands-free "Hello Niko" / "Only Niko" continuous wake listener.
  useEffect(() => {
    if (!wakeWordEnabled) {
      try {
        wakeRecRef.current?.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
      return;
    }

    const SpeechCtor = getSpeechCtor();
    if (!SpeechCtor || orbState === "listening") return;

    const rec = new SpeechCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-IN";
    wakeRecRef.current = rec;

    rec.onresult = (event) => {
      const idx = event.resultIndex;
      const latestResult = event.results[idx];
      if (!latestResult) return;
      const { wakeTriggered, remainder } = stripWakeWordPrefix(
        latestResult[0].transcript
      );
      if (!wakeTriggered) return;

      try {
        rec.stop();
      } catch {
        // ignore
      }
      if (remainder.length > 5 && latestResult.isFinal) {
        evaluateCommand(remainder);
      } else {
        startListening();
      }
    };

    rec.onend = () => {
      if (wakeWordEnabled && orbStateRef.current === "idle") {
        window.setTimeout(() => {
          try {
            wakeRecRef.current?.start();
          } catch {
            // ignore
          }
        }, 350);
      }
    };

    try {
      rec.start();
    } catch {
      window.setTimeout(() => setWakeWordEnabled(false), 0);
    }

    return () => {
      try {
        rec.abort();
      } catch {
        // ignore
      }
    };
  }, [
    wakeWordEnabled,
    orbState,
    getSpeechCtor,
    evaluateCommand,
    startListening,
  ]);

  // Parametric 3D Volumetric Particle & Harmonic Ribbon Sphere Renderer.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const orbSize = 78;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = orbSize * dpr;
    canvas.height = orbSize * dpr;

    const rows = 36;
    const pointsPerRow = 74;
    const freqData = new Uint8Array(64);
    let rafId = 0;

    const renderFrame = (timestamp: number) => {
      if (!isRendered) {
        lastFrameMsRef.current = timestamp;
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      if (lastFrameMsRef.current === null) lastFrameMsRef.current = timestamp;
      const dt = Math.min((timestamp - lastFrameMsRef.current) / 1000, 0.064);
      lastFrameMsRef.current = timestamp;

      const palette = STATE_PALETTES[orbState];
      let speedMod = 0.65;
      let ampMod = 0.88;
      let pinchEnergy = 0.95;

      if (orbState === "listening") {
        if (analyserRef.current) {
          analyserRef.current.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) sum += freqData[i];
          const norm = sum / (freqData.length * 255);
          levelRef.current = levelRef.current * 0.72 + norm * 0.28;
        } else {
          levelRef.current =
            0.25 + 0.22 * Math.sin(timestamp * 0.008) * Math.sin(timestamp * 0.0034);
        }
        speedMod = 1.05;
        ampMod = 1.1 + levelRef.current * 1.4;
        pinchEnergy = 1.2;
      } else if (orbState === "thinking") {
        speedMod = 1.75;
        ampMod = 0.95;
        pinchEnergy = 1.5;
      } else if (orbState === "working") {
        speedMod = 1.4;
        ampMod = 1.25;
        pinchEnergy = 1.35;
      } else if (orbState === "confirmed") {
        speedMod = 0.8;
        ampMod = 0.72;
        pinchEnergy = 1.3;
      } else if (orbState === "canceled") {
        speedMod = 0.25;
        ampMod = 0.4;
        pinchEnergy = 0.6;
      } else {
        levelRef.current *= 0.85;
      }

      if (!reducedMotion) {
        timeRef.current += dt * speedMod;
      }
      const t = timeRef.current;

      mouseRef.current.x +=
        (mouseRef.current.targetX - mouseRef.current.x) * 0.08;
      mouseRef.current.y +=
        (mouseRef.current.targetY - mouseRef.current.y) * 0.08;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, orbSize, orbSize);

      const cx = orbSize / 2;
      const cy = orbSize / 2;
      const R = orbSize * 0.43;

      // Dark obsidian inner core backdrop makes the cobalt particle sheet gleam cleanly.
      const sphereBg = ctx.createRadialGradient(
        cx - R * 0.25,
        cy - R * 0.28,
        R * 0.08,
        cx,
        cy,
        R
      );
      sphereBg.addColorStop(0, "rgba(28, 36, 56, 0.96)");
      sphereBg.addColorStop(0.75, "rgba(12, 16, 26, 0.98)");
      sphereBg.addColorStop(1, "rgba(9, 12, 19, 1)");
      ctx.fillStyle = sphereBg;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // Ambient backlight halo
      const bgGlow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.18);
      bgGlow.addColorStop(0, palette.glow);
      bgGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bgGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // Outer specular rim ring
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = palette.rim;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      // 3D Parametric Harmonic Sheet
      const rotY = t * 0.34 + mouseRef.current.x;
      const rotX = Math.sin(t * 0.2) * 0.24 + mouseRef.current.y;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const perspective = 210;
      const focalPhase = (t * 0.52) % (Math.PI * 2);

      ctx.globalCompositeOperation = "lighter";

      for (let rIdx = 0; rIdx < rows; rIdx++) {
        const wOffset = (rIdx / (rows - 1) - 0.5) * 2;
        const isCyanRail = wOffset < -0.6;
        const isRimRail = wOffset > 0.6;

        for (let pIdx = 0; pIdx < pointsPerRow; pIdx++) {
          const u = (pIdx / pointsPerRow) * Math.PI * 2;
          const angleDiff = Math.atan2(
            Math.sin(u - focalPhase),
            Math.cos(u - focalPhase)
          );
          const pinch = Math.exp(-((angleDiff * 3.1) ** 2)) * pinchEnergy;

          const theta = u + t * 0.2;
          const sCurve =
            0.68 * Math.cos(u + t * 0.28) + 0.24 * Math.sin(2 * u - t * 0.42);
          const basePhi = Math.PI * 0.5 + sCurve * ampMod;
          const spread =
            wOffset *
            0.42 *
            (0.35 + 0.65 * Math.sin(u + t * 0.3) ** 2) *
            (1 - pinch * 0.82);

          const phi = basePhi + spread;
          const rDist = R * (0.9 - pinch * 0.24);

          const x0 = rDist * Math.sin(phi) * Math.cos(theta);
          const y0 = rDist * Math.cos(phi);
          const z0 = rDist * Math.sin(phi) * Math.sin(theta);

          const x1 = x0 * cosY + z0 * sinY;
          const z1 = -x0 * sinY + z0 * cosY;
          const y1 = y0 * cosX - z1 * sinX;
          const z2 = y0 * sinX + z1 * cosX;

          const f = perspective / (perspective + z2);
          const px = cx + x1 * f;
          const py = cy + y1 * f;
          const depthNorm = Math.max(0, Math.min(1, (z2 + R) / (R * 2)));

          let pColor = palette.body;
          let pAlpha = 0.22 + depthNorm * 0.4;
          let pSize = 0.9;

          if (pinch > 0.4) {
            pColor = palette.pinch;
            pAlpha = Math.min(1, 0.55 + pinch * 0.45);
            pSize = 1.25;
          } else if (isCyanRail) {
            pColor = palette.cyanAccent;
            pAlpha = 0.28 + depthNorm * 0.46;
            pSize = 1;
          } else if (isRimRail) {
            pColor = palette.rim;
            pAlpha = 0.24 + depthNorm * 0.35;
          }

          ctx.fillStyle = pColor;
          ctx.globalAlpha = pAlpha;
          ctx.fillRect(px - pSize * 0.5, py - pSize * 0.5, pSize, pSize);
        }
      }

      // Luminous Caustic Pinch Hotspot
      const fSCurve =
        0.68 * Math.cos(focalPhase + t * 0.28) +
        0.24 * Math.sin(2 * focalPhase - t * 0.42);
      const fPhi = Math.PI * 0.5 + fSCurve * ampMod;
      const fTheta = focalPhase + t * 0.2;
      const fR = R * 0.66;
      const fx0 = fR * Math.sin(fPhi) * Math.cos(fTheta);
      const fy0 = fR * Math.cos(fPhi);
      const fz0 = fR * Math.sin(fPhi) * Math.sin(fTheta);
      const fx1 = fx0 * cosY + fz0 * sinY;
      const fz1 = -fx0 * sinY + fz0 * cosY;
      const fy1 = fy0 * cosX - fz1 * sinX;
      const fz2 = fy0 * sinX + fz1 * cosX;
      const ff = perspective / (perspective + fz2);
      const fpx = cx + fx1 * ff;
      const fpy = cy + fy1 * ff;

      const flare = ctx.createRadialGradient(fpx, fpy, 0, fpx, fpy, R * 0.32);
      flare.addColorStop(0, palette.pinch);
      flare.addColorStop(0.45, palette.cyanAccent);
      flare.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = flare;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(fpx, fpy, R * 0.32, 0, Math.PI * 2);
      ctx.fill();

      // Top glass specular crescent
      ctx.globalCompositeOperation = "source-over";
      const gloss = ctx.createLinearGradient(cx, cy - R, cx, cy);
      gloss.addColorStop(0, "rgba(255,255,255,0.28)");
      gloss.addColorStop(0.6, "rgba(255,255,255,0)");
      ctx.fillStyle = gloss;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy - R * 0.44, R * 0.62, R * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [isRendered, orbState, reducedMotion]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    setLiveTranscript(cleaned);
    setManualInput("");
    evaluateCommand(cleaned);
  };

  const inPatientContext =
    currentSection === "consult" && Boolean(activePatientName);

  const contextHint =
    orbState === "listening"
      ? liveTranscript || "Listening… speak naturally"
      : orbState === "thinking"
        ? "Resolving intent…"
        : orbState === "working"
          ? "Applying update…"
          : orbState === "confirmed"
            ? "Committed"
            : orbState === "canceled"
              ? "Canceled"
              : inPatientContext
                ? `${activePatientName} · Space or “Hello Niko”`
                : "Clinic voice · Space or “Hello Niko”";

  const quickPhrases = inPatientContext
    ? QUICK_PHRASES_CONSULT
    : QUICK_PHRASES_CLINIC;

  return (
    <div
      ref={dockRef}
      style={
        {
          "--dock-offset": `${sidebarOffsetPx / 2}px`,
          contentVisibility: "auto",
          containIntrinsicSize: "auto 96px",
        } as React.CSSProperties
      }
      className="fixed bottom-4 left-1/2 -translate-x-1/2 md:translate-x-[calc(-50%+var(--dock-offset))] z-40 w-[calc(100%-24px)] max-w-[540px] flex flex-col items-center gap-2.5 pointer-events-none print:hidden transition-all duration-200 ease-out"
    >
      {/* Expanded Staged Confirmation / Typing Sheet */}
      {(staged || composerOpen || lastUndo) && (
        <div className="w-full rounded-2xl bg-[#11151E]/95 text-white border border-white/14 backdrop-blur-2xl shadow-[0_24px_64px_-16px_rgba(12,15,22,0.55)] p-3.5 flex flex-col gap-2.5 pointer-events-auto">
          {staged && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      staged.scope === "PATIENT" ? "bg-[#225BFF]" : "bg-[#38BDF8]"
                    }`}
                  />
                  <span className="text-[11.5px] font-medium text-white/75">
                    {staged.scope === "PATIENT"
                      ? `Patient chart · ${activePatientName ?? "Active"}`
                      : "Clinic workspace command"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={cancelAll}
                  aria-label="Cancel staged voice action"
                  className="text-white/55 hover:text-white p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <p className="text-[13.5px] font-medium text-white leading-snug">
                {staged.action ? staged.action.summary : staged.hint}
              </p>

              {staged.allergyConflict && (
                <div className="flex items-start gap-2 rounded-xl bg-red-500/18 border border-red-400/35 px-3 py-2 text-[12px] text-red-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{staged.allergyConflict}</span>
                </div>
              )}

              {staged.action && (
                <div className="flex items-center gap-2 pt-0.5">
                  {!voiceEntitled && staged.action.scope === "PATIENT" ? (
                    <button
                      type="button"
                      onClick={onUpgradeRequest}
                      className="flex-1 h-8 rounded-full bg-[#225BFF] text-white text-[12.5px] font-medium px-4 hover:opacity-92 transition-opacity"
                    >
                      Upgrade to Pro to execute voice edits
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void confirmStaged()}
                      className="flex-1 h-8 rounded-full bg-[#225BFF] text-white text-[12.5px] font-medium px-4 inline-flex items-center justify-center gap-1.5 hover:opacity-92 transition-opacity"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        {staged.allergyConflict ? "Override & apply" : "Confirm"}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={cancelAll}
                    className="h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/16 text-[12.5px] font-medium text-white/85"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {composerOpen && (
            <div className="flex flex-col gap-2">
              <form onSubmit={handleManualSubmit} className="relative">
                <label htmlFor="voice-dock-input" className="sr-only">
                  Enter clinical or clinic command
                </label>
                <input
                  id="voice-dock-input"
                  autoFocus
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={
                    inPatientContext
                      ? `Command for ${activePatientName} or clinic…`
                      : "Say or type clinic command (e.g. Start consultation)…"
                  }
                  className="w-full h-9 pl-3.5 pr-9 rounded-xl bg-white/8 border border-white/14 text-[13px] text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
                />
                <button
                  type="submit"
                  aria-label="Run command"
                  className="absolute right-1.5 top-1.5 h-6 w-6 rounded-lg bg-[#225BFF] text-white inline-flex items-center justify-center"
                >
                  <CornerDownLeft className="h-3 w-3" />
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {quickPhrases.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      setLiveTranscript(phrase);
                      evaluateCommand(phrase);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/14 text-white/75 hover:text-white transition-colors"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            </div>
          )}

          {lastUndo && onUndoLast && !staged && (
            <div className="flex items-center justify-between gap-2 text-[11.5px] text-white/70">
              <span className="truncate">{lastUndo.summary}</span>
              <button
                type="button"
                onClick={async () => {
                  await onUndoLast(lastUndo.logId);
                  setLastUndo(null);
                }}
                className="shrink-0 inline-flex items-center gap-1 font-medium text-[#60A5FA] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Undo</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sleek Bottom-Center Dynamic Hardware Pill + Levitating 3D Volumetric Sphere */}
      <div
        role="region"
        aria-label="Niko Voice Dock"
        className="relative h-[58px] pl-3.5 pr-2.5 rounded-full bg-[#11151E]/92 dark:bg-[#161B26]/95 border border-white/14 backdrop-blur-2xl shadow-[0_20px_50px_-10px_rgba(12,15,22,0.45)] flex items-center gap-3 pointer-events-auto"
      >
        {/* Protruding 3D Parametric Particle Sphere */}
        <button
          type="button"
          onClick={() =>
            orbState === "listening"
              ? stopListeningAndParse()
              : startListening()
          }
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
            const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
            mouseRef.current.targetX = Math.max(-1, Math.min(1, nx)) * 0.45;
            mouseRef.current.targetY = Math.max(-1, Math.min(1, ny)) * 0.45;
          }}
          onPointerLeave={() => {
            mouseRef.current.targetX = 0;
            mouseRef.current.targetY = 0;
          }}
          aria-label={
            orbState === "listening"
              ? "Finish speaking"
              : "Activate Niko voice orb (Space)"
          }
          className={`relative -mt-3 -ml-1.5 h-[78px] w-[78px] shrink-0 rounded-full flex items-center justify-center transition-transform duration-200 active:scale-95 ${
            orbState === "listening" ? "scale-[1.06]" : "hover:scale-[1.03]"
          }`}
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="h-[78px] w-[78px] block pointer-events-none"
          />
          {orbState === "confirmed" ? (
            <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <Check className="h-5 w-5 text-emerald-300" strokeWidth={2.5} />
            </span>
          ) : orbState === "listening" ? (
            <span className="absolute bottom-2.5 right-2.5 h-4 w-4 rounded-full bg-[#225BFF] border border-white/60 flex items-center justify-center pointer-events-none">
              <Mic className="h-2.5 w-2.5 text-white" />
            </span>
          ) : null}
        </button>

        {/* Live Context Whisper */}
        <div
          onClick={() =>
            orbState === "listening"
              ? stopListeningAndParse()
              : startListening()
          }
          className="min-w-0 flex-1 pr-1 cursor-pointer"
        >
          <p
            role="status"
            aria-live="polite"
            className="text-[12.5px] font-medium text-white truncate max-w-[240px] sm:max-w-[290px]"
          >
            {contextHint}
          </p>
        </div>

        {/* Minimal Hardware Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWakeWordEnabled((v) => !v)}
            aria-pressed={wakeWordEnabled}
            disabled={!speechSupported}
            title={
              speechSupported
                ? 'Hands-free wake phrase ("Hello Niko" / "Only Niko")'
                : "Web Speech recognition unavailable"
            }
            className={`h-8 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
              wakeWordEnabled
                ? "bg-[#225BFF] text-white"
                : "bg-white/8 text-white/75 hover:text-white disabled:opacity-35"
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {wakeWordEnabled ? "Wake on" : "Niko"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            aria-expanded={composerOpen}
            aria-label="Type a voice command"
            title="Type command"
            className={`h-8 w-8 rounded-full inline-flex items-center justify-center transition-colors ${
              composerOpen
                ? "bg-white text-[#11151E]"
                : "bg-white/8 text-white/75 hover:text-white"
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>

          {(orbState !== "idle" || staged !== null) && (
            <button
              type="button"
              onClick={cancelAll}
              aria-label="Cancel (Escape)"
              title="Cancel (Esc)"
              className="h-8 w-8 rounded-full bg-red-500/20 text-red-300 hover:bg-red-500/30 inline-flex items-center justify-center"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
