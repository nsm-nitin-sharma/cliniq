"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  History,
  Mail,
  Monitor,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  UserPlus,
} from "lucide-react";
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
  const [queueBusy, setQueueBusy] = useState(false);
  const [savingChart, setSavingChart] = useState(false);
  const [savingRx, setSavingRx] = useState(false);
  const [rxNotes, setRxNotes] = useState("");
  const [rxStatus, setRxStatus] = useState<string | null>(null);
  const [chartTab, setChartTab] = useState<"notes" | "history" | "info">(
    "notes"
  );
  const [recentPatients, setRecentPatients] = useState<PatientSummaryDTO[]>([]);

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

  // Populate recent patients strip from Bloom directory for 1-tap launch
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

  const todayDow = new Date().getDay();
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
  const priorVital = activeEhr?.vitalsHistory[1] ?? activeEhr?.vitalsHistory[0];

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[296px_minmax(0,1fr)] min-h-0">
      {/* LEFT FLOW SPINE: Always visible live queue & consultation stepper */}
      <aside
        aria-label="Live queue stream"
        className="border-b lg:border-b-0 lg:border-r border-rule bg-ivory/45 flex flex-col justify-between print:hidden"
      >
        <div>
          {/* Primary Consultation Action Controller */}
          <div className="p-5 border-b border-rule flex flex-col gap-2.5">
            {!activeAppt ? (
              <button
                type="button"
                disabled={queueBusy || queue.length === 0}
                onClick={() => void runQueue("START", queue[0]?.id)}
                className="w-full h-10 px-4 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-40 hover:opacity-92 transition-opacity"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span className="truncate">
                  {queue.length > 0
                    ? `Start · ${queue[0].patientName}`
                    : "Queue clear"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={queueBusy}
                onClick={() => void runQueue("NEXT")}
                className="w-full h-10 px-4 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 hover:opacity-92 transition-opacity"
              >
                <span className="truncate">
                  {nextWaiting
                    ? `Next · ${nextWaiting.patientName}`
                    : "Finish & next"}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={queueBusy || completedQueue.length === 0}
                onClick={() => void runQueue("PREVIOUS")}
                className="h-8 px-2 rounded-full bg-surface border border-rule text-[12px] font-medium text-ink inline-flex items-center justify-center gap-1 disabled:opacity-40 hover:bg-recessed transition-colors"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={queueBusy || !activeAppt}
                onClick={() => void runQueue("COMPLETE")}
                className="h-8 px-2 rounded-full bg-surface border border-rule text-[12px] font-medium text-ink inline-flex items-center justify-center gap-1 disabled:opacity-40 hover:bg-recessed transition-colors"
              >
                <Check className="h-3 w-3" />
                <span>Done</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseChartToOverview();
                  setStandbyMode("walkin");
                }}
                className="h-8 px-2 rounded-full bg-surface border border-rule text-[12px] font-medium text-ink inline-flex items-center justify-center gap-1 hover:bg-recessed transition-colors"
              >
                <UserPlus className="h-3 w-3" />
                <span>Walk-in</span>
              </button>
            </div>
          </div>

          {/* Queue Header & Live Rows */}
          <div className="px-5 py-3 border-b border-rule flex items-center justify-between text-[12px] text-muted tabular-nums">
            <span>Waiting ({waitingItems.length})</span>
            <span>Done ({completedQueue.length})</span>
          </div>

          {queue.length === 0 ? (
            <div className="px-5 py-8 text-[13px] text-muted">
              No appointments waiting. Add a walk-in or open an existing chart
              on the right.
            </div>
          ) : (
            <div className="divide-y divide-rule">
              {queue.map((item) => {
                const isCurrent = item.id === activeAppointmentId;
                const timeStr = new Date(item.startsAt).toLocaleTimeString(
                  "en-IN",
                  { hour: "2-digit", minute: "2-digit" }
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void runQueue("START", item.id)}
                    className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                      isCurrent
                        ? "bg-surface border-l-2 border-l-brand"
                        : "hover:bg-surface/65"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-8 w-8 rounded-full text-[11.5px] font-semibold flex items-center justify-center shrink-0 ${
                          isCurrent
                            ? "bg-brand text-white"
                            : "bg-surface border border-rule text-ink"
                        }`}
                      >
                        {getInitials(item.patientName)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-ink truncate">
                          {item.patientName}
                        </p>
                        <p className="text-[11.5px] text-muted truncate tabular-nums">
                          {item.tokenLabel ?? `#${item.queueOrder}`} ·{" "}
                          {item.serviceName ?? "Consult"}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-[12px] font-medium text-ink">
                        {timeStr}
                      </p>
                      {item.durationMinutes && (
                        <p className="text-[11px] text-muted">
                          {item.durationMinutes}m
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Practice Pulse Band anchored inside Rail */}
        <div className="p-5 border-t border-rule flex flex-col gap-2.5 text-[12px]">
          <div className="flex items-center justify-between">
            <span className="text-muted">Sitting today</span>
            <button
              type="button"
              onClick={onNavigateSchedule}
              className="font-medium text-ink hover:text-brand tabular-nums transition-colors"
            >
              {todaySched
                ? `${minsToClock(todaySched.startMinute)} – ${minsToClock(todaySched.endMinute)}`
                : "Configure hours"}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">Desk wallet</span>
            <button
              type="button"
              onClick={onNavigateWallet}
              className="font-medium text-ink hover:text-brand tabular-nums transition-colors"
            >
              {formatInr(wallet.balancePaise)} ({wallet.remainingWalkInCredits}{" "}
              slots)
            </button>
          </div>
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1">
              {DAY_SHORT.map((d, idx) => {
                const open = weeklySchedules.some(
                  (w) => w.dayOfWeek === idx && w.isActive
                );
                return (
                  <span
                    key={`${d}-${idx}`}
                    className={`h-5 w-5 rounded-full text-[10px] font-semibold inline-flex items-center justify-center ${
                      open ? "bg-ice text-brand" : "text-muted/55"
                    }`}
                  >
                    {d}
                  </span>
                );
              })}
            </div>
            <a
              href={`/tv/${clinicSlug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>TV {tvEntitled ? "live" : "view"}</span>
            </a>
          </div>
        </div>
      </aside>

      {/* RIGHT MAIN STAGE: Full-bleed integrated editorial canvas */}
      <div className="min-w-0 bg-surface flex flex-col">
        {loadingEhr ? (
          <div className="flex-1 flex items-center justify-center p-12 text-[14px] text-muted">
            Decrypting clinical chart…
          </div>
        ) : !activeEhr ? (
          /* STANDBY OVERVIEW STUDIO — Full editorial surface with zero disconnected boxes */
          <div className="flex-1 flex flex-col">
            {/* Editorial Overview Band */}
            <div className="px-6 sm:px-8 py-7 border-b border-rule flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12.5px] text-muted">
                  Consultation desk · {clinicName}
                </p>
                <h1 className="text-[28px] font-semibold tracking-tight text-ink mt-1">
                  {queue.length > 0
                    ? `${queue[0].patientName} is ready`
                    : "Consultation studio"}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {queue.length > 0 && (
                  <button
                    type="button"
                    disabled={queueBusy}
                    onClick={() => void runQueue("START", queue[0]?.id)}
                    className="h-9 px-5 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Start first consultation</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setStandbyMode((m) =>
                      m === "new_patient" ? "overview" : "new_patient"
                    )
                  }
                  className="h-9 px-4 rounded-full bg-ink text-surface text-[13px] font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>New patient chart</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStandbyMode((m) =>
                      m === "walkin" ? "overview" : "walkin"
                    )
                  }
                  className="h-9 px-4 rounded-full bg-recessed hover:bg-secondary-pill text-[13px] font-medium text-ink transition-colors"
                >
                  Desk walk-in
                </button>
              </div>
            </div>

            {/* Clean 3-Metric Hairline Telemetry Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-rule border-b border-rule tabular-nums">
              <div className="px-6 sm:px-8 py-5">
                <p className="text-[12px] text-muted">Active waiting queue</p>
                <p className="text-[28px] font-semibold tracking-tight text-ink mt-1">
                  {queue.length}
                </p>
                <p className="text-[12px] text-muted mt-1">
                  {completedQueue.length} consultation
                  {completedQueue.length === 1 ? "" : "s"} completed today
                </p>
              </div>
              <div className="px-6 sm:px-8 py-5">
                <p className="text-[12px] text-muted">Service durations</p>
                <p className="text-[28px] font-semibold tracking-tight text-ink mt-1">
                  {activeServices.length}
                </p>
                <p className="text-[12px] text-muted mt-1">
                  {activeServices[0]
                    ? `${activeServices[0].name} (${activeServices[0].durationMinutes}m)`
                    : "Set durations in Schedule"}
                </p>
              </div>
              <div className="px-6 sm:px-8 py-5">
                <p className="text-[12px] text-muted">Prepaid walk-in wallet</p>
                <p className="text-[28px] font-semibold tracking-tight text-ink mt-1">
                  {formatInr(wallet.balancePaise)}
                </p>
                <p className="text-[12px] text-muted mt-1">
                  {wallet.remainingWalkInCredits} instant booking credits left
                </p>
              </div>
            </div>

            {/* Inline Intake / Walk-In Panel or Recent Charts + Services Split */}
            {standbyMode === "new_patient" ? (
              <form
                onSubmit={submitNewIntake}
                className="p-6 sm:p-8 flex flex-col gap-5 max-w-3xl"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[17px] font-semibold text-ink">
                      Register encrypted patient chart
                    </h2>
                    <p className="text-[13px] text-muted">
                      Opens directly in your consultation editor with full
                      prescription & allergy protection.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStandbyMode("overview")}
                    className="text-[13px] text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] text-muted mb-1">
                      Full name *
                    </label>
                    <input
                      required
                      value={intakeName}
                      onChange={(e) => setIntakeName(e.target.value)}
                      placeholder="Rahul Verma"
                      className="w-full h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-muted mb-1">
                      Mobile number
                    </label>
                    <input
                      value={intakePhone}
                      onChange={(e) => setIntakePhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[12px] text-muted mb-1">
                        Sex
                      </label>
                      <select
                        value={intakeSex}
                        onChange={(e) => setIntakeSex(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                      >
                        <option value="">Select</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[12px] text-muted mb-1">
                        Blood group
                      </label>
                      <input
                        value={intakeBlood}
                        onChange={(e) => setIntakeBlood(e.target.value)}
                        placeholder="O+"
                        className="w-full h-10 px-3 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[12px] text-muted mb-1">
                      Known allergies (comma-separated)
                    </label>
                    <input
                      value={intakeAllergies}
                      onChange={(e) => setIntakeAllergies(e.target.value)}
                      placeholder="Penicillin, Sulfa"
                      className="w-full h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[12px] text-muted mb-1">
                      Address
                    </label>
                    <input
                      value={intakeAddress}
                      onChange={(e) => setIntakeAddress(e.target.value)}
                      placeholder="Street, city"
                      className="w-full h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    />
                  </div>
                </div>
                <div>
                  <button
                    type="submit"
                    className="h-10 px-6 rounded-full bg-brand text-white text-[13.5px] font-medium"
                  >
                    Create & open chart
                  </button>
                </div>
              </form>
            ) : standbyMode === "walkin" ? (
              <form
                onSubmit={submitWalkIn}
                className="p-6 sm:p-8 flex flex-col gap-5 max-w-2xl"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[17px] font-semibold text-ink">
                      Add walk-in appointment from prepaid wallet
                    </h2>
                    <p className="text-[13px] text-muted">
                      Acquires exclusive database slot lock and broadcasts
                      immediately to Waiting Room TV.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStandbyMode("overview")}
                    className="text-[13px] text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] text-muted mb-1">
                      Patient name *
                    </label>
                    <input
                      required
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      placeholder="Ananya Sharma"
                      className="w-full h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-muted mb-1">
                      Mobile *
                    </label>
                    <input
                      required
                      value={walkInPhone}
                      onChange={(e) => setWalkInPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[12px] text-muted mb-1">
                      Service & slot length
                    </label>
                    <select
                      value={walkInServiceId}
                      onChange={(e) => setWalkInServiceId(e.target.value)}
                      className="w-full h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.durationMinutes} min ·{" "}
                          {formatInr(s.pricePaise)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {walkInError && (
                  <p className="text-[12.5px] text-alert">{walkInError}</p>
                )}
                <div>
                  <button
                    type="submit"
                    className="h-10 px-6 rounded-full bg-ink text-surface text-[13.5px] font-medium"
                  >
                    Queue walk-in
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex-1 grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-rule">
                {/* Recent Patients 1-Tap Open */}
                <section className="flex flex-col">
                  <div className="px-6 sm:px-8 py-4 border-b border-rule flex items-center justify-between">
                    <h2 className="text-[14px] font-semibold text-ink">
                      Recent patient records
                    </h2>
                    <span className="text-[12px] text-muted tabular-nums">
                      1-click open
                    </span>
                  </div>
                  {recentPatients.length === 0 ? (
                    <div className="px-6 sm:px-8 py-10 text-[13px] text-muted">
                      No recorded patients yet. Use{" "}
                      <strong>New patient chart</strong> above to start building
                      your encrypted directory.
                    </div>
                  ) : (
                    <div className="divide-y divide-rule">
                      {recentPatients.map((pt) => (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() => void onOpenPatientEhr(pt.id)}
                          className="w-full text-left px-6 sm:px-8 py-3.5 hover:bg-ivory/45 flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="h-8 w-8 rounded-full bg-recessed text-ink text-[11.5px] font-semibold inline-flex items-center justify-center shrink-0">
                              {getInitials(pt.fullName)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[14px] font-medium text-ink truncate">
                                {pt.fullName}
                              </p>
                              <p className="text-[12px] text-muted truncate tabular-nums">
                                {[
                                  pt.patientCode,
                                  pt.ageYears ? `${pt.ageYears}y` : null,
                                  pt.bloodGroup,
                                  pt.phoneMasked,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                          </div>
                          <span className="text-[12px] font-medium text-brand shrink-0">
                            Open chart
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Active Service Offerings */}
                <section className="flex flex-col">
                  <div className="px-6 sm:px-8 py-4 border-b border-rule flex items-center justify-between">
                    <h2 className="text-[14px] font-semibold text-ink">
                      Configured services & slot times
                    </h2>
                    <button
                      type="button"
                      onClick={onNavigateSchedule}
                      className="text-[12px] font-medium text-brand hover:underline"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="divide-y divide-rule">
                    {activeServices.length === 0 ? (
                      <div className="px-6 sm:px-8 py-10 text-[13px] text-muted">
                        No services active. Set visit durations inside Schedule.
                      </div>
                    ) : (
                      activeServices.map((svc) => (
                        <div
                          key={svc.id}
                          className="px-6 sm:px-8 py-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[14px] font-medium text-ink truncate">
                              {svc.name}
                            </p>
                            {svc.description && (
                              <p className="text-[12px] text-muted truncate">
                                {svc.description}
                              </p>
                            )}
                          </div>
                          <span className="text-[12.5px] font-medium text-ink tabular-nums shrink-0">
                            {svc.durationMinutes} min ·{" "}
                            {formatInr(svc.pricePaise)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
        ) : (
          /* ACTIVE CONSULTATION STUDIO */
          <article className="flex-1 flex flex-col">
            {/* Patient Masthead */}
            <header className="px-6 sm:px-8 pt-6 pb-5 border-b border-rule flex flex-col gap-3 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={onCloseChartToOverview}
                    title="Return to clinic overview"
                    className="h-8 w-8 rounded-full bg-recessed hover:bg-secondary-pill text-ink inline-flex items-center justify-center shrink-0 transition-colors"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h1 className="text-[26px] font-semibold tracking-tight text-ink leading-tight">
                        {activeEhr.patient.fullName}
                      </h1>
                      {activeAppt?.tokenLabel && (
                        <span className="px-2.5 py-0.5 rounded-full bg-ice text-brand text-[12px] font-semibold tabular-nums">
                          {activeAppt.tokenLabel} · Active
                        </span>
                      )}
                      {activeEhr.patient.patientCode && (
                        <span className="text-[12px] text-muted tabular-nums">
                          {activeEhr.patient.patientCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-muted mt-0.5 tabular-nums truncate">
                      {[
                        activeEhr.patient.ageYears !== null
                          ? `${activeEhr.patient.ageYears} yrs`
                          : null,
                        activeEhr.patient.sex,
                        activeEhr.patient.bloodGroup
                          ? `Blood ${activeEhr.patient.bloodGroup}`
                          : null,
                        activeEhr.patient.phone,
                        activeEhr.patient.address,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Edit profile to add phone or address"}
                    </p>
                  </div>
                </div>

                {/* Editorial Underline Tabs */}
                <div className="flex items-center gap-5 border-b border-transparent">
                  <button
                    type="button"
                    onClick={() => setChartTab("notes")}
                    className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors ${
                      chartTab === "notes"
                        ? "border-brand text-ink"
                        : "border-transparent text-muted hover:text-ink"
                    }`}
                  >
                    Consult notes
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartTab("history")}
                    className={`pb-1.5 text-[13px] font-medium border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                      chartTab === "history"
                        ? "border-brand text-ink"
                        : "border-transparent text-muted hover:text-ink"
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>History ({activeEhr.encounters.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={openInfoTab}
                    className={`pb-1.5 text-[13px] font-medium border-b-2 transition-colors ${
                      chartTab === "info"
                        ? "border-brand text-ink"
                        : "border-transparent text-muted hover:text-ink"
                    }`}
                  >
                    Profile
                  </button>
                </div>
              </div>

              {activeEhr.patient.allergies.length > 0 && (
                <div className="flex items-center gap-2 border-l-2 border-alert bg-alert/8 px-3 py-1.5 text-[12.5px] text-alert">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-medium">
                    Recorded allergies: {activeEhr.patient.allergies.join(", ")}
                  </span>
                </div>
              )}
            </header>

            {/* Continuous Baseline Vitals Telemetry Ribbon */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-rule border-b border-rule bg-ivory/25 tabular-nums print:hidden">
              <div className="px-5 py-3.5">
                <span className="block text-[11px] text-muted">
                  Blood pressure
                </span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <input
                    aria-label="Systolic BP"
                    value={vitalsDraft.bpSystolic}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({
                        ...d,
                        bpSystolic: e.target.value,
                      }))
                    }
                    placeholder="120"
                    className="w-10 bg-transparent text-[19px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-muted text-[15px]">/</span>
                  <input
                    aria-label="Diastolic BP"
                    value={vitalsDraft.bpDiastolic}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({
                        ...d,
                        bpDiastolic: e.target.value,
                      }))
                    }
                    placeholder="80"
                    className="w-10 bg-transparent text-[19px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">mmHg</span>
                </div>
                {priorVital?.bpSystolic && (
                  <span className="text-[10.5px] text-muted">
                    prev {priorVital.bpSystolic}/{priorVital.bpDiastolic}
                  </span>
                )}
              </div>

              <div className="px-5 py-3.5">
                <span className="block text-[11px] text-muted">Pulse</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <input
                    aria-label="Pulse bpm"
                    value={vitalsDraft.pulseBpm}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({
                        ...d,
                        pulseBpm: e.target.value,
                      }))
                    }
                    placeholder="74"
                    className="w-12 bg-transparent text-[19px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">bpm</span>
                </div>
              </div>

              <div className="px-5 py-3.5">
                <span className="block text-[11px] text-muted">SpO2</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <input
                    aria-label="SpO2 percent"
                    value={vitalsDraft.spo2Pct}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({ ...d, spo2Pct: e.target.value }))
                    }
                    placeholder="98"
                    className="w-12 bg-transparent text-[19px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">%</span>
                </div>
              </div>

              <div className="px-5 py-3.5">
                <span className="block text-[11px] text-muted">Temperature</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <input
                    aria-label="Temperature Celsius"
                    value={vitalsDraft.tempCelsius}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({
                        ...d,
                        tempCelsius: e.target.value,
                      }))
                    }
                    placeholder="37.0"
                    className="w-12 bg-transparent text-[19px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">°C</span>
                </div>
              </div>

              <div className="px-5 py-3.5">
                <span className="block text-[11px] text-muted">Weight</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <input
                    aria-label="Weight kg"
                    value={vitalsDraft.weightKg}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({
                        ...d,
                        weightKg: e.target.value,
                      }))
                    }
                    placeholder="68"
                    className="w-12 bg-transparent text-[19px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">kg</span>
                </div>
              </div>

              <div className="px-5 py-3.5">
                <span className="block text-[11px] text-muted">Blood sugar</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <input
                    aria-label="Blood sugar mg/dL"
                    value={vitalsDraft.bloodSugarMgDl}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({
                        ...d,
                        bloodSugarMgDl: e.target.value,
                      }))
                    }
                    placeholder="110"
                    className="w-14 bg-transparent text-[19px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">mg/dL</span>
                </div>
              </div>
            </div>

            {/* Dual Document Split: Clinical Notes | Digital ℞ Stationery */}
            <div className="flex-1 grid grid-cols-1 xl:grid-cols-[1.08fr_0.92fr] divide-y xl:divide-y-0 xl:divide-x divide-rule">
              <div className="p-6 sm:p-8 flex flex-col gap-5 print:hidden">
                {chartTab === "notes" && (
                  <>
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-semibold text-ink">
                        Consultation chart
                      </h2>
                      <button
                        type="button"
                        disabled={savingChart}
                        onClick={async () => {
                          setSavingChart(true);
                          try {
                            await onSaveChart();
                          } finally {
                            setSavingChart(false);
                          }
                        }}
                        className="h-8 px-4 rounded-full bg-ink text-surface text-[12px] font-medium disabled:opacity-50"
                      >
                        {savingChart ? "Saving…" : "Save chart"}
                      </button>
                    </div>

                    <div className="flex flex-col divide-y divide-rule">
                      <div className="pb-4">
                        <label className="block text-[11.5px] font-medium text-muted mb-1">
                          Chief complaint
                        </label>
                        <input
                          value={chiefComplaint}
                          onChange={(e) => setChiefComplaint(e.target.value)}
                          placeholder="Reason for visit and symptom duration…"
                          className="w-full bg-transparent text-[14.5px] text-ink placeholder:text-muted/55 focus:outline-none"
                        />
                      </div>

                      <div className="py-4">
                        <label className="block text-[11.5px] font-medium text-muted mb-1">
                          History & physical examination
                        </label>
                        <textarea
                          rows={4}
                          value={subjectiveNotes}
                          onChange={(e) => setSubjectiveNotes(e.target.value)}
                          placeholder="Dictate via Voice Orb or type clinical findings…"
                          className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/55 resize-y focus:outline-none leading-relaxed"
                        />
                      </div>

                      <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11.5px] font-medium text-muted mb-1">
                            Diagnosis / assessment
                          </label>
                          <textarea
                            rows={3}
                            value={assessment}
                            onChange={(e) => setAssessment(e.target.value)}
                            placeholder="Primary clinical impression…"
                            className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/55 resize-y focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11.5px] font-medium text-muted mb-1">
                            Care plan & advice
                          </label>
                          <textarea
                            rows={3}
                            value={planNotes}
                            onChange={(e) => setPlanNotes(e.target.value)}
                            placeholder="Labs, dietary instructions…"
                            className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/55 resize-y focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="pt-4 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] text-muted inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>Follow-up review</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[3, 7, 14, 30].map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() =>
                                setFollowUpDate(computeFollowUpIso(d))
                              }
                              className="h-7 px-2.5 rounded-full bg-recessed hover:bg-secondary-pill text-[11.5px] font-medium text-ink tabular-nums transition-colors"
                            >
                              +{d}d
                            </button>
                          ))}
                          <input
                            aria-label="Follow-up date"
                            type="date"
                            value={followUpDate}
                            onChange={(e) => setFollowUpDate(e.target.value)}
                            className="h-7 px-2.5 rounded-full bg-recessed border border-rule text-[12px] text-ink"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {chartTab === "history" && (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-semibold text-ink">
                        Previous consultations & dosage changes
                      </h2>
                      {activeEhr.activeMedications.length > 0 && (
                        <button
                          type="button"
                          onClick={repeatLastRx}
                          className="text-[12px] font-medium text-brand hover:underline inline-flex items-center gap-1"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Repeat last Rx</span>
                        </button>
                      )}
                    </div>
                    {activeEhr.encounters.length === 0 ? (
                      <p className="text-[13px] text-muted py-6">
                        First consultation on file for{" "}
                        {activeEhr.patient.fullName}.
                      </p>
                    ) : (
                      <div className="flex flex-col divide-y divide-rule">
                        {activeEhr.encounters.map((enc) => (
                          <div
                            key={enc.id}
                            className="py-3.5 flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between text-[12.5px]">
                              <span className="font-semibold text-ink">
                                {enc.chiefComplaint ||
                                  enc.assessment ||
                                  "Consultation"}
                              </span>
                              <span className="text-muted tabular-nums">
                                {new Date(enc.createdAt).toLocaleDateString(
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
                              <p className="text-[12.5px] text-muted">
                                {enc.assessment}
                              </p>
                            )}
                            {enc.prescriptions.map((rx) => (
                              <div
                                key={rx.id}
                                className="flex flex-wrap gap-1.5 pt-1"
                              >
                                {rx.items.map((item, idx) => (
                                  <span
                                    key={item.id ?? idx}
                                    className="text-[11.5px] px-2.5 py-0.5 rounded-full bg-recessed text-ink tabular-nums"
                                  >
                                    {item.medicineName}{" "}
                                    {item.previousDosage ? (
                                      <strong className="text-brand font-medium">
                                        {item.previousDosage} → {item.dosage}
                                      </strong>
                                    ) : (
                                      item.dosage
                                    )}
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {chartTab === "info" && (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-semibold text-ink">
                        Encrypted demographics & contact
                      </h2>
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdatePatientMeta({
                            email: editEmail,
                            phone: editPhone,
                            address: editAddress,
                            emergencyContact: editEmergency,
                            allergies: editAllergies
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          });
                          setChartTab("notes");
                        }}
                        className="h-8 px-4 rounded-full bg-ink text-surface text-[12px] font-medium"
                      >
                        Save info
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-[11.5px] text-muted mb-1">
                          Email (digital Rx delivery)
                        </label>
                        <input
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] text-muted mb-1">
                          Phone
                        </label>
                        <input
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11.5px] text-muted mb-1">
                          Address
                        </label>
                        <input
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] text-muted mb-1">
                          Allergies (comma-separated)
                        </label>
                        <input
                          value={editAllergies}
                          onChange={(e) => setEditAllergies(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] text-muted mb-1">
                          Emergency contact
                        </label>
                        <input
                          value={editEmergency}
                          onChange={(e) => setEditEmergency(e.target.value)}
                          className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Digital ℞ Stationery Column */}
              <div className="p-6 sm:p-8 flex flex-col gap-4 bg-ivory/20">
                <div className="hidden print:block pb-3 border-b border-rule">
                  <p className="text-[18px] font-bold">{clinicName}</p>
                  <p className="text-[13px]">
                    {doctorName}
                    {doctorCredentials ? ` · ${doctorCredentials}` : ""}
                    {doctorRegNo ? ` · Reg ${doctorRegNo}` : ""}
                  </p>
                  {rxHeaderText && (
                    <p className="text-[12px] text-muted">{rxHeaderText}</p>
                  )}
                  <p className="text-[13px] mt-2">
                    Patient: {activeEhr.patient.fullName} · Date:{" "}
                    {new Date().toLocaleDateString("en-IN")}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 print:hidden">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-md bg-ink text-surface text-[13px] font-serif font-semibold inline-flex items-center justify-center">
                      ℞
                    </span>
                    <h2 className="text-[15px] font-semibold text-ink">
                      Prescription
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {activeEhr.activeMedications.length > 0 && (
                      <button
                        type="button"
                        onClick={repeatLastRx}
                        className="h-7 px-2.5 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink hover:bg-recessed transition-colors"
                      >
                        Repeat last
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setRxDraftItems((prev) => [
                          ...prev,
                          {
                            medicineName: "",
                            dosage: "500 mg",
                            frequency: "Once daily",
                            timing: "After food",
                            durationDays: 5,
                          },
                        ])
                      }
                      className="h-7 px-2.5 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink inline-flex items-center gap-1 hover:bg-recessed transition-colors"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="h-7 px-2.5 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink inline-flex items-center gap-1 hover:bg-recessed transition-colors"
                    >
                      <Printer className="h-3 w-3" />
                      <span>Print</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 flex flex-col divide-y divide-rule">
                  {rxDraftItems.length === 0 ? (
                    <div className="py-10 text-center text-[13px] text-muted">
                      Press{" "}
                      <kbd className="px-1.5 py-0.5 rounded bg-surface border border-rule text-[11px]">
                        Space
                      </kbd>{" "}
                      and say “Decrease Metformin from 500 to 200” or click Add.
                    </div>
                  ) : (
                    rxDraftItems.map((item, idx) => {
                      const allergyWarn = detectAllergyConflict(
                        item.medicineName,
                        activeEhr.patient.allergies
                      );
                      return (
                        <div key={idx} className="py-3 flex flex-col gap-1.5">
                          <div className="flex items-center gap-2">
                            <input
                              value={item.medicineName}
                              onChange={(e) =>
                                setRxDraftItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, medicineName: e.target.value }
                                      : r
                                  )
                                )
                              }
                              placeholder="Medication name"
                              className="flex-1 min-w-0 bg-transparent text-[14px] font-medium text-ink placeholder:text-muted/60 focus:outline-none"
                            />
                            <input
                              value={item.dosage}
                              onChange={(e) =>
                                setRxDraftItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, dosage: e.target.value }
                                      : r
                                  )
                                )
                              }
                              placeholder="200 mg"
                              className="w-20 text-right bg-transparent text-[13.5px] font-semibold text-brand tabular-nums focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label="Remove item"
                              onClick={() =>
                                setRxDraftItems((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="text-muted hover:text-alert print:hidden transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                            {item.previousDosage && (
                              <span className="px-2 py-0.5 rounded-full bg-ice text-brand font-medium tabular-nums">
                                {item.previousDosage} → {item.dosage}
                              </span>
                            )}
                            <input
                              value={item.frequency}
                              onChange={(e) =>
                                setRxDraftItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, frequency: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-24 bg-transparent text-ink/80 focus:outline-none"
                            />
                            <span>·</span>
                            <input
                              value={item.timing ?? ""}
                              onChange={(e) =>
                                setRxDraftItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, timing: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-24 bg-transparent text-ink/80 focus:outline-none"
                            />
                            <span>·</span>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={item.durationDays ?? 5}
                              onChange={(e) =>
                                setRxDraftItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          durationDays: Number(e.target.value),
                                        }
                                      : r
                                  )
                                )
                              }
                              className="w-10 bg-transparent text-ink/80 tabular-nums focus:outline-none"
                            />
                            <span>days</span>
                          </div>

                          {allergyWarn && (
                            <p className="text-[11.5px] text-alert flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{allergyWarn}</span>
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="pt-3 border-t border-rule flex flex-col gap-2.5 print:hidden">
                  <input
                    value={rxNotes}
                    onChange={(e) => setRxNotes(e.target.value)}
                    placeholder="Additional pharmacy or dietary advice…"
                    className="w-full bg-transparent text-[12.5px] text-ink placeholder:text-muted/60 focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={savingRx || rxDraftItems.length === 0}
                      onClick={() => void handleSignRx()}
                      className="h-8 px-4 rounded-full bg-brand text-white text-[12.5px] font-medium disabled:opacity-45"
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
                        className="h-8 px-3.5 rounded-full bg-surface border border-rule text-[12px] font-medium text-ink inline-flex items-center gap-1.5 hover:bg-recessed transition-colors"
                      >
                        <Mail className="h-3.5 w-3.5 text-brand" />
                        <span>
                          {emailRxEntitled
                            ? "Email patient Rx"
                            : "Email Rx (Pro)"}
                        </span>
                      </button>
                    )}
                  </div>

                  {rxStatus && (
                    <p className="text-[12px] text-brand">{rxStatus}</p>
                  )}
                </div>

                {rxFooterText && (
                  <p className="hidden print:block text-[11px] text-muted pt-3 border-t border-rule">
                    {rxFooterText}
                  </p>
                )}
              </div>
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
