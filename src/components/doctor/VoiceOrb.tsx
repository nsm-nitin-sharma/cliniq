"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CornerDownLeft,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import type {
  ParsedVoiceCommand,
  PrescriptionItemDTO,
  VoiceOrbState,
  VoiceScopeMode,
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
  scope: VoiceScopeMode;
  onScopeChange: (scope: VoiceScopeMode) => void;
  activePatientName: string | null;
  patientAllergies: string[];
  activeMedications: PrescriptionItemDTO[];
  voiceEntitled: boolean;
  onUpgradeRequest: () => void;
  onExecuteAction: (
    action: VoiceStagedActionPayload,
    transcript: string
  ) => Promise<{ ok: boolean; logId?: string; message?: string }>;
  onUndoLast?: (logId: string) => Promise<void>;
}

const STATE_LABEL: Record<VoiceOrbState, string> = {
  idle: "Ready · Press Space or say Hello Niko",
  listening: "Listening… speak naturally",
  thinking: "Interpreting clinical intent…",
  working: "Applying chart update…",
  confirmed: "Committed cleanly",
  canceled: "Canceled",
};

const QUICK_PROMPTS = [
  "Decrease Metformin from 500 to 200",
  "BP 122/78 pulse 74",
  "Next patient",
];

export function VoiceOrb({
  scope,
  onScopeChange,
  activePatientName,
  patientAllergies,
  activeMedications,
  voiceEntitled,
  onUpgradeRequest,
  onExecuteAction,
  onUndoLast,
}: VoiceOrbProps) {
  const [orbState, setOrbState] = useState<VoiceOrbState>("idle");
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [manualInput, setManualInput] = useState("");
  const [staged, setStaged] = useState<ParsedVoiceCommand | null>(null);
  const [lastUndo, setLastUndo] = useState<{
    logId: string;
    summary: string;
  } | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isRendered, setIsRendered] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelRef = useRef<number>(0);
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

  // Modern Web Guidance: pause harmonic canvas animations when container is skipped or tab hidden.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onVisibilityChange = () => {
      setIsRendered(!document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onContentVisibility = (event: Event) => {
      const cvEvent = event as Event & { skipped?: boolean };
      if (typeof cvEvent.skipped === "boolean") {
        setIsRendered(!cvEvent.skipped && !document.hidden);
      }
    };
    el.addEventListener("contentvisibilityautostatechange", onContentVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      el.removeEventListener(
        "contentvisibilityautostatechange",
        onContentVisibility
      );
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
      // Microphone permission may be declined; acoustic orb modulates gently without erroring.
    }
  }, []);

  const evaluateCommand = useCallback(
    (rawTranscript: string) => {
      setOrbState("thinking");
      if (stateTimerRef.current) window.clearTimeout(stateTimerRef.current);

      stateTimerRef.current = window.setTimeout(() => {
        const parsed = parseClinicalVoiceCommand({
          transcript: rawTranscript,
          preferredScope: scope,
          activePatientName,
          patientAllergies,
          activeMedications,
        });

        if (parsed.action?.kind === "CANCEL_VOICE") {
          setStaged(null);
          setLiveTranscript("");
          setOrbState("canceled");
          stateTimerRef.current = window.setTimeout(
            () => setOrbState("idle"),
            1100
          );
          return;
        }

        setStaged(parsed);
        setOrbState("idle");
      }, 220);
    },
    [scope, activePatientName, patientAllergies, activeMedications]
  );

  const cancelListening = useCallback(() => {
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
    setOrbState("canceled");
    stateTimerRef.current = window.setTimeout(() => setOrbState("idle"), 1150);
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
    if (!SpeechCtor) return;

    try {
      wakeRecRef.current?.abort();
    } catch {
      // pause wake listener during active capture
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
    }
  }, [getSpeechCtor, startAudioMeter, stopAudioMeter, stopListeningAndParse]);

  const confirmStaged = useCallback(async () => {
    if (!staged?.action) return;
    const isPatientWrite = staged.action.scope === "PATIENT";
    if (!voiceEntitled && isPatientWrite) {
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
      setOrbState("confirmed");
      stateTimerRef.current = window.setTimeout(() => setOrbState("idle"), 1350);
    } else {
      setOrbState("canceled");
      stateTimerRef.current = window.setTimeout(() => setOrbState("idle"), 1350);
    }
  }, [onExecuteAction, onUpgradeRequest, staged, voiceEntitled]);

  // Global Spacebar to toggle acoustic capture & Escape to cancel cleanly.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const target = e.target as HTMLElement | null;
      const isTextField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (
          orbStateRef.current !== "idle" ||
          staged !== null ||
          liveTranscript.length > 0
        ) {
          e.preventDefault();
          cancelListening();
        }
        return;
      }

      if (e.code === "Space" && !isTextField && !e.repeat) {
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
    cancelListening,
    liveTranscript.length,
    staged,
    startListening,
    stopListeningAndParse,
  ]);

  // Continuous low-power Wake Word Detector ("Hello Niko" / "Only Niko").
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
      const phrase = latestResult[0].transcript;
      const { wakeTriggered, remainder } = stripWakeWordPrefix(phrase);
      if (!wakeTriggered) return;

      if (remainder.length > 5 && latestResult.isFinal) {
        try {
          rec.stop();
        } catch {
          // ignore
        }
        evaluateCommand(remainder);
      } else {
        try {
          rec.stop();
        } catch {
          // ignore
        }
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
  }, [wakeWordEnabled, orbState, getSpeechCtor, evaluateCommand, startListening]);

  // Harmonic fluid field renderer inside <canvas> — pauses completely in idle or hidden.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 128;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawStatic = () => {
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const grad = ctx.createRadialGradient(cx, cy - 8, 6, cx, cy, 48);
      if (orbState === "confirmed") {
        grad.addColorStop(0, "rgba(16, 185, 129, 0.35)");
        grad.addColorStop(1, "rgba(16, 185, 129, 0.04)");
      } else if (orbState === "canceled") {
        grad.addColorStop(0, "rgba(220, 38, 38, 0.28)");
        grad.addColorStop(1, "rgba(220, 38, 38, 0.02)");
      } else {
        grad.addColorStop(0, "rgba(34, 91, 255, 0.28)");
        grad.addColorStop(1, "rgba(34, 91, 255, 0.03)");
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fill();
    };

    if (orbState === "idle" || reducedMotion || !isRendered) {
      drawStatic();
      return;
    }

    let rafId = 0;
    const freqData = new Uint8Array(64);
    const startMs = performance.now();

    const tick = (now: number) => {
      const t = (now - startMs) * 0.001;
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;

      if (analyserRef.current && orbState === "listening") {
        analyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) sum += freqData[i];
        const rawLevel = sum / (freqData.length * 255);
        levelRef.current = levelRef.current * 0.72 + rawLevel * 0.28;
      } else if (orbState === "listening") {
        levelRef.current = 0.22 + 0.14 * Math.sin(t * 4.5);
      } else if (orbState === "thinking" || orbState === "working") {
        levelRef.current = 0.34;
      } else {
        levelRef.current = levelRef.current * 0.85;
      }

      const amp = orbState === "canceled" ? 1.5 : 3 + levelRef.current * 14;
      const rings = orbState === "thinking" ? 4 : 3;

      for (let r = 0; r < rings; r++) {
        ctx.beginPath();
        const baseR = 34 + r * 6;
        const speed = orbState === "thinking" ? 4.2 + r : 2.1 + r * 0.7;
        for (let a = 0; a <= 64; a++) {
          const theta = (a / 64) * Math.PI * 2;
          const wave =
            Math.sin(theta * (3 + r) + t * speed) * amp * (1 - r * 0.2) +
            Math.cos(theta * 2 - t * 1.9) * (amp * 0.4);
          const rad = baseR + wave;
          const x = cx + Math.cos(theta) * rad;
          const y = cy + Math.sin(theta) * rad;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        if (orbState === "confirmed") {
          ctx.strokeStyle = `rgba(16, 185, 129, ${0.65 - r * 0.16})`;
        } else if (orbState === "canceled") {
          ctx.strokeStyle = `rgba(220, 38, 38, ${0.5 - r * 0.14})`;
        } else {
          ctx.strokeStyle = `rgba(34, 91, 255, ${0.72 - r * 0.18})`;
        }
        ctx.lineWidth = r === 0 ? 2 : 1.25;
        ctx.stroke();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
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

  return (
    <section
      ref={stageRef}
      aria-label="Acoustic Voice Copilot"
      className="rounded-2xl border border-rule bg-surface p-4 flex flex-col gap-3.5"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 320px",
      }}
    >
      {/* Header + Scope Control */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-2 w-2 rounded-full shrink-0 transition-colors duration-200 ${
              orbState === "listening" || orbState === "working"
                ? "bg-brand"
                : orbState === "confirmed"
                  ? "bg-emerald-500"
                  : orbState === "canceled"
                    ? "bg-red-500"
                    : "bg-ink/25"
            }`}
          />
          <span className="text-[13px] font-semibold text-ink truncate">
            Voice Copilot
          </span>
        </div>

        <button
          type="button"
          onClick={() => setWakeWordEnabled((v) => !v)}
          aria-pressed={wakeWordEnabled}
          disabled={!speechSupported}
          title={
            speechSupported
              ? 'Toggle hands-free "Hello Niko" / "Only Niko" wake phrase'
              : "Wake word requires a Web Speech compatible browser"
          }
          className={`h-7 px-2.5 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 ${
            wakeWordEnabled
              ? "bg-brand text-white"
              : "bg-recessed text-muted hover:text-ink disabled:opacity-45"
          }`}
        >
          <Volume2 className="h-3 w-3" strokeWidth={1.8} />
          <span>{wakeWordEnabled ? "Wake active" : "Hello Niko"}</span>
        </button>
      </div>

      {/* Explicit Scope Selector */}
      <div
        role="group"
        aria-label="Command execution scope"
        className="grid grid-cols-2 p-1 rounded-xl bg-recessed gap-1"
      >
        <button
          type="button"
          onClick={() => onScopeChange("PATIENT")}
          className={`h-7 rounded-lg text-[12px] font-medium px-2 truncate transition-all duration-150 ${
            scope === "PATIENT"
              ? "bg-surface text-ink shadow-xs"
              : "text-muted hover:text-ink"
          }`}
        >
          {activePatientName
            ? `Patient · ${activePatientName.split(" ")[0]}`
            : "This patient"}
        </button>
        <button
          type="button"
          onClick={() => onScopeChange("GLOBAL")}
          className={`h-7 rounded-lg text-[12px] font-medium px-2 truncate transition-all duration-150 ${
            scope === "GLOBAL"
              ? "bg-surface text-ink shadow-xs"
              : "text-muted hover:text-ink"
          }`}
        >
          Whole clinic
        </button>
      </div>

      {/* Sculptural Acoustic Microphone Orb */}
      <div className="flex flex-col items-center justify-center py-2">
        <div className="relative flex items-center justify-center h-[128px] w-[128px]">
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-[128px] w-[128px]"
          />

          <button
            type="button"
            onClick={() =>
              orbState === "listening"
                ? stopListeningAndParse()
                : startListening()
            }
            aria-label={
              orbState === "listening"
                ? "Finish voice instruction"
                : "Activate voice copilot"
            }
            className={`relative z-10 h-[76px] w-[76px] rounded-full flex items-center justify-center border transition-transform duration-200 active:scale-95 ${
              orbState === "listening"
                ? "bg-brand border-brand text-white shadow-[0_12px_32px_-8px_rgba(34,91,255,0.65)] scale-[1.04]"
                : orbState === "thinking" || orbState === "working"
                  ? "bg-ink border-ink text-surface scale-[0.98]"
                  : orbState === "confirmed"
                    ? "bg-emerald-600 border-emerald-600 text-white"
                    : orbState === "canceled"
                      ? "bg-red-600/12 border-red-500/40 text-red-600 scale-95"
                      : "bg-surface border-rule text-ink hover:border-brand/50 shadow-[0_8px_24px_-12px_rgba(15,17,21,0.22)]"
            }`}
          >
            {orbState === "confirmed" ? (
              <Check className="h-6 w-6" strokeWidth={2} />
            ) : orbState === "canceled" ? (
              <MicOff className="h-6 w-6" strokeWidth={1.75} />
            ) : orbState === "thinking" || orbState === "working" ? (
              <Sparkles className="h-6 w-6 animate-pulse" strokeWidth={1.75} />
            ) : (
              <Mic className="h-6 w-6" strokeWidth={1.8} />
            )}
          </button>
        </div>

        <p
          role="status"
          aria-live="polite"
          className="text-[12px] text-muted text-center mt-1 px-2"
        >
          {liveTranscript ? `“${liveTranscript}”` : STATE_LABEL[orbState]}
        </p>

        <div className="flex items-center gap-2 mt-1.5 text-[11px] text-muted tabular-nums">
          <kbd className="px-1.5 py-0.5 rounded bg-recessed border border-rule text-[10.5px]">
            Space
          </kbd>
          <span>Speak</span>
          <span className="opacity-35">·</span>
          <kbd className="px-1.5 py-0.5 rounded bg-recessed border border-rule text-[10.5px]">
            Esc
          </kbd>
          <span>Cancel</span>
        </div>
      </div>

      {/* Staged Clinical Action Confirmation Card */}
      {staged && (
        <div
          className={`rounded-xl border p-3 flex flex-col gap-2.5 ${
            staged.allergyConflict
              ? "border-red-500/45 bg-red-500/6"
              : "border-brand/30 bg-ice/60"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface text-ink border border-rule">
              {staged.scope === "PATIENT" ? "Patient chart edit" : "Clinic action"}
            </span>
            <button
              type="button"
              onClick={cancelListening}
              aria-label="Discard staged voice action"
              className="text-muted hover:text-ink p-0.5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="text-[12.5px] font-medium text-ink leading-snug">
            {staged.action ? staged.action.summary : staged.hint}
          </p>

          {staged.allergyConflict && (
            <div className="flex items-start gap-2 rounded-lg bg-red-500/12 px-2.5 py-2 text-[11.5px] text-red-700 dark:text-red-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{staged.allergyConflict}</span>
            </div>
          )}

          {staged.action && (
            <div className="flex items-center gap-2 pt-0.5">
              {!voiceEntitled && staged.action.scope === "PATIENT" ? (
                <button
                  type="button"
                  onClick={onUpgradeRequest}
                  className="flex-1 h-8 rounded-full bg-brand text-white text-[12px] font-medium px-3 hover:opacity-92 transition-opacity"
                >
                  Unlock Pro to execute
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void confirmStaged()}
                  className="flex-1 h-8 rounded-full bg-ink text-surface text-[12px] font-medium px-3 inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {staged.allergyConflict ? "Override & Apply" : "Confirm"}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={cancelListening}
                className="h-8 px-3 rounded-full bg-surface border border-rule text-[12px] font-medium text-muted hover:text-ink"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* Keyboard fallback & instant phrase input */}
      <form onSubmit={handleManualSubmit} className="relative">
        <label htmlFor="voice-command-fallback" className="sr-only">
          Type a voice command or instruction
        </label>
        <input
          id="voice-command-fallback"
          type="text"
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
          placeholder="Type command (e.g. Decrease Metformin 500 to 200)"
          className="w-full h-9 pl-3 pr-9 rounded-xl bg-recessed border border-transparent text-[12.5px] text-ink placeholder:text-muted/75 focus:outline-none focus:border-ink/25"
        />
        <button
          type="submit"
          aria-label="Run voice instruction"
          className="absolute right-1.5 top-1.5 h-6 w-6 rounded-lg bg-surface text-ink inline-flex items-center justify-center border border-rule hover:bg-ice"
        >
          <CornerDownLeft className="h-3 w-3" />
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((phrase) => (
          <button
            key={phrase}
            type="button"
            onClick={() => {
              setLiveTranscript(phrase);
              evaluateCommand(phrase);
            }}
            className="text-[11px] px-2.5 py-1 rounded-full bg-recessed hover:bg-secondary-pill text-muted hover:text-ink transition-colors truncate max-w-full"
          >
            {phrase}
          </button>
        ))}
      </div>

      {lastUndo && onUndoLast && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-rule text-[11.5px] text-muted">
          <span className="truncate">{lastUndo.summary}</span>
          <button
            type="button"
            onClick={async () => {
              await onUndoLast(lastUndo.logId);
              setLastUndo(null);
            }}
            className="shrink-0 inline-flex items-center gap-1 font-medium text-brand hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Undo</span>
          </button>
        </div>
      )}
    </section>
  );
}
