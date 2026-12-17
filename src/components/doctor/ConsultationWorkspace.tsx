"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  History,
  Mail,
  Monitor,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import {
  BpOpticalRuler,
  ClinicalFlowWave,
  DotNumber,
  StackedChartFolders,
} from "@/components/doctor/ClinicalVisuals";
import type {
  PatientEhrBundle,
  PatientSummaryDTO,
  PrescriptionItemDTO,
  QueueItemDTO,
  ServiceDTO,
  WalletSnapshotDTO,
  WeeklyScheduleDTO,
} from "@/lib/doctor-types";
import { detectAllergyConflict } from "@/lib/voice/copilot-parser";

interface ConsultationWorkspaceProps {
  clinicName: string;
  clinicSlug: string;
  doctorName: string;
  doctorCredentials: string | null;
  doctorRegNo: string | null;
  rxHeaderText: string | null;
  rxFooterText: string | null;
  queue: QueueItemDTO[];
  completedQueue: QueueItemDTO[];
  services: ServiceDTO[];
  weeklySchedules: WeeklyScheduleDTO[];
  wallet: WalletSnapshotDTO;
  activeEhr: PatientEhrBundle | null;
  activeAppointmentId: string | null;
  loadingEhr: boolean;
  emailRxEntitled: boolean;
  tvEntitled: boolean;
  chiefComplaint: string;
  setChiefComplaint: (v: string) => void;
  subjectiveNotes: string;
  setSubjectiveNotes: (v: string) => void;
  assessment: string;
  setAssessment: (v: string) => void;
  planNotes: string;
  setPlanNotes: (v: string) => void;
  followUpDate: string;
  setFollowUpDate: (v: string) => void;
  rxDraftItems: PrescriptionItemDTO[];
  setRxDraftItems: React.Dispatch<React.SetStateAction<PrescriptionItemDTO[]>>;
  vitalsDraft: {
    bpSystolic: string;
    bpDiastolic: string;
    pulseBpm: string;
    spo2Pct: string;
    tempCelsius: string;
    weightKg: string;
    bloodSugarMgDl: string;
  };
  setVitalsDraft: React.Dispatch<
    React.SetStateAction<{
      bpSystolic: string;
      bpDiastolic: string;
      pulseBpm: string;
      spo2Pct: string;
      tempCelsius: string;
      weightKg: string;
      bloodSugarMgDl: string;
    }>
  >;
  onQueueAction: (
    action: "START" | "NEXT" | "PREVIOUS" | "COMPLETE",
    appointmentId?: string
  ) => Promise<void>;
  onOpenPatientEhr: (clinicPatientId: string) => Promise<void>;
  onCloseChartToOverview: () => void;
  onQuickCreatePatient: (payload: {
    fullName: string;
    phone: string;
    address?: string;
    sex?: string;
    bloodGroup?: string;
    allergies?: string[];
  }) => Promise<void>;
  onQueueWalkIn: (payload: {
    serviceId?: string;
    patientName: string;
    patientPhone: string;
    durationMinutes: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSaveChart: () => Promise<void>;
  onSavePrescription: (notes: string) => Promise<{
    ok: boolean;
    prescriptionId?: string;
    error?: string;
  }>;
  onEmailPrescription: (
    prescriptionId: string,
    email?: string
  ) => Promise<void>;
  onUpdatePatientMeta: (payload: {
    email?: string;
    phone?: string;
    address?: string;
    emergencyContact?: string;
    allergies?: string[];
  }) => Promise<void>;
  onNavigateSchedule: () => void;
  onNavigateWallet: () => void;
  onUpgradeRequest: () => void;
}

const DAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function minsToClock(mins: number): string {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;
}

function computeFollowUpIso(daysFromNow: number): string {
  const target = new Date();
  target.setDate(target.getDate() + daysFromNow);
  return target.toISOString().slice(0, 10);
}

export function ConsultationWorkspace({
  clinicName,
  clinicSlug,
  doctorName,
  doctorCredentials,
  doctorRegNo,
  rxHeaderText,
  rxFooterText,
  queue,
  completedQueue,
  services,
  weeklySchedules,
  wallet,
  activeEhr,
  activeAppointmentId,
  loadingEhr,
  emailRxEntitled,
  tvEntitled,
  chiefComplaint,
  setChiefComplaint,
  subjectiveNotes,
  setSubjectiveNotes,
  assessment,
  setAssessment,
  planNotes,
  setPlanNotes,
  followUpDate,
  setFollowUpDate,
  rxDraftItems,
  setRxDraftItems,
  vitalsDraft,
  setVitalsDraft,
  onQueueAction,
  onOpenPatientEhr,
  onCloseChartToOverview,
  onQuickCreatePatient,
  onQueueWalkIn,
  onSaveChart,
  onSavePrescription,
  onEmailPrescription,
  onUpdatePatientMeta,
  onNavigateSchedule,
  onNavigateWallet,
  onUpgradeRequest,
}: ConsultationWorkspaceProps) {
  const reducedMotion = useReducedMotion();
  const [queueBusy, setQueueBusy] = useState(false);
  const [savingChart, setSavingChart] = useState(false);
  const [savingRx, setSavingRx] = useState(false);
  const [rxNotes, setRxNotes] = useState("");
  const [rxStatus, setRxStatus] = useState<string | null>(null);
  const [chartTab, setChartTab] = useState<"notes" | "history" | "info">(
    "notes"
  );
  const [recentPatients, setRecentPatients] = useState<PatientSummaryDTO[]>([]);
  const [todayDow] = useState(() => new Date().getDay());

  const [standbyMode, setStandbyMode] = useState<
    "overview" | "new_patient" | "walkin"
  >("overview");

  const [intakeName, setIntakeName] = useState("");
  const [intakePhone, setIntakePhone] = useState("");
  const [intakeAddress, setIntakeAddress] = useState("");
  const [intakeBlood, setIntakeBlood] = useState("");
  const [intakeSex, setIntakeSex] = useState("");
  const [intakeAllergies, setIntakeAllergies] = useState("");

  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [walkInServiceId, setWalkInServiceId] = useState(
    services[0]?.id ?? ""
  );
  const [walkInError, setWalkInError] = useState<string | null>(null);

  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editEmergency, setEditEmergency] = useState("");
  const [editAllergies, setEditAllergies] = useState("");

  useEffect(() => {
    if (activeEhr) return;
    const ctrl = new AbortController();
    fetch("/api/doctor/patients?limit=6", { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { items?: PatientSummaryDTO[] } | null) => {
        if (json?.items) setRecentPatients(json.items);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [activeEhr]);

  const openInfoTab = () => {
    if (activeEhr) {
      setEditEmail(activeEhr.patient.email ?? "");
      setEditPhone(activeEhr.patient.phone ?? "");
      setEditAddress(activeEhr.patient.address ?? "");
      setEditEmergency(activeEhr.patient.emergencyContact ?? "");
      setEditAllergies(activeEhr.patient.allergies.join(", "));
    }
    setChartTab("info");
  };

  const activeAppt = queue.find((q) => q.id === activeAppointmentId) ?? null;
  const waitingItems = queue.filter((q) => q.status !== "IN_CONSULTATION");
  const nextWaiting = waitingItems[0] ?? null;
  const focusQueueItem = activeAppt ?? queue[0] ?? null;

  const todaySched = weeklySchedules.find(
    (w) => w.dayOfWeek === todayDow && w.isActive
  );
  const activeServices = services.filter((s) => s.isActive);

  const runQueue = async (
    action: "START" | "NEXT" | "PREVIOUS" | "COMPLETE",
    appointmentId?: string
  ) => {
    setQueueBusy(true);
    try {
      await onQueueAction(action, appointmentId);
    } finally {
      setQueueBusy(false);
    }
  };

  const handleSignRx = async () => {
    if (rxDraftItems.length === 0 || savingRx) return;
    setSavingRx(true);
    setRxStatus(null);
    try {
      const res = await onSavePrescription(rxNotes);
      if (res.ok) {
        setRxStatus("Prescription signed cleanly.");
      } else {
        setRxStatus(res.error ?? "Unable to sign prescription.");
      }
    } finally {
      setSavingRx(false);
    }
  };

  const repeatLastRx = () => {
    const prevRx = activeEhr?.encounters.find(
      (e) => e.prescriptions.length > 0
    )?.prescriptions[0];
    if (!prevRx) return;
    setRxDraftItems(
      prevRx.items.map((item) => ({
        medicineName: item.medicineName,
        dosage: item.dosage,
        previousDosage: item.previousDosage,
        frequency: item.frequency,
        timing: item.timing,
        durationDays: item.durationDays,
        instructions: item.instructions,
      }))
    );
  };

  const submitNewIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intakeName.trim()) return;
    await onQuickCreatePatient({
      fullName: intakeName.trim(),
      phone: intakePhone.trim(),
      address: intakeAddress.trim() || undefined,
      bloodGroup: intakeBlood || undefined,
      sex: intakeSex || undefined,
      allergies: intakeAllergies
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setStandbyMode("overview");
    setIntakeName("");
    setIntakePhone("");
    setIntakeAddress("");
    setIntakeBlood("");
    setIntakeSex("");
    setIntakeAllergies("");
  };

  const submitWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalkInError(null);
    const chosenSvc = services.find((s) => s.id === walkInServiceId);
    const res = await onQueueWalkIn({
      serviceId: walkInServiceId || undefined,
      patientName: walkInName.trim(),
      patientPhone: walkInPhone.trim(),
      durationMinutes: chosenSvc?.durationMinutes ?? 15,
    });
    if (!res.ok) {
      setWalkInError(res.error ?? "Unable to book walk-in.");
      return;
    }
    setWalkInName("");
    setWalkInPhone("");
    setStandbyMode("overview");
  };

  const latestPrescriptions = activeEhr?.encounters[0]?.prescriptions ?? [];
  const totalRxCount =
    activeEhr?.encounters.reduce(
      (acc, enc) => acc + enc.prescriptions.length,
      0
    ) ?? 0;
  const priorVital = activeEhr?.vitalsHistory[1] ?? activeEhr?.vitalsHistory[0];
  const parsedSystolic = vitalsDraft.bpSystolic
    ? Number(vitalsDraft.bpSystolic)
    : null;

  /* ------------------------------------------------------------------------ */
  /* MODE A: BENTO CLINIC STUDIO (Standby & Queue Overview)                   */
  /* ------------------------------------------------------------------------ */
  if (!activeEhr && !loadingEhr) {
    return (
      <div className="p-4 sm:p-6 lg:px-8 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
        {/* Airy Editorial Welcome Row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold text-brand flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-ok" />
              <span>Consult room · Ready</span>
            </p>
            <h1 className="cliniq-heading-face text-[30px] sm:text-[36px] text-ink mt-1 leading-tight">
              Morning consult, {doctorName.split(" ")[0]}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setStandbyMode((m) => (m === "walkin" ? "overview" : "walkin"))
              }
              className={`h-9 px-4 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                standbyMode === "walkin"
                  ? "bg-ink text-surface"
                  : "bg-surface border border-rule text-ink hover:bg-ice"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Walk-in token</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setStandbyMode((m) =>
                  m === "new_patient" ? "overview" : "new_patient"
                )
              }
              className={`h-9 px-4 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                standbyMode === "new_patient"
                  ? "bg-ink text-surface"
                  : "bg-surface border border-rule text-ink hover:bg-ice"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>New patient chart</span>
            </button>

            <a
              href={`/tv/${clinicSlug}`}
              target="_blank"
              rel="noreferrer"
              className="h-9 px-4 rounded-full bg-surface border border-rule text-[12.5px] font-medium text-ink inline-flex items-center gap-1.5 hover:bg-ice transition-colors"
            >
              <Monitor className="h-3.5 w-3.5 text-brand" />
              <span>TV display</span>
              <ExternalLink className="h-3 w-3 text-muted" />
            </a>
          </div>
        </div>

        {/* Inline Animated Composer Drawer for Walk-in / New Patient */}
        <AnimatePresence mode="wait">
          {standbyMode === "new_patient" && (
            <motion.form
              key="new-patient-card"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              onSubmit={submitNewIntake}
              className="cliniq-bento-card p-6 sm:p-7 flex flex-col gap-5"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="cliniq-heading-face text-[20px] text-ink">
                    Register encrypted patient chart
                  </h2>
                  <p className="text-[12.5px] text-muted mt-0.5">
                    Creates a zero-knowledge encrypted chart and opens intake notes immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStandbyMode("overview")}
                  aria-label="Close new patient form"
                  className="h-8 w-8 rounded-full bg-recessed hover:bg-ice inline-flex items-center justify-center text-ink transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <input
                  required
                  value={intakeName}
                  onChange={(e) => setIntakeName(e.target.value)}
                  placeholder="Patient full name *"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
                <input
                  required
                  value={intakePhone}
                  onChange={(e) => setIntakePhone(e.target.value)}
                  placeholder="Phone number *"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
                <input
                  value={intakeAddress}
                  onChange={(e) => setIntakeAddress(e.target.value)}
                  placeholder="Residential address"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
                <input
                  value={intakeBlood}
                  onChange={(e) => setIntakeBlood(e.target.value)}
                  placeholder="Blood group (e.g. O+)"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
                <input
                  value={intakeSex}
                  onChange={(e) => setIntakeSex(e.target.value)}
                  placeholder="Sex (e.g. Female / Male)"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
                <input
                  value={intakeAllergies}
                  onChange={(e) => setIntakeAllergies(e.target.value)}
                  placeholder="Allergies (comma separated)"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  className="h-10 px-6 rounded-full bg-brand text-white text-[13px] font-medium hover:opacity-90 transition-opacity"
                >
                  Create & open chart
                </button>
                <button
                  type="button"
                  onClick={() => setStandbyMode("overview")}
                  className="h-10 px-5 rounded-full bg-recessed text-ink text-[13px] font-medium hover:bg-ice transition-colors"
                >
                  Cancel
                </button>
              </div>
            </motion.form>
          )}

          {standbyMode === "walkin" && (
            <motion.form
              key="walkin-card"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              onSubmit={submitWalkIn}
              className="cliniq-bento-card p-6 sm:p-7 flex flex-col gap-5"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="cliniq-heading-face text-[20px] text-ink">
                    Instant walk-in queue token
                  </h2>
                  <p className="text-[12.5px] text-muted mt-0.5 tabular-nums">
                    Locks the next open slot atomically · Prepaid clinic wallet{" "}
                    <span className="font-semibold text-ink">
                      {formatInr(wallet.balancePaise)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStandbyMode("overview")}
                  aria-label="Close walk-in form"
                  className="h-8 w-8 rounded-full bg-recessed hover:bg-ice inline-flex items-center justify-center text-ink transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <input
                  required
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="Patient full name *"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
                <input
                  required
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  placeholder="Phone number *"
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-brand"
                />
                <select
                  value={walkInServiceId}
                  onChange={(e) => setWalkInServiceId(e.target.value)}
                  className="h-11 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink focus:outline-none focus:border-brand"
                >
                  {activeServices.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name} ({svc.durationMinutes} min)
                    </option>
                  ))}
                </select>
              </div>

              {walkInError && (
                <p className="text-[12.5px] text-alert font-medium">
                  {walkInError}
                </p>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  className="h-10 px-6 rounded-full bg-brand text-white text-[13px] font-medium hover:opacity-90 transition-opacity"
                >
                  Hold slot & broadcast to TV
                </button>
                <button
                  type="button"
                  onClick={() => setStandbyMode("overview")}
                  className="h-10 px-5 rounded-full bg-recessed text-ink text-[13px] font-medium hover:bg-ice transition-colors"
                >
                  Cancel
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* 12-COLUMN BENTO STUDIO COMPOSITION */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* HERO CONSULT STAGE CARD (Obsidian Painted Mesh + Grain + DotMatrix) */}
          <section className="lg:col-span-7 cliniq-mesh-cobalt rounded-3xl p-6 sm:p-8 overflow-hidden flex flex-col justify-between gap-7">
            <div aria-hidden="true" className="cliniq-grain" />

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2">
                <span className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-white/10 text-[11.5px] font-medium text-white/85">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      queue.length > 0 ? "bg-ok" : "bg-white/40"
                    }`}
                  />
                  <span>
                    {queue.length > 0
                      ? "Next in waiting room"
                      : "Waiting room clear"}
                  </span>
                </span>
                <p className="text-[12px] text-white/60">
                  {completedQueue.length} completed today
                </p>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <DotNumber
                  value={String(queue.length).padStart(2, "0")}
                  size="lg"
                  tone="ivory"
                />
                <span className="text-[11px] font-medium text-white/55">
                  Patients queued
                </span>
              </div>
            </div>

            <div className="relative z-10 flex flex-col gap-2">
              {focusQueueItem ? (
                <>
                  <div className="flex items-center gap-2.5 text-[12.5px] text-white/75 tabular-nums">
                    <span className="px-2.5 py-0.5 rounded-full bg-brand text-white font-semibold">
                      {focusQueueItem.tokenLabel ?? "Up next"}
                    </span>
                    <span>{focusQueueItem.serviceName}</span>
                    <span>·</span>
                    <span>{focusQueueItem.durationMinutes ?? 15} min</span>
                    {focusQueueItem.bookingSource === "WALK_IN" && (
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/80">
                        Walk-in
                      </span>
                    )}
                  </div>
                  <h2 className="cliniq-heading-face text-[28px] sm:text-[34px] text-white leading-tight mt-1">
                    {focusQueueItem.patientName}
                  </h2>
                </>
              ) : (
                <>
                  <h2 className="cliniq-heading-face text-[28px] sm:text-[32px] text-white leading-tight">
                    Ready when your first patient arrives
                  </h2>
                  <p className="text-[13.5px] text-white/65 max-w-md leading-relaxed">
                    Patients booking online or front-desk walk-ins stream straight
                    here and sync with the waiting room screen.
                  </p>
                </>
              )}
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={queueBusy || !focusQueueItem}
                onClick={() =>
                  void runQueue("START", focusQueueItem?.id)
                }
                className="h-11 px-6 rounded-full bg-brand text-white text-[13.5px] font-semibold inline-flex items-center gap-2 hover:opacity-90 active:scale-95 disabled:opacity-40 transition-transform motion-reduce:transition-none"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {focusQueueItem
                    ? `Start · ${focusQueueItem.patientName.split(" ")[0]}`
                    : "Waiting for patient"}
                </span>
              </button>

              {completedQueue.length > 0 && (
                <button
                  type="button"
                  disabled={queueBusy}
                  onClick={() => void runQueue("PREVIOUS")}
                  className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/15 text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Reopen previous</span>
                </button>
              )}
            </div>
          </section>

          {/* SITTING HOURS & SERVICE DURATIONS (Signature Ice-Blue Bento Card) */}
          <section className="lg:col-span-5 cliniq-bento-ice rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold text-brand flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Today&apos;s sitting schedule</span>
                </p>
                <h2 className="cliniq-heading-face text-[26px] text-ink mt-1.5 tabular-nums">
                  {todaySched
                    ? `${minsToClock(todaySched.startMinute)} — ${minsToClock(todaySched.endMinute)}`
                    : "No sitting set today"}
                </h2>
              </div>

              <button
                type="button"
                onClick={onNavigateSchedule}
                className="h-8 px-3.5 rounded-full bg-surface text-ink text-[12px] font-medium border border-rule hover:bg-recessed transition-colors shrink-0"
              >
                Edit slots
              </button>
            </div>

            {/* Tactile 7-Day Schedule Circles */}
            <div className="flex items-center justify-between gap-1.5 bg-surface/70 rounded-2xl p-2 border border-rule">
              {DAY_SHORT.map((letter, idx) => {
                const openDay = weeklySchedules.some(
                  (w) => w.dayOfWeek === idx && w.isActive
                );
                const isToday = idx === todayDow;
                return (
                  <div
                    key={idx}
                    className={`h-9 flex-1 rounded-xl flex items-center justify-center text-[12px] font-semibold transition-colors ${
                      isToday
                        ? "bg-ink text-surface"
                        : openDay
                          ? "bg-brand/10 text-brand"
                          : "text-muted/60"
                    }`}
                  >
                    {letter}
                  </div>
                );
              })}
            </div>

            {/* Services & Consultation Durations */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px] text-muted">
                <span className="font-medium">Offered durations</span>
                <span className="tabular-nums">
                  {activeServices.length} active
                </span>
              </div>
              {activeServices.length === 0 ? (
                <p className="text-[12.5px] text-muted">
                  Add consultation services in Schedule &amp; slots.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activeServices.slice(0, 4).map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={onNavigateSchedule}
                      className="px-3 py-1.5 rounded-full bg-surface border border-rule text-[12px] text-ink inline-flex items-center gap-1.5 hover:border-brand/40 transition-colors tabular-nums"
                    >
                      <span className="font-medium">{svc.name}</span>
                      <span className="text-brand font-semibold">
                        {svc.durationMinutes}m
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* LIVE WAITING STREAM DECK (Interactive Flow Cards) */}
          <section className="lg:col-span-7 cliniq-bento-card p-6 sm:p-7 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="cliniq-heading-face text-[20px] text-ink">
                  Live waiting room queue
                </h2>
                <p className="text-[12.5px] text-muted mt-0.5">
                  Click any patient card to launch their encrypted chart immediately.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-recessed text-[12px] font-semibold text-ink tabular-nums">
                {queue.length} active
              </span>
            </div>

            {queue.length === 0 ? (
              <div className="rounded-2xl bg-recessed/70 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[14px] font-medium text-ink">
                    No active patients waiting right now
                  </p>
                  <p className="text-[12.5px] text-muted mt-0.5">
                    Add a walk-in token or open a chronic patient chart from the directory.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStandbyMode("walkin")}
                  className="h-9 px-4 rounded-full bg-ink text-surface text-[12.5px] font-medium shrink-0 hover:opacity-90 transition-opacity"
                >
                  + Add walk-in
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="group rounded-2xl bg-recessed/65 hover:bg-ice/75 border border-rule p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`h-10 w-10 rounded-2xl flex items-center justify-center text-[13px] font-semibold tabular-nums shrink-0 ${
                          idx === 0
                            ? "bg-brand text-white"
                            : "bg-surface text-ink border border-rule"
                        }`}
                      >
                        {item.tokenLabel ?? `#${idx + 1}`}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-[14.5px] font-semibold text-ink truncate">
                            {item.patientName}
                          </p>
                          {item.bookingSource === "WALK_IN" && (
                            <span className="px-2 py-0.5 rounded-full bg-surface text-[10.5px] font-medium text-muted border border-rule">
                              Walk-in
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-muted tabular-nums truncate mt-0.5">
                          {item.serviceName} · {item.durationMinutes} min ·{" "}
                          {new Date(item.startsAt).toLocaleTimeString("en-IN", {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={queueBusy}
                      onClick={() => void runQueue("START", item.id)}
                      className="h-9 px-4 rounded-full bg-surface group-hover:bg-brand group-hover:text-white text-ink border border-rule group-hover:border-brand text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Consult</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {completedQueue.length > 0 && (
              <div className="pt-2 border-t border-rule flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                <span className="font-medium">
                  Seen earlier ({completedQueue.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {completedQueue.slice(0, 4).map((doneItem) => (
                    <button
                      key={doneItem.id}
                      type="button"
                      onClick={() =>
                        void onOpenPatientEhr(doneItem.clinicPatientId)
                      }
                      className="px-2.5 py-1 rounded-full bg-recessed hover:bg-ice text-ink text-[11.5px] font-medium transition-colors"
                    >
                      {doneItem.patientName}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* RIGHT TELEMETRY TWIN STACK: Emerald Wallet + Recent Chart Folders */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Walk-In Prepaid Wallet Card */}
            <section className="cliniq-mesh-emerald rounded-3xl p-6 overflow-hidden flex flex-col justify-between gap-4">
              <div aria-hidden="true" className="cliniq-grain" />

              <div className="relative z-10 flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-white/75">
                    <Wallet className="h-3.5 w-3.5 text-ok" />
                    <span>Prepaid walk-in wallet</span>
                  </span>
                  <div className="mt-3">
                    <DotNumber
                      value={formatInr(wallet.balancePaise)}
                      size="md"
                      tone="ivory"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onNavigateWallet}
                  className="h-8 px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[12px] font-medium transition-colors shrink-0"
                >
                  Top up
                </button>
              </div>

              <div className="relative z-10">
                <ClinicalFlowWave tone="ivory" />
                <p className="text-[12px] text-white/70 tabular-nums mt-1">
                  Instant walk-in slot credits · Zero fee per reception desk tap
                </p>
              </div>
            </section>

            {/* Stacked Patient Archive & Quick Jump Chips */}
            <section className="cliniq-bento-card p-6 flex-1 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="cliniq-heading-face text-[18px] text-ink">
                    Quick chart launch
                  </h2>
                  <p className="text-[12px] text-muted mt-0.5">
                    AES-256 encrypted longitudinal records
                  </p>
                </div>
                {!tvEntitled && (
                  <button
                    type="button"
                    onClick={onUpgradeRequest}
                    className="h-7 px-3 rounded-full bg-ink text-surface text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Sparkles className="h-3 w-3 text-brand-soft" />
                    <span>Pro TV</span>
                  </button>
                )}
              </div>

              {recentPatients.length === 0 ? (
                <p className="text-[12.5px] text-muted">
                  Recent charts populate automatically once your clinic logs its first visit.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {recentPatients.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => void onOpenPatientEhr(pt.id)}
                      className="px-3 py-2 rounded-2xl bg-recessed hover:bg-ice border border-rule text-left inline-flex items-center gap-2 transition-colors"
                    >
                      <span className="h-6 w-6 rounded-full bg-surface text-[10.5px] font-semibold text-ink inline-flex items-center justify-center border border-rule">
                        {getInitials(pt.fullName)}
                      </span>
                      <span className="text-[12.5px] font-medium text-ink">
                        {pt.fullName}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* LOADING HYDRATION STATE                                                  */
  /* ------------------------------------------------------------------------ */
  if (loadingEhr || !activeEhr) {
    return (
      <div className="p-6 sm:p-10 max-w-5xl mx-auto w-full flex flex-col gap-5">
        <div className="cliniq-bento-card p-8 flex flex-col gap-4">
          <div className="h-4 w-40 rounded-full bg-recessed motion-safe:animate-pulse" />
          <div className="h-10 w-72 rounded-2xl bg-recessed motion-safe:animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="h-36 rounded-3xl bg-surface border border-rule motion-safe:animate-pulse" />
          <div className="h-36 rounded-3xl bg-surface border border-rule motion-safe:animate-pulse" />
          <div className="h-36 rounded-3xl bg-surface border border-rule motion-safe:animate-pulse" />
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* MODE B: ACTIVE CONSULTATION COCKPIT                                      */
  /* ------------------------------------------------------------------------ */
  return (
    <div className="p-4 sm:p-6 lg:px-8 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
      {/* FLOATING PATIENT COMMAND BAR & QUEUE STEPPER */}
      <section className="cliniq-bento-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onCloseChartToOverview}
            className="h-10 px-3.5 rounded-full bg-recessed hover:bg-ice text-ink text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Studio</span>
          </button>

          <div className="h-12 w-12 rounded-2xl bg-ink text-surface font-semibold text-[15px] flex items-center justify-center shrink-0">
            {getInitials(activeEhr.patient.fullName)}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="cliniq-heading-face text-[24px] sm:text-[28px] text-ink truncate leading-none">
                {activeEhr.patient.fullName}
              </h1>
              {activeAppt?.tokenLabel && (
                <span className="px-2.5 py-0.5 rounded-full bg-brand text-white text-[11.5px] font-semibold tabular-nums">
                  {activeAppt.tokenLabel}
                </span>
              )}
              {activeEhr.patient.bloodGroup && (
                <span className="px-2.5 py-0.5 rounded-full bg-ice text-brand text-[11.5px] font-semibold">
                  {activeEhr.patient.bloodGroup}
                </span>
              )}
              {activeEhr.patient.allergies.map((allergy) => (
                <span
                  key={allergy}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-alert/15 text-alert text-[11.5px] font-semibold"
                >
                  <AlertTriangle className="h-3 w-3" />
                  <span>Allergy: {allergy}</span>
                </span>
              ))}
            </div>

            <p className="text-[12.5px] text-muted tabular-nums mt-1.5 truncate">
              {[
                activeEhr.patient.patientCode,
                activeEhr.patient.sex,
                activeEhr.patient.phone,
                activeEhr.patient.address,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>

        {/* Tactile Consultation Stepper Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={queueBusy || completedQueue.length === 0}
            onClick={() => void runQueue("PREVIOUS")}
            className="h-10 px-4 rounded-full bg-recessed hover:bg-ice text-ink text-[12.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>

          {activeAppt && (
            <button
              type="button"
              disabled={queueBusy}
              onClick={() => void runQueue("COMPLETE")}
              className="h-10 px-4 rounded-full bg-ok/15 hover:bg-ok/25 text-ink text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Check className="h-3.5 w-3.5 text-ok" />
              <span>Done</span>
            </button>
          )}

          {activeAppt ? (
            <button
              type="button"
              disabled={queueBusy}
              onClick={() => void runQueue("NEXT")}
              className="h-10 px-5 rounded-full bg-brand text-white text-[13px] font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <span>
                {nextWaiting
                  ? `Next · ${nextWaiting.patientName.split(" ")[0]}`
                  : "Finish & next"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            queue[0] && (
              <button
                type="button"
                disabled={queueBusy}
                onClick={() => void runQueue("START", queue[0].id)}
                className="h-10 px-5 rounded-full bg-brand text-white text-[13px] font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Start · {queue[0].patientName.split(" ")[0]}</span>
              </button>
            )
          )}
        </div>
      </section>

      {/* SIGNAL MATRIX VITALS TELEMETRY STRIP (4 Spatial Bento Tiles) */}
      <section
        aria-label="Live clinical vitals and history"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-4 print:hidden"
      >
        {/* 1. Blood Pressure + Optical Scale */}
        <div className="xl:col-span-3 cliniq-bento-card p-5 flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11.5px] font-semibold text-muted">
                Blood pressure
              </span>
              <div className="mt-2">
                <DotNumber
                  value={`${vitalsDraft.bpSystolic || "120"}/${vitalsDraft.bpDiastolic || "80"}`}
                  size="sm"
                  tone="ink"
                />
              </div>
            </div>
            <div className="flex items-center gap-1 bg-recessed rounded-full px-2.5 py-1 text-[12px] font-semibold text-ink tabular-nums">
              <input
                aria-label="Systolic blood pressure"
                value={vitalsDraft.bpSystolic}
                onChange={(e) =>
                  setVitalsDraft((d) => ({ ...d, bpSystolic: e.target.value }))
                }
                placeholder="120"
                className="w-8 bg-transparent text-center focus:outline-none"
              />
              <span className="text-muted">/</span>
              <input
                aria-label="Diastolic blood pressure"
                value={vitalsDraft.bpDiastolic}
                onChange={(e) =>
                  setVitalsDraft((d) => ({
                    ...d,
                    bpDiastolic: e.target.value,
                  }))
                }
                placeholder="80"
                className="w-8 bg-transparent text-center focus:outline-none"
              />
            </div>
          </div>

          <BpOpticalRuler systolic={parsedSystolic} />
        </div>

        {/* 2. Cardio & Oxygen Saturation (Deep Emerald Signal Card) */}
        <div className="xl:col-span-3 cliniq-mesh-emerald rounded-3xl p-5 overflow-hidden flex flex-col justify-between gap-2">
          <div aria-hidden="true" className="cliniq-grain" />

          <div className="relative z-10 flex items-start justify-between gap-2">
            <div>
              <span className="text-[11.5px] font-medium text-white/70">
                Pulse · SpO₂
              </span>
              <div className="mt-2 flex items-baseline gap-2.5">
                <DotNumber
                  value={vitalsDraft.pulseBpm || "74"}
                  size="sm"
                  tone="ivory"
                />
                <span className="text-[12px] font-medium text-ok tabular-nums">
                  {vitalsDraft.spo2Pct ? `${vitalsDraft.spo2Pct}%` : "98%"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-white/10 rounded-full px-2.5 py-1 text-[12px] font-medium text-white tabular-nums">
              <input
                aria-label="Pulse beats per minute"
                value={vitalsDraft.pulseBpm}
                onChange={(e) =>
                  setVitalsDraft((d) => ({ ...d, pulseBpm: e.target.value }))
                }
                placeholder="74"
                className="w-8 bg-transparent text-center focus:outline-none"
              />
              <span className="text-white/50">/</span>
              <input
                aria-label="Oxygen saturation percentage"
                value={vitalsDraft.spo2Pct}
                onChange={(e) =>
                  setVitalsDraft((d) => ({ ...d, spo2Pct: e.target.value }))
                }
                placeholder="98"
                className="w-7 bg-transparent text-center focus:outline-none"
              />
            </div>
          </div>

          <div className="relative z-10">
            <ClinicalFlowWave tone="ivory" />
          </div>
        </div>

        {/* 3. Metabolic Measures (Temp / Weight / Blood Sugar) */}
        <div className="xl:col-span-3 cliniq-bento-card p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-muted">
              Metabolic &amp; triage
            </span>
            {priorVital && (
              <span className="text-[11px] text-muted tabular-nums">
                Prior:{" "}
                {priorVital.weightKg ? `${priorVital.weightKg}kg` : "Recorded"}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="rounded-2xl bg-recessed/80 p-2.5 flex flex-col gap-1">
              <span className="text-[10.5px] font-medium text-muted">
                Temp °C
              </span>
              <input
                value={vitalsDraft.tempCelsius}
                onChange={(e) =>
                  setVitalsDraft((d) => ({
                    ...d,
                    tempCelsius: e.target.value,
                  }))
                }
                placeholder="36.8"
                className="w-full bg-transparent text-[15px] font-semibold text-ink tabular-nums focus:outline-none"
              />
            </label>

            <label className="rounded-2xl bg-recessed/80 p-2.5 flex flex-col gap-1">
              <span className="text-[10.5px] font-medium text-muted">
                Weight
              </span>
              <input
                value={vitalsDraft.weightKg}
                onChange={(e) =>
                  setVitalsDraft((d) => ({ ...d, weightKg: e.target.value }))
                }
                placeholder="68 kg"
                className="w-full bg-transparent text-[15px] font-semibold text-ink tabular-nums focus:outline-none"
              />
            </label>

            <label className="rounded-2xl bg-recessed/80 p-2.5 flex flex-col gap-1">
              <span className="text-[10.5px] font-medium text-muted">
                Sugar
              </span>
              <input
                value={vitalsDraft.bloodSugarMgDl}
                onChange={(e) =>
                  setVitalsDraft((d) => ({
                    ...d,
                    bloodSugarMgDl: e.target.value,
                  }))
                }
                placeholder="108"
                className="w-full bg-transparent text-[15px] font-semibold text-ink tabular-nums focus:outline-none"
              />
            </label>
          </div>
        </div>

        {/* 4. Longitudinal File Stack + 1-Tap Repeat Last Rx */}
        <div className="xl:col-span-3 cliniq-mesh-cobalt rounded-3xl p-5 overflow-hidden flex flex-col justify-between gap-2.5">
          <div aria-hidden="true" className="cliniq-grain" />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-white/75">
              Longitudinal file
            </span>
            {activeEhr.encounters.some((e) => e.prescriptions.length > 0) && (
              <button
                type="button"
                onClick={repeatLastRx}
                className="h-7 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Repeat Rx</span>
              </button>
            )}
          </div>

          <div className="relative z-10">
            <StackedChartFolders
              encounterCount={activeEhr.encounters.length}
              rxCount={totalRxCount}
            />
          </div>
        </div>
      </section>

      {/* EDITORIAL SPLIT COCKPIT: SOAP RECORD + DIGITAL Rx STATIONERY */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: SOAP & VISIT TIMELINE */}
        <section className="xl:col-span-7 cliniq-bento-card p-6 sm:p-7 flex flex-col gap-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-recessed border border-rule">
              {(
                [
                  { key: "notes", label: "SOAP note" },
                  {
                    key: "history",
                    label: `Visits (${activeEhr.encounters.length})`,
                  },
                  { key: "info", label: "Demographics" },
                ] as const
              ).map((tab) => {
                const selected = chartTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() =>
                      tab.key === "info"
                        ? openInfoTab()
                        : setChartTab(tab.key)
                    }
                    className={`relative h-8 px-4 rounded-full text-[12.5px] font-medium transition-colors ${
                      selected ? "text-surface" : "text-muted hover:text-ink"
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="chartTabPill"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-full bg-ink"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {chartTab === "notes" && (
              <button
                type="button"
                disabled={savingChart}
                onClick={async () => {
                  setSavingChart(true);
                  await onSaveChart();
                  setSavingChart(false);
                }}
                className="h-9 px-5 rounded-full bg-ink text-surface text-[12.5px] font-medium hover:opacity-90 disabled:opacity-45 transition-opacity"
              >
                {savingChart ? "Saving chart…" : "Save clinical note"}
              </button>
            )}
          </div>

          {chartTab === "notes" && (
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl bg-recessed/70 p-4 border border-rule">
                <label className="text-[11.5px] font-semibold text-muted block mb-1.5">
                  Chief complaint
                </label>
                <input
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  placeholder="Primary presenting symptoms or patient goal…"
                  className="w-full bg-transparent text-[15px] font-medium text-ink placeholder:text-muted/65 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-recessed/70 p-4 border border-rule">
                  <label className="text-[11.5px] font-semibold text-muted block mb-1.5">
                    Clinical examination
                  </label>
                  <textarea
                    rows={4}
                    value={subjectiveNotes}
                    onChange={(e) => setSubjectiveNotes(e.target.value)}
                    placeholder="Auscultation, history of present illness, exam findings…"
                    className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/65 focus:outline-none resize-none leading-relaxed"
                  />
                </div>

                <div className="rounded-2xl bg-recessed/70 p-4 border border-rule">
                  <label className="text-[11.5px] font-semibold text-muted block mb-1.5">
                    Assessment &amp; diagnosis
                  </label>
                  <textarea
                    rows={4}
                    value={assessment}
                    onChange={(e) => setAssessment(e.target.value)}
                    placeholder="Primary diagnosis, differentials, clinical impression…"
                    className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/65 focus:outline-none resize-none leading-relaxed"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-recessed/70 p-4 border border-rule">
                <label className="text-[11.5px] font-semibold text-muted block mb-1.5">
                  Care plan &amp; investigations
                </label>
                <textarea
                  rows={3}
                  value={planNotes}
                  onChange={(e) => setPlanNotes(e.target.value)}
                  placeholder="Follow-up investigations, lifestyle advice, referral notes…"
                  className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/65 focus:outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Calendar className="h-4 w-4 text-brand" />
                  <span className="text-[12.5px] font-medium text-muted">
                    Follow-up:
                  </span>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="h-8 px-3 rounded-full bg-recessed border border-rule text-[12.5px] text-ink tabular-nums focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {[3, 7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setFollowUpDate(computeFollowUpIso(d))}
                      className="h-7 px-3 rounded-full bg-recessed hover:bg-ice text-[11.5px] font-medium text-ink transition-colors tabular-nums"
                    >
                      +{d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {chartTab === "history" && (
            <div className="flex flex-col gap-3">
              {activeEhr.encounters.length === 0 ? (
                <div className="rounded-2xl bg-recessed/70 p-6 flex items-center gap-3 text-[13px] text-muted">
                  <History className="h-4 w-4 shrink-0" />
                  <span>First visit recorded for this patient.</span>
                </div>
              ) : (
                activeEhr.encounters.map((enc) => (
                  <div
                    key={enc.id}
                    className="rounded-2xl bg-recessed/65 border border-rule p-4 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-ink">
                        {enc.chiefComplaint ?? "Routine visit"}
                      </span>
                      <span className="text-muted tabular-nums">
                        {new Date(enc.completedAt ?? enc.createdAt).toLocaleDateString(
                          "en-IN",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </span>
                    </div>
                    {enc.assessment && (
                      <p className="text-[13px] text-ink/85">{enc.assessment}</p>
                    )}
                    {enc.prescriptions.map((rx) => (
                      <div key={rx.id} className="flex flex-wrap gap-1.5 pt-1">
                        {rx.items.map((item, i) => (
                          <span
                            key={`${rx.id}-${i}`}
                            className="px-3 py-1 rounded-full bg-surface border border-rule text-[12px] text-ink tabular-nums"
                          >
                            <span className="font-medium">
                              {item.medicineName}
                            </span>{" "}
                            {item.previousDosage ? (
                              <span className="text-brand font-semibold">
                                {item.previousDosage} → {item.dosage}
                              </span>
                            ) : (
                              <span className="text-muted">{item.dosage}</span>
                            )}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}

          {chartTab === "info" && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="rounded-2xl bg-recessed/70 p-3.5 border border-rule">
                  <span className="text-[11px] font-medium text-muted block mb-1">
                    Email (for Rx delivery)
                  </span>
                  <input
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="patient@example.com"
                    className="w-full bg-transparent text-[13.5px] text-ink focus:outline-none"
                  />
                </label>

                <label className="rounded-2xl bg-recessed/70 p-3.5 border border-rule">
                  <span className="text-[11px] font-medium text-muted block mb-1">
                    Phone number
                  </span>
                  <input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full bg-transparent text-[13.5px] text-ink tabular-nums focus:outline-none"
                  />
                </label>
              </div>

              <label className="rounded-2xl bg-recessed/70 p-3.5 border border-rule">
                <span className="text-[11px] font-medium text-muted block mb-1">
                  Residential address
                </span>
                <input
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full bg-transparent text-[13.5px] text-ink focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="rounded-2xl bg-recessed/70 p-3.5 border border-rule">
                  <span className="text-[11px] font-medium text-muted block mb-1">
                    Known allergies (comma separated)
                  </span>
                  <input
                    value={editAllergies}
                    onChange={(e) => setEditAllergies(e.target.value)}
                    placeholder="Penicillin, Sulfa"
                    className="w-full bg-transparent text-[13.5px] text-ink focus:outline-none"
                  />
                </label>

                <label className="rounded-2xl bg-recessed/70 p-3.5 border border-rule">
                  <span className="text-[11px] font-medium text-muted block mb-1">
                    Emergency contact
                  </span>
                  <input
                    value={editEmergency}
                    onChange={(e) => setEditEmergency(e.target.value)}
                    className="w-full bg-transparent text-[13.5px] text-ink focus:outline-none"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  void onUpdatePatientMeta({
                    email: editEmail,
                    phone: editPhone,
                    address: editAddress,
                    emergencyContact: editEmergency,
                    allergies: editAllergies
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="self-start h-9 px-5 rounded-full bg-ink text-surface text-[12.5px] font-medium hover:opacity-90 transition-opacity"
              >
                Save demographics
              </button>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: DIGITAL Rx STATIONERY PAD */}
        <article className="xl:col-span-5 cliniq-rx-paper p-6 sm:p-7 flex flex-col gap-5 print:border-none print:shadow-none">
          {/* Print Letterhead */}
          <div className="hidden print:flex justify-between items-start border-b border-rule pb-4">
            <div>
              <h2 className="text-[20px] font-semibold text-ink">
                {clinicName}
              </h2>
              <p className="text-[12px] text-muted">
                {doctorName}
                {doctorCredentials ? ` · ${doctorCredentials}` : ""}
                {doctorRegNo ? ` · Reg ${doctorRegNo}` : ""}
              </p>
              {rxHeaderText && (
                <p className="text-[11.5px] text-muted mt-1">{rxHeaderText}</p>
              )}
            </div>
            <div className="text-right text-[12px] text-ink">
              <p className="font-semibold">{activeEhr.patient.fullName}</p>
              <p className="text-muted tabular-nums">
                {activeEhr.patient.patientCode}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-2xl bg-ice text-brand font-bold text-[18px] flex items-center justify-center">
                ℞
              </span>
              <div>
                <h2 className="cliniq-heading-face text-[20px] text-ink leading-none">
                  Prescription
                </h2>
                <p className="text-[11.5px] text-muted mt-0.5 tabular-nums">
                  {rxDraftItems.length}{" "}
                  {rxDraftItems.length === 1 ? "medicine" : "medicines"} staged
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setRxDraftItems((prev) => [
                    ...prev,
                    {
                      medicineName: "",
                      dosage: "500 mg",
                      frequency: "1-0-1",
                      timing: "After food",
                      durationDays: 5,
                    },
                  ])
                }
                className="h-8 px-3.5 rounded-full bg-recessed hover:bg-ice text-[12px] font-medium text-ink inline-flex items-center gap-1 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Rx</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                aria-label="Print prescription"
                className="h-8 w-8 rounded-full bg-recessed hover:bg-ice text-ink inline-flex items-center justify-center transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {rxDraftItems.length === 0 ? (
              <div className="rounded-2xl bg-recessed/65 border border-dashed border-rule p-6 text-center">
                <p className="text-[13px] font-medium text-ink">
                  Prescription pad is ready
                </p>
                <p className="text-[12px] text-muted mt-1">
                  Speak to Niko (e.g. &ldquo;Add Paracetamol 650 twice daily&rdquo;) or click Add Rx.
                </p>
              </div>
            ) : (
              rxDraftItems.map((item, idx) => {
                const allergyWarn = detectAllergyConflict(
                  item.medicineName,
                  activeEhr.patient.allergies
                );
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl p-3.5 border flex flex-col gap-2 ${
                      allergyWarn
                        ? "bg-alert/10 border-alert/40"
                        : "bg-recessed/65 border-rule"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={item.medicineName}
                        onChange={(e) =>
                          setRxDraftItems((prev) =>
                            prev.map((m, i) =>
                              i === idx
                                ? { ...m, medicineName: e.target.value }
                                : m
                            )
                          )
                        }
                        placeholder="Medicine name"
                        className="flex-1 bg-transparent font-semibold text-[14px] text-ink focus:outline-none"
                      />

                      {item.previousDosage && (
                        <span className="px-2 py-0.5 rounded-full bg-ice text-brand text-[11px] font-semibold tabular-nums">
                          {item.previousDosage} → {item.dosage}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setRxDraftItems((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Remove medicine"
                        className="text-muted hover:text-alert transition-colors print:hidden"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted tabular-nums">
                      <input
                        value={item.dosage}
                        onChange={(e) =>
                          setRxDraftItems((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, dosage: e.target.value } : m
                            )
                          )
                        }
                        placeholder="500 mg"
                        className="w-20 px-2 py-1 rounded-lg bg-surface border border-rule text-ink font-medium focus:outline-none"
                      />
                      <input
                        value={item.frequency}
                        onChange={(e) =>
                          setRxDraftItems((prev) =>
                            prev.map((m, i) =>
                              i === idx
                                ? { ...m, frequency: e.target.value }
                                : m
                            )
                          )
                        }
                        placeholder="1-0-1"
                        className="w-16 px-2 py-1 rounded-lg bg-surface border border-rule text-ink font-medium text-center focus:outline-none"
                      />
                      <input
                        value={item.timing ?? ""}
                        onChange={(e) =>
                          setRxDraftItems((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, timing: e.target.value } : m
                            )
                          )
                        }
                        placeholder="After food"
                        className="w-24 px-2 py-1 rounded-lg bg-surface border border-rule text-ink focus:outline-none"
                      />
                      <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface border border-rule">
                        <input
                          type="number"
                          min={1}
                          value={item.durationDays ?? 5}
                          onChange={(e) =>
                            setRxDraftItems((prev) =>
                              prev.map((m, i) =>
                                i === idx
                                  ? {
                                      ...m,
                                      durationDays: Number(e.target.value) || 1,
                                    }
                                  : m
                              )
                            )
                          }
                          className="w-9 bg-transparent text-ink font-medium focus:outline-none"
                        />
                        <span>d</span>
                      </div>
                    </div>

                    {allergyWarn && (
                      <p className="text-[11.5px] text-alert font-medium flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{allergyWarn}</span>
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-3 border-t border-rule flex flex-col gap-3 print:hidden">
            <input
              value={rxNotes}
              onChange={(e) => setRxNotes(e.target.value)}
              placeholder="Additional pharmacy or dietary advice…"
              className="w-full h-9 px-3.5 rounded-xl bg-recessed/70 text-[12.5px] text-ink placeholder:text-muted/65 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={savingRx || rxDraftItems.length === 0}
                onClick={() => void handleSignRx()}
                className="h-9 px-5 rounded-full bg-brand text-white text-[12.5px] font-semibold disabled:opacity-45 hover:opacity-90 transition-opacity"
              >
                {savingRx ? "Signing…" : "Sign & save Rx"}
              </button>

              {latestPrescriptions[0] && (
                <button
                  type="button"
                  onClick={() =>
                    emailRxEntitled
                      ? void onEmailPrescription(
                          latestPrescriptions[0].id,
                          activeEhr.patient.email ?? undefined
                        )
                      : onUpgradeRequest()
                  }
                  className="h-9 px-4 rounded-full bg-recessed hover:bg-ice text-[12px] font-medium text-ink inline-flex items-center gap-1.5 transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-brand" />
                  <span>
                    {emailRxEntitled ? "Email patient Rx" : "Email Rx (Pro)"}
                  </span>
                </button>
              )}
            </div>

            {rxStatus && (
              <p className="text-[12px] font-medium text-brand">{rxStatus}</p>
            )}
          </div>

          {rxFooterText && (
            <p className="hidden print:block text-[11px] text-muted pt-3 border-t border-rule">
              {rxFooterText}
            </p>
          )}
        </article>
      </div>
    </div>
  );
}
