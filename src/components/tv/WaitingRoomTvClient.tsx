"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { TvBoardPayload } from "@/lib/doctor-types";

interface WaitingRoomTvClientProps {
  clinicSlug: string;
  initialClinicName: string;
  initialTvEnabled: boolean;
  initialBoard: TvBoardPayload | null;
}

export function WaitingRoomTvClient({
  clinicSlug,
  initialClinicName,
  initialTvEnabled,
  initialBoard,
}: WaitingRoomTvClientProps) {
  const [board, setBoard] = useState<TvBoardPayload | null>(initialBoard);
  const [tvEnabled, setTvEnabled] = useState(initialTvEnabled);
  const [connected, setConnected] = useState(false);
  const [clockText, setClockText] = useState("");

  useEffect(() => {
    const updateClock = () => {
      setClockText(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const es = new EventSource(
      `/api/tv/${encodeURIComponent(clinicSlug)}/stream`
    );

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    es.addEventListener("board", (event) => {
      try {
        const nextBoard = JSON.parse(
          (event as MessageEvent<string>).data
        ) as TvBoardPayload;
        setBoard(nextBoard);
        setTvEnabled(true);
        setConnected(true);
      } catch {
        // ignore malformed frame
      }
    });

    es.addEventListener("gated", () => {
      setTvEnabled(false);
      setConnected(false);
      es.close();
    });

    return () => es.close();
  }, [clinicSlug]);

  if (!tvEnabled) {
    return (
      <main className="min-h-screen bg-[#0C0F16] text-white flex flex-col items-center justify-center p-8 text-center">
        <Image
          src="/brand/cliniq-logo.png"
          alt="Cliniq"
          width={44}
          height={44}
          className="h-11 w-11 object-contain mb-5"
        />
        <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-tight">
          {initialClinicName}
        </h1>
        <p className="text-[15px] text-white/70 max-w-md mt-2">
          Live Waiting Room TV broadcasting is included with Cliniq Pro. Upgrade
          in the doctor dashboard to stream real-time consultation queues onto
          lobby displays.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 h-10 px-5 rounded-full bg-[#225BFF] text-white text-[13.5px] font-medium inline-flex items-center"
        >
          Return to doctor workspace
        </Link>
      </main>
    );
  }

  const nowServing = board?.nowServing ?? null;
  const upNext = board?.upNext ?? [];

  return (
    <main className="min-h-screen bg-[#0C0F16] text-white p-6 sm:p-10 flex flex-col justify-between gap-8">
      {/* Top Broadcast Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex items-center gap-3.5">
          <Image
            src="/brand/cliniq-logo.png"
            alt="Cliniq"
            width={34}
            height={34}
            className="h-8.5 w-8.5 object-contain"
          />
          <div>
            <h1 className="text-[20px] sm:text-[24px] font-semibold tracking-tight">
              {board?.clinicName ?? initialClinicName}
            </h1>
            <p className="text-[13px] text-white/60">Waiting room queue</p>
          </div>
        </div>

        <div className="flex items-center gap-4 tabular-nums">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/8 text-[13px] text-white/85">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <span>{connected ? "Live feed" : "Connecting"}</span>
          </span>
          {clockText && (
            <span className="text-[22px] sm:text-[26px] font-semibold text-white">
              {clockText}
            </span>
          )}
        </div>
      </header>

      {/* Main Split Stage */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Now Serving Focal Card */}
        <section
          aria-label="Now serving"
          className="lg:col-span-7 rounded-3xl bg-white/[0.04] border border-white/12 p-8 sm:p-12 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#225BFF] text-white text-[14px] font-medium">
              Now serving
            </span>
            {nowServing?.tokenLabel && (
              <span className="text-[18px] font-semibold text-white/80 tabular-nums">
                Token {nowServing.tokenLabel}
              </span>
            )}
          </div>

          <div className="my-auto py-8">
            <p className="text-[44px] sm:text-[64px] font-semibold tracking-tight leading-[1.06]">
              {nowServing ? nowServing.displayName : "Ready for next patient"}
            </p>
            <p className="text-[18px] sm:text-[22px] text-white/70 mt-4">
              {nowServing
                ? `${nowServing.doctorName} · ${nowServing.cabinLabel ?? "Consultation Room"}`
                : `${board?.waitingCount ?? 0} waiting in queue`}
            </p>
          </div>

          <div className="flex items-center justify-between text-[14px] text-white/60 border-t border-white/10 pt-4 tabular-nums">
            <span>
              Doctor status:{" "}
              <strong className="text-white font-medium">
                {board?.doctorStatus === "IN_CONSULT"
                  ? "In consultation"
                  : board?.doctorStatus === "READY"
                    ? "Calling next"
                    : "Available soon"}
              </strong>
            </span>
            <span>{board?.completedTodayCount ?? 0} consultations completed today</span>
          </div>
        </section>

        {/* Up Next Column */}
        <section
          aria-label="Up next in queue"
          className="lg:col-span-5 rounded-3xl bg-white/[0.03] border border-white/10 p-6 sm:p-8 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold text-white">Up next</h2>
            <span className="text-[13px] text-white/60 tabular-nums">
              {board?.waitingCount ?? upNext.length} waiting
            </span>
          </div>

          <div className="flex-1 flex flex-col gap-3">
            {upNext.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-[15px] text-white/45 text-center">
                No upcoming patients queued right now.
              </div>
            ) : (
              upNext.map((entry, idx) => (
                <div
                  key={entry.appointmentId}
                  className="rounded-2xl bg-white/[0.05] border border-white/10 px-5 py-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-[20px] sm:text-[22px] font-semibold truncate">
                      {entry.displayName}
                    </p>
                    <p className="text-[13px] text-white/60 truncate mt-0.5">
                      {entry.doctorName}
                      {entry.cabinLabel ? ` · ${entry.cabinLabel}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-[13px] font-semibold">
                      {entry.tokenLabel ?? `#${idx + 1}`}
                    </span>
                    <p className="text-[11px] text-white/50 mt-1">
                      {idx === 0 ? "Next in line" : `${idx + 1} in queue`}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
