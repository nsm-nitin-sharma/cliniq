"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { signIn } from "next-auth/react";
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Clock,
  ExternalLink,
  Globe,
  Lock,
  MapPin,
  Monitor,
  Moon,
  Phone,
  ShieldCheck,
  Star,
  Stethoscope,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { DotNumber } from "@/components/doctor/ClinicalVisuals";
import type {
  ConfirmedBookingTicketDTO,
  DoctorPublicProfileDTO,
  HoldOnlineSlotResult,
} from "@/lib/booking-engine";
import type { DayAvailabilitySnapshot } from "@/lib/booking-pubsub";

interface DoctorBookingClientProps {
  profile: DoctorPublicProfileDTO;
  initialDays: DayAvailabilitySnapshot[];
  initialServiceId: string | null;
  initialDateIso: string | null;
  initialSlotIso: string | null;
  viewer: {
    isAuthenticated: boolean;
    name: string | null;
    email: string | null;
  };
}

interface PatientOption {
  id: string | null;
  label: string;
}

interface RazorpaySuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open: () => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckoutInstance;

const DAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;
}

function minsToClock(mins: number): string {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatDayTabParts(dateIso: string, idx: number): {
  top: string;
  num: string;
} {
  const dt = new Date(`${dateIso}T00:00:00.000Z`);
  const dow = DAY_NAMES_SHORT[dt.getUTCDay()];
  const dayNum = String(dt.getUTCDate());
  return {
    top: idx === 0 ? "Today" : idx === 1 ? "Tmrw" : dow,
    num: dayNum,
  };
}

function formatLongDate(dateIso: string): string {
  const dt = new Date(`${dateIso}T00:00:00.000Z`);
  return dt.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function loadRazorpayCheckoutScript(): Promise<RazorpayConstructor | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(null);
      return;
    }
    const existing = (window as unknown as { Razorpay?: RazorpayConstructor })
      .Razorpay;
    if (existing) {
      resolve(existing);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      resolve(
        (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay ??
          null
      );
    };
    script.onerror = () => resolve(null);
    document.body.appendChild(script);
  });
}

