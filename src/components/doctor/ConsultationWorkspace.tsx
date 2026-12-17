"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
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
  PrescriptionItemDTO,
  QueueItemDTO,
  ServiceDTO,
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
  onUpgradeRequest: () => void;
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
  onQuickCreatePatient,
  onQueueWalkIn,
  onSaveChart,
  onSavePrescription,
  onEmailPrescription,
  onUpdatePatientMeta,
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
  const [showNewIntake, setShowNewIntake] = useState(false);
  const [showWalkInDrawer, setShowWalkInDrawer] = useState(false);

  // Quick intake fields
  const [intakeName, setIntakeName] = useState("");
  const [intakePhone, setIntakePhone] = useState("");
  const [intakeAddress, setIntakeAddress] = useState("");
  const [intakeBlood, setIntakeBlood] = useState("");
  const [intakeSex, setIntakeSex] = useState("");
  const [intakeAllergies, setIntakeAllergies] = useState("");

  // Quick walk-in desk wallet booking fields
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [walkInServiceId, setWalkInServiceId] = useState(
    services[0]?.id ?? ""
  );
  const [walkInError, setWalkInError] = useState<string | null>(null);

  // Inline patient metadata form populated on opening "Info" tab
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editEmergency, setEditEmergency] = useState("");
  const [editAllergies, setEditAllergies] = useState("");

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
    setShowNewIntake(false);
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
      setWalkInError(res.error ?? "Unable to add walk-in.");
      return;
    }
    setWalkInName("");
    setWalkInPhone("");
    setShowWalkInDrawer(false);
  };

  const latestPrescriptions = activeEhr?.encounters[0]?.prescriptions ?? [];
  const priorVital = activeEhr?.vitalsHistory[1] ?? activeEhr?.vitalsHistory[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[268px_minmax(0,1fr)] gap-6 items-start">
      {/* Left Queue Agenda Column — Clean Editorial List, Zero Heavy Boxes */}
      <aside
        aria-label="Today's patient queue"
        className="flex flex-col gap-3 print:hidden"
      >
        {/* Primary Consultation Stepper */}
        <div className="flex flex-col gap-2">
          {!activeAppt ? (
            <button
              type="button"
              disabled={queueBusy || queue.length === 0}
              onClick={() => void runQueue("START", queue[0]?.id)}
              className="w-full h-10 px-4 rounded-full bg-brand text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(34,91,255,0.45)] disabled:opacity-45 hover:opacity-94 transition-opacity"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span className="truncate">
                {queue.length > 0
                  ? `Start · ${queue[0].patientName}`
                  : "Queue empty"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={queueBusy}
              onClick={() => void runQueue("NEXT")}
              className="w-full h-10 px-4 rounded-full bg-brand text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(34,91,255,0.45)] disabled:opacity-45 hover:opacity-94 transition-opacity"
            >
              <span className="truncate">
                {nextWaiting
                  ? `Next · ${nextWaiting.patientName}`
                  : "Finish & next"}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={queueBusy || completedQueue.length === 0}
              onClick={() => void runQueue("PREVIOUS")}
              className="h-8 px-3 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink inline-flex items-center justify-center gap-1 disabled:opacity-40"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={queueBusy || !activeAppt}
              onClick={() => void runQueue("COMPLETE")}
              className="h-8 px-3 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink inline-flex items-center justify-center gap-1 disabled:opacity-40"
            >
              <Check className="h-3 w-3" />
              <span>Complete</span>
            </button>
          </div>
        </div>

        {/* Agenda Header & Walk-In Trigger */}
        <div className="flex items-center justify-between pt-2 border-t border-rule">
          <span className="text-[12px] font-medium text-muted tabular-nums">
            Queue · {waitingItems.length} waiting
          </span>
          <button
            type="button"
            onClick={() => setShowWalkInDrawer((v) => !v)}
            className="text-[12px] font-medium text-brand hover:underline inline-flex items-center gap-1"
          >
            <UserPlus className="h-3 w-3" />
            <span>Walk-in</span>
          </button>
        </div>

        {showWalkInDrawer && (
          <form
            onSubmit={submitWalkIn}
            className="rounded-2xl bg-surface border border-rule p-3.5 flex flex-col gap-2"
          >
            <input
              required
              value={walkInName}
              onChange={(e) => setWalkInName(e.target.value)}
              placeholder="Patient full name"
              className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
            />
            <input
              required
              value={walkInPhone}
              onChange={(e) => setWalkInPhone(e.target.value)}
              placeholder="Mobile (+91…)"
              className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
            />
            <select
              value={walkInServiceId}
              onChange={(e) => setWalkInServiceId(e.target.value)}
              className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.durationMinutes}m
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-8 rounded-full bg-ink text-surface text-[12px] font-medium"
            >
              Add via wallet
            </button>
            {walkInError && (
              <p className="text-[11.5px] text-red-600">{walkInError}</p>
            )}
          </form>
        )}

        {/* Active & Waiting Queue List */}
        {queue.length === 0 ? (
          <p className="text-[12.5px] text-muted py-3">
            No queued patients yet.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-rule">
            {queue.map((item) => {
              const isCurrent = item.id === activeAppointmentId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void runQueue("START", item.id)}
                  className={`text-left py-2.5 px-2.5 -mx-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                    isCurrent
                      ? "bg-surface shadow-[0_1px_4px_rgba(15,17,21,0.06)] ring-1 ring-rule"
                      : "hover:bg-surface/60"
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span
                      className={`h-6 px-1.5 rounded-md text-[11px] font-semibold tabular-nums inline-flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? "bg-brand text-white"
                          : "bg-recessed text-muted"
                      }`}
                    >
                      {item.tokenLabel ?? `#${item.queueOrder}`}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink truncate">
                        {item.patientName}
                      </p>
                      <p className="text-[11.5px] text-muted truncate tabular-nums">
                        {item.serviceName ?? "Consult"}
                        {item.durationMinutes ? ` · ${item.durationMinutes}m` : ""}
                      </p>
                    </div>
                  </div>
                  {isCurrent && (
                    <span className="h-2 w-2 rounded-full bg-brand shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Quiet TV Sync Footer */}
        <div className="pt-2 border-t border-rule flex items-center justify-between text-[12px] text-muted">
          <span className="tabular-nums">
            {completedQueue.length} completed today
          </span>
          <a
            href={`/tv/${clinicSlug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-ink hover:text-brand font-medium"
          >
            <Monitor className="h-3.5 w-3.5 text-brand" />
            <span>TV {tvEntitled ? "live" : "preview"}</span>
          </a>
        </div>
      </aside>

      {/* Right Main Clinical Sheet — Single Unified Museum-Grade Canvas */}
      <div className="min-w-0">
        {loadingEhr ? (
          <div className="rounded-[24px] border border-rule bg-surface p-12 text-center text-[13.5px] text-muted">
            Opening encrypted clinical chart…
          </div>
        ) : !activeEhr ? (
          <section className="rounded-[24px] border border-rule bg-surface p-7 sm:p-10 flex flex-col gap-6 shadow-[0_12px_36px_-18px_rgba(15,17,21,0.08)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-[24px] font-semibold tracking-tight text-ink">
                  Consultation room ready
                </h1>
                <p className="text-[14px] text-muted mt-1 max-w-xl">
                  {queue.length > 0
                    ? `${queue[0].patientName} is first in today’s queue. Start the consultation to pull past prescriptions and vitals, or open a blank chart for a new patient.`
                    : "Queue is currently empty. Register a new patient below to begin charting immediately, or add a walk-in from your desk."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void runQueue("START", queue[0]?.id)}
                    className="h-10 px-5 rounded-full bg-brand text-white text-[13.5px] font-medium inline-flex items-center gap-2"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Start queue</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNewIntake((v) => !v)}
                  className="h-10 px-4 rounded-full bg-ink text-surface text-[13.5px] font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>New patient</span>
                </button>
              </div>
            </div>

            {showNewIntake && (
              <form
                onSubmit={submitNewIntake}
                className="pt-6 border-t border-rule grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label className="block text-[12px] text-muted mb-1">
                    Full name *
                  </label>
                  <input
                    required
                    value={intakeName}
                    onChange={(e) => setIntakeName(e.target.value)}
                    placeholder="Rahul Verma"
                    className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-muted mb-1">
                    Phone number
                  </label>
                  <input
                    value={intakePhone}
                    onChange={(e) => setIntakePhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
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
                      className="w-full h-9 px-2.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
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
                      className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[12px] text-muted mb-1">
                    Known allergies
                  </label>
                  <input
                    value={intakeAllergies}
                    onChange={(e) => setIntakeAllergies(e.target.value)}
                    placeholder="Penicillin, Sulfa"
                    className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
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
                    className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="h-9 px-5 rounded-full bg-brand text-white text-[13px] font-medium"
                  >
                    Create & open chart
                  </button>
                </div>
              </form>
            )}
          </section>
        ) : (
          <article className="rounded-[24px] border border-rule bg-surface shadow-[0_1px_2px_rgba(15,17,21,0.03),0_16px_44px_-22px_rgba(15,17,21,0.1)] overflow-hidden">
            {/* 1. Patient Masthead */}
            <header className="px-6 sm:px-8 pt-6 pb-5 border-b border-rule flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-ink leading-tight">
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
                  <p className="text-[13px] text-muted mt-1 tabular-nums">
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
                      .join(" · ") || "Add contact details in Info tab"}
                  </p>
                </div>

                {/* Chart Mode Segmented Tabs */}
                <div className="inline-flex p-1 rounded-full bg-recessed gap-0.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => setChartTab("notes")}
                    className={`h-7 px-3 rounded-full text-[12px] font-medium transition-colors ${
                      chartTab === "notes"
                        ? "bg-surface text-ink shadow-xs"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    Consult
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartTab("history")}
                    className={`h-7 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1 transition-colors ${
                      chartTab === "history"
                        ? "bg-surface text-ink shadow-xs"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <History className="h-3 w-3" />
                    <span>History ({activeEhr.encounters.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={openInfoTab}
                    className={`h-7 px-3 rounded-full text-[12px] font-medium transition-colors ${
                      chartTab === "info"
                        ? "bg-surface text-ink shadow-xs"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    Info
                  </button>
                </div>
              </div>

              {activeEhr.patient.allergies.length > 0 && (
                <div className="flex items-center gap-2 border-l-2 border-red-500 bg-red-500/6 px-3 py-1.5 rounded-r-lg text-[12.5px] text-red-700 dark:text-red-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-medium">
                    Recorded allergies: {activeEhr.patient.allergies.join(", ")}
                  </span>
                </div>
              )}
            </header>

            {/* 2. Apple Health-Style Hairline Telemetry Readout Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-rule border-b border-rule tabular-nums print:hidden">
              <div className="px-4 py-3">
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
                    className="w-10 bg-transparent text-[18px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-muted text-[14px]">/</span>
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
                    className="w-10 bg-transparent text-[18px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">mmHg</span>
                </div>
                {priorVital?.bpSystolic && (
                  <span className="text-[10.5px] text-muted">
                    prev {priorVital.bpSystolic}/{priorVital.bpDiastolic}
                  </span>
                )}
              </div>

              <div className="px-4 py-3">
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
                    className="w-12 bg-transparent text-[18px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">bpm</span>
                </div>
              </div>

              <div className="px-4 py-3">
                <span className="block text-[11px] text-muted">SpO2</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <input
                    aria-label="SpO2 percentage"
                    value={vitalsDraft.spo2Pct}
                    onChange={(e) =>
                      setVitalsDraft((d) => ({ ...d, spo2Pct: e.target.value }))
                    }
                    placeholder="98"
                    className="w-12 bg-transparent text-[18px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">%</span>
                </div>
              </div>

              <div className="px-4 py-3">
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
                    className="w-12 bg-transparent text-[18px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">°C</span>
                </div>
              </div>

              <div className="px-4 py-3">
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
                    className="w-12 bg-transparent text-[18px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">kg</span>
                </div>
              </div>

              <div className="px-4 py-3">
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
                    className="w-14 bg-transparent text-[18px] font-semibold text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-muted">mg/dL</span>
                </div>
              </div>
            </div>

            {/* 3. Main Split Sheet: Clinical Record (Left) | Prescription Pad (Right) */}
            <div className="grid grid-cols-1 xl:grid-cols-[1.08fr_0.92fr] divide-y xl:divide-y-0 xl:divide-x divide-rule">
              {/* Left Document Area */}
              <div className="p-6 sm:p-8 flex flex-col gap-5 print:hidden">
                {chartTab === "notes" && (
                  <>
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-semibold text-ink">
                        Clinical documentation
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
                      <div className="pb-3.5">
                        <label className="block text-[11.5px] font-medium text-muted mb-1">
                          Chief complaint
                        </label>
                        <input
                          value={chiefComplaint}
                          onChange={(e) => setChiefComplaint(e.target.value)}
                          placeholder="Reason for visit and symptom duration…"
                          className="w-full bg-transparent text-[14px] text-ink placeholder:text-muted/60 focus:outline-none"
                        />
                      </div>

                      <div className="py-3.5">
                        <label className="block text-[11.5px] font-medium text-muted mb-1">
                          History & clinical examination
                        </label>
                        <textarea
                          rows={3}
                          value={subjectiveNotes}
                          onChange={(e) => setSubjectiveNotes(e.target.value)}
                          placeholder="Dictate via Niko or write examination observations…"
                          className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/60 resize-y focus:outline-none leading-relaxed"
                        />
                      </div>

                      <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11.5px] font-medium text-muted mb-1">
                            Diagnosis / assessment
                          </label>
                          <textarea
                            rows={2}
                            value={assessment}
                            onChange={(e) => setAssessment(e.target.value)}
                            placeholder="Primary clinical impression…"
                            className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/60 resize-y focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11.5px] font-medium text-muted mb-1">
                            Care plan & advice
                          </label>
                          <textarea
                            rows={2}
                            value={planNotes}
                            onChange={(e) => setPlanNotes(e.target.value)}
                            placeholder="Diet, labs, follow-up instructions…"
                            className="w-full bg-transparent text-[13.5px] text-ink placeholder:text-muted/60 resize-y focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="pt-3.5 flex items-center justify-between gap-3">
                        <label
                          htmlFor="followup-date"
                          className="text-[12.5px] text-muted"
                        >
                          Recommended follow-up
                        </label>
                        <input
                          id="followup-date"
                          type="date"
                          value={followUpDate}
                          onChange={(e) => setFollowUpDate(e.target.value)}
                          className="h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                        />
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
                        First visit on record for {activeEhr.patient.fullName}.
                      </p>
                    ) : (
                      <div className="flex flex-col divide-y divide-rule">
                        {activeEhr.encounters.map((enc) => (
                          <div key={enc.id} className="py-3.5 flex flex-col gap-1.5">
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
                  <div className="flex flex-col gap-3.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-semibold text-ink">
                        Encrypted patient demographics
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11.5px] text-muted mb-1">
                          Email (for digital Rx)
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

              {/* Right Digital Prescription Pad (℞ Stationery) */}
              <div className="p-6 sm:p-8 flex flex-col gap-4 bg-recessed/25">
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
                        className="h-7 px-2.5 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink hover:bg-recessed"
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
                      className="h-7 px-2.5 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink inline-flex items-center gap-1 hover:bg-recessed"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="h-7 px-2.5 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink inline-flex items-center gap-1 hover:bg-recessed"
                    >
                      <Printer className="h-3 w-3" />
                      <span>Print</span>
                    </button>
                  </div>
                </div>

                {/* Hairline Medicine Lines */}
                <div className="flex-1 flex flex-col divide-y divide-rule">
                  {rxDraftItems.length === 0 ? (
                    <div className="py-10 text-center text-[13px] text-muted">
                      Press <kbd className="px-1.5 py-0.5 rounded bg-surface border border-rule text-[11px]">Space</kbd> and say
                      “Decrease Metformin from 500 to 200” or click Add.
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
                              className="text-muted hover:text-red-600 print:hidden"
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
                              placeholder="Frequency"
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
                              placeholder="After food"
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
                            <p className="text-[11.5px] text-red-700 dark:text-red-300 flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{allergyWarn}</span>
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Rx Actions Footer */}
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
                        className="h-8 px-3.5 rounded-full bg-surface border border-rule text-[12px] font-medium text-ink inline-flex items-center gap-1.5 hover:bg-recessed"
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