function formatIcsUtc(iso: string): string {
  return iso.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function downloadTicketCalendarFile(ticket: ConfirmedBookingTicketDTO): void {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cliniq//Appointment//EN",
    "BEGIN:VEVENT",
    `UID:${ticket.appointmentId}@cliniq`,
    `DTSTAMP:${formatIcsUtc(new Date().toISOString())}`,
    `DTSTART:${formatIcsUtc(ticket.startsAt)}`,
    `DTEND:${formatIcsUtc(ticket.endsAt)}`,
    `SUMMARY:${ticket.doctorName}: ${ticket.serviceName} (${ticket.tokenLabel})`,
    `LOCATION:${ticket.clinicName}${ticket.clinicAddress ? `, ${ticket.clinicAddress}` : ""}`,
    `DESCRIPTION:Token ${ticket.tokenLabel} at ${ticket.clinicName}. Platform booking lock paid.`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cliniq-${ticket.tokenLabel.toLowerCase()}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getThemeSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function getServerThemeSnapshot() {
  return false;
}

export function DoctorBookingClient({
  profile,
  initialDays,
  initialServiceId,
  initialDateIso,
  initialSlotIso,
  viewer,
}: DoctorBookingClientProps) {
  const reducedMotion = useReducedMotion();
  const darkMode = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  const [days, setDays] = useState<DayAvailabilitySnapshot[]>(initialDays);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(
    initialServiceId
  );
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => {
    if (
      initialDateIso &&
      initialDays.some((d) => d.dateIso === initialDateIso)
    ) {
      return initialDateIso;
    }
    return (
      initialDays.find((d) => d.isOpen && d.slots.length > 0)?.dateIso ??
      initialDays[0]?.dateIso ??
      ""
    );
  });
  const [selectedSlotIso, setSelectedSlotIso] = useState<string | null>(
    initialSlotIso
  );

  const [loadingSlots, setLoadingSlots] = useState(false);
  const [sseStatus, setSseStatus] = useState<"connecting" | "live">(
    "connecting"
  );
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  const [patientOptions, setPatientOptions] = useState<PatientOption[]>(() =>
    viewer.isAuthenticated
      ? [{ id: null, label: `${viewer.name ?? "Myself"} (Self)` }]
      : []
  );
  const [dependentProfileId, setDependentProfileId] = useState<string | null>(
    null
  );
  const [patientPhone, setPatientPhone] = useState("");
  const [visitNote, setVisitNote] = useState("");

  const [holdingBusy, setHoldingBusy] = useState(false);
  const [verifyingBusy, setVerifyingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [activeHold, setActiveHold] = useState<HoldOnlineSlotResult | null>(
    null
  );
  const [holdSecondsLeft, setHoldSecondsLeft] = useState(0);
  const [confirmedTicket, setConfirmedTicket] =
    useState<ConfirmedBookingTicketDTO | null>(null);

  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authPending, setAuthPending] = useState(false);
  const authDialogRef = useRef<HTMLDialogElement>(null);

  const selectedService =
    profile.services.find((s) => s.id === selectedServiceId) ??
    profile.services[0];

  const activeDay =
    days.find((d) => d.dateIso === selectedDateIso) ?? days[0] ?? null;

  const toggleTheme = () => {
    const next = !darkMode;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("cliniq-theme", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  };

  // Load authenticated patient profile + family dependents lazily for "Book for" picker.
  useEffect(() => {
    if (!viewer.isAuthenticated) return;
    let active = true;
    fetch("/api/patient/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            profile?: {
              fullName: string;
              phone: string;
              dependents?: Array<{ id: string; fullName: string }>;
            } | null;
          } | null
        ) => {
          if (!active || !json?.profile) return;
          if (json.profile.phone) setPatientPhone(json.profile.phone);
          const opts: PatientOption[] = [
            { id: null, label: `${json.profile.fullName} (Self)` },
            ...(json.profile.dependents ?? []).map((dep) => ({
              id: dep.id,
              label: `${dep.fullName} (Family)`,
            })),
          ];
          setPatientOptions(opts);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [viewer.isAuthenticated]);

  const refreshSlots = useCallback(
    async (svcId: string | null, reason?: string) => {
      setLoadingSlots(true);
      try {
        const params = new URLSearchParams();
        if (svcId) params.set("serviceId", svcId);
        const res = await fetch(
          `/api/doctors/${encodeURIComponent(profile.doctor.slug)}/slots?${params.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          days?: DayAvailabilitySnapshot[];
        };
        if (Array.isArray(json.days)) {
          setDays(json.days);
          setSelectedSlotIso((prevSlot) => {
            if (!prevSlot) return null;
            const stillFree = json.days!.some((d) =>
              d.slots.some((s) => s.startsAt === prevSlot)
            );
            if (!stillFree && reason === "sse") {
              setLiveNotice(
                "Another patient just locked that slot. Live availability updated."
              );
              return null;
            }
            return prevSlot;
          });
        }
      } catch {
        // silent background sync retry
      } finally {
        setLoadingSlots(false);
      }
    },
    [profile.doctor.slug]
  );

  // Real-time SSE stream keeping all concurrent booking browsers synchronized cleanly.
  useEffect(() => {
    const es = new EventSource(
      `/api/doctors/${encodeURIComponent(profile.doctor.slug)}/slots/stream`
    );

    es.addEventListener("connected", () => {
      setSseStatus("live");
    });

    es.addEventListener("slots_changed", () => {
      void refreshSlots(selectedServiceId, "sse");
    });

    es.onerror = () => {
      setSseStatus("connecting");
    };

    return () => {
      es.close();
    };
  }, [profile.doctor.slug, refreshSlots, selectedServiceId]);

  // Countdown tick for active 7-minute hold lock.
  useEffect(() => {
    if (!activeHold) return;
    const expiryMs = new Date(activeHold.holdExpiresAt).getTime();
    const updateTick = () => {
      const diffSec = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
      setHoldSecondsLeft(diffSec);
      if (diffSec === 0) {
        setActiveHold(null);
        setBookingError(
          "Your 7-minute hold expired and the slot returned to live availability."
        );
        void refreshSlots(selectedServiceId);
      }
    };
    const raf = window.requestAnimationFrame(updateTick);
    const id = window.setInterval(updateTick, 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, [activeHold, refreshSlots, selectedServiceId]);

  // Native <dialog> sync for guest Google Sign-In prompt.
  useEffect(() => {
    const dlg = authDialogRef.current;
    if (!dlg) return;
    if (authDialogOpen && !dlg.open) {
      dlg.showModal();
    } else if (!authDialogOpen && dlg.open) {
      dlg.close();
    }
  }, [authDialogOpen]);

  const handleSelectService = (svcId: string | null) => {
    setSelectedServiceId(svcId);
    setSelectedSlotIso(null);
    setBookingError(null);
    void refreshSlots(svcId);
  };

  const confirmVerification = async (payload: {
    appointmentId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
  }) => {
    setVerifyingBusy(true);
    setBookingError(null);
    try {
      const res = await fetch("/api/bookings/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        ticket?: ConfirmedBookingTicketDTO;
        error?: string;
      };
      if (!res.ok || !json.ticket) {
        setBookingError(json.error ?? "Unable to confirm payment right now.");
        return;
      }
      setActiveHold(null);
      setSelectedSlotIso(null);
      setConfirmedTicket(json.ticket);
      void refreshSlots(selectedServiceId);
    } finally {
      setVerifyingBusy(false);
    }
  };

  const handleReleaseHold = async (appointmentId: string) => {
    setActiveHold(null);
    await fetch(`/api/bookings/hold/${encodeURIComponent(appointmentId)}`, {
      method: "DELETE",
    }).catch(() => {});
    void refreshSlots(selectedServiceId);
  };

  const handleReserveAndPay = async () => {
    if (!selectedSlotIso) return;
    setBookingError(null);
    setLiveNotice(null);

    if (!viewer.isAuthenticated) {
      setAuthDialogOpen(true);
      return;
    }

    setHoldingBusy(true);
    try {
      const res = await fetch("/api/bookings/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctorSlug: profile.doctor.slug,
          serviceId: selectedService.id,
          dependentProfileId,
          startsAt: selectedSlotIso,
          notes: visitNote.trim() || undefined,
          patientPhone: patientPhone.trim() || undefined,
        }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        hold?: HoldOnlineSlotResult;
        error?: string;
        code?: string;
      };

      if (res.status === 401) {
        setAuthDialogOpen(true);
        return;
      }

      if (!res.ok || !json.hold) {
        setBookingError(
          json.error ?? "Unable to lock this slot right now. Please retry."
        );
        void refreshSlots(selectedServiceId);
        return;
      }

      const hold = json.hold;
      setActiveHold(hold);

      if (hold.checkoutMode === "RAZORPAY_LIVE" && hold.razorpayKeyId) {
        const RazorpayCtor = await loadRazorpayCheckoutScript();
        if (!RazorpayCtor) {
          setBookingError(
            "Unable to load Razorpay Checkout script. Keep this hold open or release it."
          );
          return;
        }
        const accentColor =
          getComputedStyle(document.documentElement)
            .getPropertyValue("--cliniq-blue")
            .trim() || undefined;

        const instance = new RazorpayCtor({
          key: hold.razorpayKeyId,
          amount: hold.amountPaise,
          currency: hold.currency,
          name: profile.clinic.name,
          description: `${hold.doctorName} · ${hold.serviceName}`,
          order_id: hold.razorpayOrderId,
          prefill: {
            name: viewer.name ?? undefined,
            email: viewer.email ?? undefined,
            contact: patientPhone.trim() || undefined,
          },
          theme: accentColor ? { color: accentColor } : undefined,
          handler: (response: RazorpaySuccessPayload) => {
            void confirmVerification({
              appointmentId: hold.appointmentId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
          },
          modal: {
            ondismiss: () => {
              setBookingError(
                "Checkout dismissed. Your slot remains locked until the timer expires or you release it."
              );
            },
          },
        });
        instance.open();
      }
    } finally {
      setHoldingBusy(false);
    }
  };

  const handleGoogleSignInForBooking = async () => {
    setAuthPending(true);
    const returnParams = new URLSearchParams();
    if (selectedService.id) returnParams.set("service", selectedService.id);
    if (selectedDateIso) returnParams.set("date", selectedDateIso);
    if (selectedSlotIso) returnParams.set("slot", selectedSlotIso);
    const returnUrl = `/d/${encodeURIComponent(profile.doctor.slug)}${
      returnParams.toString() ? `?${returnParams.toString()}` : ""
    }`;

    await signIn("google", {
      redirectTo: `/auth/post-login?intent=patient&next=${encodeURIComponent(returnUrl)}`,
    });
  };

  const clinicAddress = [
    profile.clinic.addressLine1,
    profile.clinic.addressLine2,
    profile.clinic.city,
    profile.clinic.state,
    profile.clinic.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  const firstOpenDayWithSlots = days.find(
    (d) => d.isOpen && d.slots.length > 0
  );

  const selectedSlotObj =
    activeDay?.slots.find((s) => s.startsAt === selectedSlotIso) ?? null;

  const countdownMmSs = `${String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:${String(holdSecondsLeft % 60).padStart(2, "0")}`;

  const morningSlots =
    activeDay?.slots.filter((s) => s.period === "morning") ?? [];
  const afternoonSlots =
    activeDay?.slots.filter((s) => s.period === "afternoon") ?? [];
  const eveningSlots =
    activeDay?.slots.filter((s) => s.period === "evening") ?? [];

  const renderSlotGroup = (
    title: string,
    slots: DayAvailabilitySnapshot["slots"]
  ) => {
    if (slots.length === 0) return null;
    return (
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between text-[12px] text-muted">
          <span className="font-semibold text-ink">{title}</span>
          <span className="tabular-nums">{slots.length} open</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {slots.map((slot) => {
            const isSelected = selectedSlotIso === slot.startsAt;
            return (
              <button
                key={slot.startsAt}
                type="button"
                onClick={() => {
                  setSelectedSlotIso(isSelected ? null : slot.startsAt);
                  setBookingError(null);
                  setLiveNotice(null);
                }}
                aria-pressed={isSelected}
                className={`h-10 px-3 rounded-2xl text-[13px] font-semibold tabular-nums border transition-transform motion-reduce:transition-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
                  isSelected
                    ? "bg-brand text-white border-brand shadow-sm"
                    : "bg-recessed/65 hover:bg-ice text-ink border-rule hover:border-brand/40"
                }`}
              >
                {slot.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen cliniq-mesh-ivory text-ink flex flex-col">
      {/* Slim Floating Top Bar */}
      <header className="sticky top-0 z-30 px-4 sm:px-6 lg:px-10 py-3.5 flex items-center justify-between gap-3 backdrop-blur-xl bg-ivory/75 border-b border-rule">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="h-9 w-9 rounded-full bg-surface border border-rule inline-flex items-center justify-center hover:bg-ice active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 shrink-0"
            aria-label="Back to Cliniq home"
          >
            <Image
              src="/brand/cliniq-logo.png"
              alt="Cliniq"
              width={20}
              height={20}
              className="h-5 w-5 object-contain"
            />
          </Link>

          <Link
            href="/"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-rule text-[12px] font-medium text-muted hover:text-ink transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Directory</span>
          </Link>

          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-ok/15 text-ink text-[12px] font-medium">
            <span
              className={`h-2 w-2 rounded-full ${
                sseStatus === "live" ? "bg-ok" : "bg-hold"
              }`}
            />
            <span>
              {sseStatus === "live" ? "Live · 1-person lock" : "Syncing slots…"}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="h-9 w-9 rounded-full bg-surface border border-rule inline-flex items-center justify-center text-ink hover:bg-ice active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
          >
            {darkMode ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {viewer.isAuthenticated ? (
            <Link
              href="/profile"
              className="h-9 px-4 rounded-full bg-surface border border-rule text-[12.5px] font-medium text-ink inline-flex items-center gap-2 hover:bg-ice transition-colors"
            >
              <UserRound className="h-3.5 w-3.5 text-brand" />
              <span className="truncate max-w-36">{viewer.name}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAuthDialogOpen(true)}
              className="h-9 px-4 rounded-full bg-ink text-surface text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
            >
              <span>Sign in</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: DOCTOR EDITORIAL DOSSIER, CONTACT & GOOGLE REVIEWS */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Obsidian Hero Doctor Card */}
            <section className="cliniq-mesh-cobalt rounded-3xl p-6 sm:p-7 overflow-hidden flex flex-col gap-5">
              <div aria-hidden="true" className="cliniq-grain" />

              <div className="relative z-10 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-14 w-14 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center text-[18px] font-bold text-white shrink-0">
                    {getInitials(profile.doctor.displayName)}
                  </div>
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold text-white/90">
                      <Stethoscope className="h-3 w-3 text-brand-soft" />
                      <span>{profile.doctor.specialty}</span>
                    </span>
                    <h1 className="cliniq-heading-face text-[26px] sm:text-[30px] text-white leading-tight mt-1.5">
                      {profile.doctor.displayName}
                    </h1>
                  </div>
                </div>

                {profile.doctor.googleRating && (
                  <div className="px-3 py-1.5 rounded-2xl bg-white/15 border border-white/15 flex items-center gap-1.5 shrink-0 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-current text-hold" />
                    <span className="text-[13px] font-bold text-white">
                      {profile.doctor.googleRating.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>

              {(profile.doctor.qualifications ||
                profile.doctor.registrationNumber) && (
                <p className="relative z-10 text-[13px] text-white/75 tabular-nums">
                  {[
                    profile.doctor.qualifications,
                    profile.doctor.registrationNumber
                      ? `Reg. ${profile.doctor.registrationNumber}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              {profile.doctor.bio && (
                <p className="relative z-10 text-[13.5px] text-white/80 leading-relaxed">
                  {profile.doctor.bio}
                </p>
              )}

              <div className="relative z-10 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[12px] text-white/80 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-ok" />
                  <span>Zero double-booking slot lock</span>
                </span>
                <span className="px-3 py-1 rounded-full bg-white/10 font-semibold">
                  {formatInr(profile.clinic.bookingFeePaise)} booking lock
                </span>
              </div>
            </section>

            {/* Clinic Location, Contact Info & 7-Day Hours Overview */}
            <section className="cliniq-bento-card p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11.5px] font-semibold text-brand">
                    Practice location &amp; contact
                  </p>
                  <h2 className="cliniq-heading-face text-[20px] text-ink mt-0.5">
                    {profile.clinic.name}
                  </h2>
                </div>

                <Link
                  href={`/tv/${encodeURIComponent(profile.clinic.slug)}`}
                  target="_blank"
                  className="h-8 px-3 rounded-full bg-recessed hover:bg-ice text-[11.5px] font-medium text-ink inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Monitor className="h-3.5 w-3.5 text-brand" />
                  <span>Live TV</span>
                </Link>
              </div>

              <div className="flex flex-col gap-2.5 text-[13px] text-ink">
                {clinicAddress && (
                  <div className="flex items-start gap-2.5 text-muted">
                    <MapPin className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                    <span className="text-ink">{clinicAddress}</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {profile.clinic.phone && (
                    <a
                      href={`tel:${profile.clinic.phone}`}
                      className="h-8.5 px-3.5 rounded-full bg-recessed hover:bg-ice border border-rule text-[12.5px] font-medium text-ink inline-flex items-center gap-1.5 tabular-nums transition-colors"
                    >
                      <Phone className="h-3.5 w-3.5 text-brand" />
                      <span>{profile.clinic.phone}</span>
                    </a>
                  )}

                  {profile.clinic.websiteUrl && (
                    <a
                      href={profile.clinic.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8.5 px-3.5 rounded-full bg-recessed hover:bg-ice border border-rule text-[12.5px] font-medium text-ink inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Globe className="h-3.5 w-3.5 text-brand" />
                      <span>Website</span>
                      <ExternalLink className="h-3 w-3 text-muted" />
                    </a>
                  )}
                </div>
              </div>

              {/* 7-Day Schedule Summary */}
              <div className="pt-3 border-t border-rule flex flex-col gap-2">
                <div className="flex items-center justify-between text-[12px] text-muted">
                  <span className="font-semibold text-ink">Weekly sitting hours</span>
                  <span>{profile.clinic.timezone}</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 text-[12px] tabular-nums">
                  {DAY_FULL.map((dayName, idx) => {
                    const wins = profile.weeklySchedules.filter(
                      (w) => w.dayOfWeek === idx && w.isActive
                    );
                    const hasCustom = profile.weeklySchedules.length > 0;
                    const label = hasCustom
                      ? wins.length > 0
                        ? wins
                            .map(
                              (w) =>
                                `${minsToClock(w.startMinute)} – ${minsToClock(w.endMinute)}`
                            )
                            .join(", ")
                        : "Closed"
                      : idx === 0
                        ? "Closed"
                        : idx === 6
                          ? "9:00 AM – 2:00 PM"
                          : "9:00 AM – 6:00 PM";
                    return (
                      <div
                        key={dayName}
                        className="flex items-center justify-between py-1 px-2.5 rounded-xl bg-recessed/50"
                      >
                        <span className="font-medium text-ink">{dayName}</span>
                        <span
                          className={
                            label === "Closed" ? "text-muted" : "text-ink"
                          }
                        >
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Google Reviews Card */}
            {(profile.doctor.googleRating ||
              profile.doctor.googleReviews.length > 0) && (
              <section className="cliniq-bento-ice p-6 flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11.5px] font-semibold text-brand">
                      Patient feedback
                    </p>
                    <h2 className="cliniq-heading-face text-[19px] text-ink mt-0.5">
                      Google Reviews
                    </h2>
                  </div>
                  {profile.doctor.googleRating && (
                    <div className="text-right tabular-nums">
                      <span className="text-[22px] font-bold text-ink">
                        {profile.doctor.googleRating.toFixed(1)}★
                      </span>
                      <p className="text-[11px] text-muted">
                        {profile.doctor.googleReviewCount} verified reviews
                      </p>
                    </div>
                  )}
                </div>

                {profile.doctor.googleReviews.length > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    {profile.doctor.googleReviews.slice(0, 3).map((rev, i) => (
                      <div
                        key={`${rev.author}-${i}`}
                        className="rounded-2xl bg-surface/85 border border-rule p-3.5 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-semibold text-ink">
                            {rev.author}
                          </span>
                          <span className="text-muted tabular-nums">
                            {rev.rating}.0★ · {rev.relativeTime}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-muted leading-relaxed">
                          {rev.text}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12.5px] text-muted">
                    Verified Google rating for {profile.clinic.name}. Detailed written reviews appear as clinic Google Business sync runs.
                  </p>
                )}
              </section>
            )}
          </div>

          {/* RIGHT COLUMN: REAL-TIME 7-DAY BOOKING & RAZORPAY CHECKOUT */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <AnimatePresence mode="wait">
              {confirmedTicket ? (
                /* CONFIRMED DIGITAL BOOKING PASS */
                <motion.section
                  key="confirmed-pass"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 360, damping: 28 }}
                  className="cliniq-bento-card p-6 sm:p-8 flex flex-col gap-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="h-14 w-14 rounded-2xl bg-ok/15 flex items-center justify-center shrink-0">
                        <Check className="h-7 w-7 text-ok" strokeWidth={2.5} />
                      </div>
                      <div>
                        <span className="text-[12px] font-semibold text-ok">
                          Slot locked &amp; confirmed
                        </span>
                        <h2 className="cliniq-heading-face text-[28px] text-ink leading-tight">
                          You&apos;re booked with {confirmedTicket.doctorName}
                        </h2>
                      </div>
                    </div>

                    <div className="px-4 py-3 rounded-2xl cliniq-mesh-cobalt flex flex-col items-center gap-1">
                      <DotNumber
                        value={confirmedTicket.tokenLabel}
                        size="md"
                        tone="ivory"
                      />
                      <span className="text-[10.5px] text-white/75">
                        Queue token
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="rounded-2xl bg-recessed/70 border border-rule p-4 flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-muted">
                        Date &amp; time slot
                      </span>
                      <p className="text-[15px] font-semibold text-ink tabular-nums">
                        {new Date(confirmedTicket.startsAt).toLocaleString(
                          "en-IN",
                          {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          }
                        )}
                      </p>
                      <p className="text-[12px] text-muted">
                        {confirmedTicket.serviceName} · Patient:{" "}
                        {confirmedTicket.patientName}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-recessed/70 border border-rule p-4 flex flex-col gap-1 tabular-nums">
                      <span className="text-[11px] font-semibold text-muted">
                        Payment summary
                      </span>
                      <p className="text-[15px] font-semibold text-ok">
                        {formatInr(confirmedTicket.bookingFeePaise)} booking fee
                        paid
                      </p>
                      <p className="text-[12px] text-muted">
                        Consultation fee (
                        {formatInr(confirmedTicket.serviceFeePaise)}) payable at
                        clinic desk
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl cliniq-bento-ice p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Image
                        src="/mascot/niko/niko-wave-transparent.png"
                        alt="Niko mascot waving"
                        width={52}
                        height={52}
                        className="h-13 w-13 object-contain shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-ink">
                          Your token is live on the waiting room TV
                        </p>
                        <p className="text-[12px] text-muted truncate">
                          Track live consultation turn order before arriving at{" "}
                          {confirmedTicket.clinicName}.
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/tv/${encodeURIComponent(confirmedTicket.clinicSlug)}`}
                      target="_blank"
                      className="h-9 px-4 rounded-full bg-brand text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <span>Live Queue</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => downloadTicketCalendarFile(confirmedTicket)}
                      className="h-10 px-5 rounded-full bg-ink text-surface text-[13px] font-semibold inline-flex items-center gap-2 hover:opacity-90 active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      <span>Add to calendar</span>
                    </button>

                    <Link
                      href="/profile"
                      className="h-10 px-5 rounded-full bg-recessed hover:bg-ice text-ink text-[13px] font-medium inline-flex items-center"
                    >
                      My patient portal
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedTicket(null);
                        void refreshSlots(selectedServiceId);
                      }}
                      className="h-10 px-5 rounded-full bg-surface border border-rule text-[13px] font-medium text-muted hover:text-ink"
                    >
                      Book another slot
                    </button>
                  </div>
                </motion.section>
              ) : (
                <motion.div
                  key="booking-workbench"
                  initial={false}
                  className="flex flex-col gap-5"
                >
                  {/* 1. SERVICE & DURATION PICKER */}
                  <section className="cliniq-bento-card p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11.5px] font-semibold text-brand">
                          Step 1 · Consultation type
                        </p>
                        <h2 className="cliniq-heading-face text-[21px] text-ink mt-0.5">
                          Choose a service duration
                        </h2>
                      </div>
                      <span className="text-[12px] text-muted tabular-nums">
                        Slot duration locks calendar accurately
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {profile.services.map((svc, idx) => {
                        const selected =
                          (svc.id ?? `fallback-${idx}`) ===
                          (selectedService.id ?? "fallback-0");
                        return (
                          <button
                            key={svc.id ?? `svc-${idx}`}
                            type="button"
                            onClick={() => handleSelectService(svc.id)}
                            aria-pressed={selected}
                            className={`text-left p-4 rounded-2xl border transition-transform motion-reduce:transition-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
                              selected
                                ? "bg-ice border-brand ring-1 ring-brand/40"
                                : "bg-recessed/55 hover:bg-ice/60 border-rule"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[14.5px] font-semibold text-ink">
                                {svc.name}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-surface border border-rule text-[11.5px] font-semibold text-brand tabular-nums shrink-0">
                                {svc.durationMinutes} min
                              </span>
                            </div>
                            {svc.description && (
                              <p className="text-[12px] text-muted mt-1 line-clamp-2">
                                {svc.description}
                              </p>
                            )}
                            <p className="text-[12.5px] font-semibold text-ink mt-2.5 tabular-nums">
                              {formatInr(svc.pricePaise)} clinic fee{" "}
                              <span className="text-muted font-normal">
                                · {formatInr(profile.clinic.bookingFeePaise)}{" "}
                                lock now
                              </span>
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 2. 7-DAY SCHEDULE STRIP & LIVE TIME SLOTS */}
                  <section className="cliniq-bento-card p-6 flex flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11.5px] font-semibold text-brand">
                          Step 2 · 7-day live availability
                        </p>
                        <h2 className="cliniq-heading-face text-[21px] text-ink mt-0.5">
                          {activeDay
                            ? formatLongDate(activeDay.dateIso)
                            : "Select a day"}
                        </h2>
                      </div>

                      {loadingSlots && (
                        <span className="text-[12px] text-brand font-medium">
                          Updating slots…
                        </span>
                      )}
                    </div>

                    {/* 7-Day Horizontal Tactile Pill Strip */}
                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                      {days.map((day, idx) => {
                        const parts = formatDayTabParts(day.dateIso, idx);
                        const selected = day.dateIso === activeDay?.dateIso;
                        const count = day.slots.length;
                        return (
                          <button
                            key={day.dateIso}
                            type="button"
                            onClick={() => {
                              setSelectedDateIso(day.dateIso);
                              setSelectedSlotIso(null);
                              setBookingError(null);
                            }}
                            aria-pressed={selected}
                            className={`relative py-2.5 px-1 rounded-2xl flex flex-col items-center gap-0.5 border transition-transform motion-reduce:transition-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
                              selected
                                ? "bg-ink text-surface border-ink"
                                : day.isOpen && count > 0
                                  ? "bg-recessed/70 hover:bg-ice text-ink border-rule"
                                  : "bg-recessed/35 text-muted/65 border-rule"
                            }`}
                          >
                            <span className="text-[10.5px] font-semibold">
                              {parts.top}
                            </span>
                            <span className="text-[16px] font-bold tabular-nums leading-tight">
                              {parts.num}
                            </span>
                            <span
                              className={`text-[10px] tabular-nums ${
                                selected
                                  ? "text-surface/80"
                                  : count > 0
                                    ? "text-ok font-semibold"
                                    : "text-muted"
                              }`}
                            >
                              {!day.isOpen
                                ? "Off"
                                : count > 0
                                  ? `${count}`
                                  : "Full"}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {liveNotice && (
                      <div className="rounded-2xl bg-hold/15 border border-hold/30 px-4 py-2.5 text-[12.5px] font-medium text-ink">
                        {liveNotice}
                      </div>
                    )}

                    {/* Available Time Slots Matrix */}
                    {!activeDay || !activeDay.isOpen || activeDay.slots.length === 0 ? (
                      <div className="rounded-2xl bg-recessed/65 p-7 text-center flex flex-col items-center gap-3">
                        <Clock className="h-6 w-6 text-muted" />
                        <div>
                          <p className="text-[14.5px] font-semibold text-ink">
                            {activeDay?.isOpen
                              ? "All slots on this day are taken or past"
                              : activeDay?.reasonClosed ?? "Clinic closed"}
                          </p>
                          <p className="text-[12.5px] text-muted mt-1">
                            Pick another highlighted day above for instant open times.
                          </p>
                        </div>
                        {firstOpenDayWithSlots && (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedDateIso(firstOpenDayWithSlots.dateIso)
                            }
                            className="h-9 px-4 rounded-full bg-brand text-white text-[12.5px] font-semibold"
                          >
                            Jump to next open day (
                            {formatLongDate(firstOpenDayWithSlots.dateIso)})
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-5">
                        {renderSlotGroup("Morning", morningSlots)}
                        {renderSlotGroup("Afternoon", afternoonSlots)}
                        {renderSlotGroup("Evening", eveningSlots)}
                      </div>
                    )}
                  </section>

                  {/* 3. CHECKOUT LOCK & RAZORPAY RESERVATION TRAY */}
                  <AnimatePresence>
                    {(selectedSlotObj || activeHold) && (
                      <motion.section
                        key="checkout-tray"
                        initial={
                          reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }
                        }
                        transition={{
                          type: "spring",
                          stiffness: 380,
                          damping: 30,
                        }}
                        className="cliniq-bento-card p-6 flex flex-col gap-4 border-brand/30"
                      >
                        {activeHold ? (
                          <div className="flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-hold">
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>
                                    Slot reserved for your account. Complete fee to confirm
                                  </span>
                                </span>
                                <h3 className="cliniq-heading-face text-[20px] text-ink mt-1 tabular-nums">
                                  {new Date(activeHold.startsAt).toLocaleString(
                                    "en-IN",
                                    {
                                      weekday: "short",
                                      day: "numeric",
                                      month: "short",
                                      hour: "numeric",
                                      minute: "2-digit",
                                    }
                                  )}{" "}
                                  · {activeHold.serviceName}
                                </h3>
                              </div>

                              <div className="px-3.5 py-2 rounded-2xl cliniq-mesh-cobalt flex flex-col items-center">
                                <DotNumber
                                  value={countdownMmSs}
                                  size="sm"
                                  tone="ivory"
                                />
                                <span className="text-[10px] text-white/75 mt-1">
                                  Hold timer
                                </span>
                              </div>
                            </div>

                            {bookingError && (
                              <p className="text-[12.5px] font-medium text-alert">
                                {bookingError}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-rule">
                              {activeHold.checkoutMode === "TEST_SANDBOX" ? (
                                <button
                                  type="button"
                                  disabled={verifyingBusy}
                                  onClick={() =>
                                    void confirmVerification({
                                      appointmentId: activeHold.appointmentId,
                                      razorpayOrderId:
                                        activeHold.razorpayOrderId,
                                      razorpayPaymentId: `pay_test_${Date.now()}`,
                                    })
                                  }
                                  className="h-11 px-6 rounded-full bg-brand text-white text-[13.5px] font-semibold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50 active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                                >
                                  <span>
                                    {verifyingBusy
                                      ? "Confirming slot…"
                                      : `Complete ${formatInr(activeHold.amountPaise)} test checkout`}
                                  </span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleReserveAndPay()}
                                  className="h-11 px-6 rounded-full bg-brand text-white text-[13.5px] font-semibold"
                                >
                                  Re-open Razorpay checkout
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  void handleReleaseHold(activeHold.appointmentId)
                                }
                                className="h-10 px-4 rounded-full bg-recessed hover:bg-ice text-[12.5px] font-medium text-ink transition-colors"
                              >
                                Release hold
                              </button>
                            </div>
                          </div>
                        ) : (
                          selectedSlotObj && (
                            <div className="flex flex-col gap-4">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="text-[11.5px] font-semibold text-brand">
                                    Step 3 · Lock slot &amp; pay booking fee
                                  </p>
                                  <h3 className="cliniq-heading-face text-[21px] text-ink mt-0.5 tabular-nums">
                                    {activeDay && formatLongDate(activeDay.dateIso)}{" "}
                                    at {selectedSlotObj.label}
                                  </h3>
                                  <p className="text-[12.5px] text-muted mt-0.5 tabular-nums">
                                    {selectedService.name} (
                                    {selectedService.durationMinutes} min) ·{" "}
                                    {formatInr(profile.clinic.bookingFeePaise)}{" "}
                                    booking fee locks your turn
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setSelectedSlotIso(null)}
                                  aria-label="Clear selected time slot"
                                  className="h-8 w-8 rounded-full bg-recessed hover:bg-ice inline-flex items-center justify-center text-ink transition-colors"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>

                              {viewer.isAuthenticated && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                  {patientOptions.length > 0 && (
                                    <label className="rounded-2xl bg-recessed/70 p-3 border border-rule">
                                      <span className="text-[11px] font-medium text-muted block mb-1">
                                        Booking for
                                      </span>
                                      <select
                                        value={dependentProfileId ?? "__self__"}
                                        onChange={(e) =>
                                          setDependentProfileId(
                                            e.target.value === "__self__"
                                              ? null
                                              : e.target.value
                                          )
                                        }
                                        className="w-full bg-transparent text-[13px] font-medium text-ink focus:outline-none"
                                      >
                                        {patientOptions.map((opt) => (
                                          <option
                                            key={opt.id ?? "__self__"}
                                            value={opt.id ?? "__self__"}
                                          >
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                  )}

                                  <label className="rounded-2xl bg-recessed/70 p-3 border border-rule">
                                    <span className="text-[11px] font-medium text-muted block mb-1">
                                      Mobile number
                                    </span>
                                    <input
                                      type="tel"
                                      value={patientPhone}
                                      onChange={(e) =>
                                        setPatientPhone(e.target.value)
                                      }
                                      placeholder="+91 98765 43210"
                                      className="w-full bg-transparent text-[13px] text-ink tabular-nums focus:outline-none"
                                    />
                                  </label>

                                  <label className="rounded-2xl bg-recessed/70 p-3 border border-rule">
                                    <span className="text-[11px] font-medium text-muted block mb-1">
                                      Reason (optional)
                                    </span>
                                    <input
                                      value={visitNote}
                                      onChange={(e) =>
                                        setVisitNote(e.target.value)
                                      }
                                      placeholder="Symptoms or follow-up…"
                                      className="w-full bg-transparent text-[13px] text-ink focus:outline-none"
                                    />
                                  </label>
                                </div>
                              )}

                              {bookingError && (
                                <p className="text-[12.5px] font-medium text-alert">
                                  {bookingError}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                <button
                                  type="button"
                                  disabled={
                                    holdingBusy ||
                                    !profile.clinic.acceptingOnlineBookings
                                  }
                                  onClick={() => void handleReserveAndPay()}
                                  className="h-11 px-7 rounded-full bg-ink text-surface text-[13.5px] font-semibold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-45 active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                                >
                                  <Lock className="h-3.5 w-3.5 text-brand-soft" />
                                  <span>
                                    {viewer.isAuthenticated
                                      ? holdingBusy
                                        ? "Locking slot…"
                                        : `Hold & Pay ${formatInr(profile.clinic.bookingFeePaise)}`
                                      : `Sign in with Google to Hold & Pay ${formatInr(profile.clinic.bookingFeePaise)}`}
                                  </span>
                                </button>

                                <span className="text-[12px] text-muted tabular-nums">
                                  Consultation fee{" "}
                                  {formatInr(selectedService.pricePaise)}{" "}
                                  settled at clinic
                                </span>
                              </div>
                            </div>
                          )
                        )}
                      </motion.section>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Native <dialog> Google Sign-In Gate Preserving Selected Slot */}
      <dialog
        ref={authDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setAuthDialogOpen(false)}
        aria-labelledby="booking-auth-heading"
        className="cliniq-modal"
      >
        <div className="p-6 sm:p-7 flex flex-col gap-5 relative">
          <button
            type="button"
            onClick={() => setAuthDialogOpen(false)}
            aria-label="Close sign in prompt"
            className="absolute top-5 right-5 h-8 w-8 rounded-full bg-recessed inline-flex items-center justify-center text-ink"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="space-y-2 pr-8">
            <span className="text-[11.5px] font-semibold text-brand">
              Verified booking identity
            </span>
            <h2
              id="booking-auth-heading"
              className="cliniq-heading-face text-[22px] text-ink leading-tight"
            >
              Sign in with Google to lock your appointment
            </h2>
            <p className="text-[13.5px] text-muted leading-relaxed">
              Your Google account prevents spam holds and enables direct digital prescriptions. You will return right to this slot.
            </p>
          </div>

          <button
            type="button"
            disabled={authPending}
            onClick={() => void handleGoogleSignInForBooking()}
            className="w-full h-11 px-5 rounded-full bg-ink text-surface text-[13.5px] font-semibold inline-flex items-center justify-center gap-2.5 hover:opacity-90 disabled:opacity-55 active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
          >
            <span>
              {authPending
                ? "Connecting to Google…"
                : "Continue with Google as Patient"}
            </span>
          </button>
        </div>
      </dialog>
    </div>
  );
}
