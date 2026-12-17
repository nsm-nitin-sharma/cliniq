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
  // Draft controls synced with Voice Copilot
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
  const [showNewIntake, setShowNewIntake] = useState(false);
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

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

  // Inline editable patient metadata (populated when opening Edit info drawer)
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editEmergency, setEditEmergency] = useState("");
  const [editAllergies, setEditAllergies] = useState("");

  const toggleEditInfo = () => {
    if (!editingInfo && activeEhr) {
      setEditEmail(activeEhr.patient.email ?? "");
      setEditPhone(activeEhr.patient.phone ?? "");
      setEditAddress(activeEhr.patient.address ?? "");
      setEditEmergency(activeEhr.patient.emergencyContact ?? "");
      setEditAllergies(activeEhr.patient.allergies.join(", "));
    }
    setEditingInfo((v) => !v);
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
        setRxStatus("Prescription signed and added to patient record.");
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
    setShowWalkInModal(false);
  };

  const latestPrescriptions = activeEhr?.encounters[0]?.prescriptions ?? [];
  const priorVital = activeEhr?.vitalsHistory[1] ?? activeEhr?.vitalsHistory[0];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Queue Control Strip */}
      <section
        aria-label="Live queue controls"
        className="rounded-2xl border border-rule bg-surface p-3.5 flex flex-col gap-3 print:hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {!activeAppt ? (
              <button
                type="button"
                disabled={queueBusy || queue.length === 0}
                onClick={() => void runQueue("START", queue[0]?.id)}
                className="h-9 px-4 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:opacity-92 transition-opacity"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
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
                className="h-9 px-4 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:opacity-92 transition-opacity"
              >
                <span>
                  {nextWaiting ? `Next · ${nextWaiting.patientName}` : "Finish & Next"}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              disabled={queueBusy || completedQueue.length === 0}
              onClick={() => void runQueue("PREVIOUS")}
              className="h-9 px-3.5 rounded-full bg-recessed hover:bg-secondary-pill text-[13px] font-medium text-ink inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>

            {activeAppt && (
              <button
                type="button"
                disabled={queueBusy}
                onClick={() => void runQueue("COMPLETE")}
                className="h-9 px-3.5 rounded-full bg-recessed hover:bg-secondary-pill text-[13px] font-medium text-ink inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Complete</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[12px] text-muted tabular-nums px-2.5 py-1 rounded-full bg-recessed">
              {waitingItems.length} waiting · {completedQueue.length} done
            </span>

            <button
              type="button"
              onClick={() => setShowWalkInModal((v) => !v)}
              className="h-8 px-3 rounded-full bg-recessed hover:bg-secondary-pill text-[12.5px] font-medium text-ink inline-flex items-center gap-1"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Walk-in</span>
            </button>

            <a
              href={`/tv/${clinicSlug}`}
              target="_blank"
              rel="noreferrer"
              className="h-8 px-3 rounded-full border border-rule text-[12px] font-medium text-ink inline-flex items-center gap-1.5 hover:bg-recessed"
            >
              <Monitor className="h-3.5 w-3.5 text-brand" />
              <span>TV {tvEntitled ? "Live" : "Preview"}</span>
            </a>
          </div>
        </div>

        {/* Horizontal Token Carousel */}
        {queue.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {queue.map((item) => {
              const isCurrent = item.id === activeAppointmentId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void runQueue("START", item.id)}
                  className={`shrink-0 h-8 px-3 rounded-xl border text-[12.5px] inline-flex items-center gap-2 transition-colors ${
                    isCurrent
                      ? "bg-ink text-surface border-ink font-medium"
                      : "bg-recessed/70 text-ink border-rule hover:border-brand/40"
                  }`}
                >
                  <span
                    className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                      isCurrent
                        ? "bg-brand text-white"
                        : "bg-surface text-muted"
                    }`}
                  >
                    {item.tokenLabel ?? `#${item.queueOrder}`}
                  </span>
                  <span className="truncate max-w-[140px]">
                    {item.patientName}
                  </span>
                  {item.durationMinutes && (
                    <span className="text-[11px] opacity-65 tabular-nums">
                      {item.durationMinutes}m
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {showWalkInModal && (
          <form
            onSubmit={submitWalkIn}
            className="pt-3 border-t border-rule grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11.5px] text-muted mb-1">
                Patient name *
              </label>
              <input
                required
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="Walk-in full name"
                className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
              />
            </div>
            <div>
              <label className="block text-[11.5px] text-muted mb-1">
                Mobile *
              </label>
              <input
                required
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
              />
            </div>
            <div>
              <label className="block text-[11.5px] text-muted mb-1">
                Service duration
              </label>
              <select
                value={walkInServiceId}
                onChange={(e) => setWalkInServiceId(e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationMinutes}m)
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="h-8 px-4 rounded-full bg-ink text-surface text-[12.5px] font-medium"
            >
              Add from wallet
            </button>
            {walkInError && (
              <p className="sm:col-span-4 text-[12px] text-red-600">
                {walkInError}
              </p>
            )}
          </form>
        )}
      </section>

      {/* 2. Empty State vs Active Consultation Chart */}
      {loadingEhr ? (
        <div className="rounded-2xl border border-rule bg-surface p-10 text-center text-[13.5px] text-muted">
          Decrypting patient clinical chart…
        </div>
      ) : !activeEhr ? (
        <section className="rounded-2xl border border-rule bg-surface p-6 flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-[20px] font-semibold tracking-tight text-ink">
                Consultation room ready
              </h1>
              <p className="text-[13.5px] text-muted mt-1">
                {queue.length > 0
                  ? `${queue[0].patientName} (${queue[0].tokenLabel ?? "Next"}) is ready in waiting queue. Start consultation to pull past EHR or register a new patient.`
                  : "No patient is waiting right now. Register a new patient chart below or take a walk-in from your desk."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={() => void runQueue("START", queue[0]?.id)}
                  className="h-9 px-5 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center gap-1.5"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Start queue</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewIntake((v) => !v)}
                className="h-9 px-4 rounded-full bg-ink text-surface text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                <span>New patient chart</span>
              </button>
            </div>
          </div>

          {showNewIntake && (
            <form
              onSubmit={submitNewIntake}
              className="pt-4 border-t border-rule grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <div>
                <label className="block text-[12px] text-muted mb-1">
                  Patient full name *
                </label>
                <input
                  required
                  value={intakeName}
                  onChange={(e) => setIntakeName(e.target.value)}
                  placeholder="e.g. Rahul Verma"
                  className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[12px] text-muted mb-1">
                  Phone number
                </label>
                <input
                  value={intakePhone}
                  onChange={(e) => setIntakePhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[12px] text-muted mb-1">
                  Sex & Blood group
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={intakeSex}
                    onChange={(e) => setIntakeSex(e.target.value)}
                    className="h-9 px-2.5 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                  >
                    <option value="">Sex</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                  <input
                    value={intakeBlood}
                    onChange={(e) => setIntakeBlood(e.target.value)}
                    placeholder="O+"
                    className="h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] text-muted mb-1">
                  Allergies (comma-separated)
                </label>
                <input
                  value={intakeAllergies}
                  onChange={(e) => setIntakeAllergies(e.target.value)}
                  placeholder="Penicillin, Peanuts"
                  className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[12px] text-muted mb-1">
                  Residential address
                </label>
                <input
                  value={intakeAddress}
                  onChange={(e) => setIntakeAddress(e.target.value)}
                  placeholder="Locality, City"
                  className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-brand text-white text-[13px] font-medium"
                >
                  Open blank chart
                </button>
              </div>
            </form>
          )}
        </section>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Patient Header + Contact + Allergy Safety Banner */}
          <section className="rounded-2xl border border-rule bg-surface p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[20px] font-semibold tracking-tight text-ink">
                    {activeEhr.patient.fullName}
                  </h1>
                  {activeEhr.patient.patientCode && (
                    <span className="text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-recessed text-muted tabular-nums">
                      {activeEhr.patient.patientCode}
                    </span>
                  )}
                  {activeAppt?.tokenLabel && (
                    <span className="text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full bg-ice text-brand tabular-nums">
                      {activeAppt.tokenLabel} · Serving
                    </span>
                  )}
                  {activeEhr.encounters.length === 0 && (
                    <span className="text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                      New patient
                    </span>
                  )}
                </div>

                <p className="text-[12.5px] text-muted mt-1 tabular-nums">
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
                    .join(" · ") || "Complete demographics via Edit info"}
                </p>
              </div>

              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer((v) => !v)}
                  className="h-8 px-3 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink inline-flex items-center gap-1.5"
                >
                  <History className="h-3.5 w-3.5" />
                  <span>
                    Past visits ({activeEhr.encounters.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleEditInfo}
                  className="h-8 px-3 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink"
                >
                  {editingInfo ? "Close info" : "Edit info"}
                </button>
              </div>
            </div>

            {activeEhr.patient.allergies.length > 0 && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2 flex items-center gap-2.5 text-[12.5px] text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="font-medium">
                  Allergy alert: {activeEhr.patient.allergies.join(", ")}
                </span>
              </div>
            )}

            {editingInfo && (
              <div className="pt-3 border-t border-rule grid grid-cols-1 sm:grid-cols-2 gap-3 print:hidden">
                <div>
                  <label className="block text-[11.5px] text-muted mb-1">
                    Email address (for digital Rx)
                  </label>
                  <input
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="patient@domain.com"
                    className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] text-muted mb-1">
                    Phone
                  </label>
                  <input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] text-muted mb-1">
                    Address
                  </label>
                  <input
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] text-muted mb-1">
                    Allergies (comma-separated)
                  </label>
                  <input
                    value={editAllergies}
                    onChange={(e) => setEditAllergies(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-between gap-2">
                  <input
                    value={editEmergency}
                    onChange={(e) => setEditEmergency(e.target.value)}
                    placeholder="Emergency contact name & phone"
                    className="flex-1 h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                  />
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
                      setEditingInfo(false);
                    }}
                    className="h-8 px-4 rounded-full bg-ink text-surface text-[12.5px] font-medium"
                  >
                    Save info
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Past Encounters & Dosage History Timeline (always accessible) */}
          {(showHistoryDrawer || activeEhr.encounters.length > 0) && (
            <section
              className={`rounded-2xl border border-rule bg-surface p-4 flex flex-col gap-3 print:hidden ${
                showHistoryDrawer ? "" : "max-h-[260px] overflow-y-auto"
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-ink">
                  Previous visits & medication dosage history
                </h2>
                {activeEhr.activeMedications.length > 0 && (
                  <button
                    type="button"
                    onClick={repeatLastRx}
                    className="h-7 px-3 rounded-full bg-ice text-brand text-[12px] font-medium inline-flex items-center gap-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Repeat last Rx</span>
                  </button>
                )}
              </div>

              {activeEhr.encounters.length === 0 ? (
                <p className="text-[12.5px] text-muted">
                  First recorded consultation — previous diagnoses and dosage
                  changes will accumulate here automatically.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {activeEhr.encounters.slice(0, 5).map((enc) => (
                    <div
                      key={enc.id}
                      className="rounded-xl bg-recessed/65 border border-rule p-3 flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-ink">
                          {enc.chiefComplaint || enc.assessment || "Clinical visit"}
                        </span>
                        <span className="text-muted tabular-nums">
                          {new Date(enc.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      {enc.assessment && (
                        <p className="text-[12px] text-muted">{enc.assessment}</p>
                      )}
                      {enc.prescriptions.map((rx) => (
                        <div
                          key={rx.id}
                          className="flex flex-wrap gap-1.5 pt-1"
                        >
                          {rx.items.map((item, idx) => (
                            <span
                              key={item.id ?? idx}
                              className="text-[11.5px] px-2 py-0.5 rounded-lg bg-surface border border-rule text-ink tabular-nums"
                            >
                              {item.medicineName}{" "}
                              {item.previousDosage ? (
                                <span className="text-brand font-medium">
                                  {item.previousDosage} → {item.dosage}
                                </span>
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
            </section>
          )}

          {/* Vitals Strip */}
          <section className="rounded-2xl border border-rule bg-surface p-4 flex flex-col gap-3 print:hidden">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-ink">Vitals</h2>
              {priorVital && (
                <span className="text-[11.5px] text-muted tabular-nums">
                  Last recorded:{" "}
                  {priorVital.bpSystolic
                    ? `BP ${priorVital.bpSystolic}/${priorVital.bpDiastolic}`
                    : ""}{" "}
                  {priorVital.pulseBpm ? `· Pulse ${priorVital.pulseBpm}` : ""}{" "}
                  {priorVital.weightKg ? `· ${priorVital.weightKg}kg` : ""}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 tabular-nums">
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  BP Sys
                </label>
                <input
                  value={vitalsDraft.bpSystolic}
                  onChange={(e) =>
                    setVitalsDraft((d) => ({ ...d, bpSystolic: e.target.value }))
                  }
                  placeholder="120"
                  className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  BP Dia
                </label>
                <input
                  value={vitalsDraft.bpDiastolic}
                  onChange={(e) =>
                    setVitalsDraft((d) => ({ ...d, bpDiastolic: e.target.value }))
                  }
                  placeholder="80"
                  className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  Pulse (bpm)
                </label>
                <input
                  value={vitalsDraft.pulseBpm}
                  onChange={(e) =>
                    setVitalsDraft((d) => ({ ...d, pulseBpm: e.target.value }))
                  }
                  placeholder="74"
                  className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  SpO2 (%)
                </label>
                <input
                  value={vitalsDraft.spo2Pct}
                  onChange={(e) =>
                    setVitalsDraft((d) => ({ ...d, spo2Pct: e.target.value }))
                  }
                  placeholder="98"
                  className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  Temp (°C)
                </label>
                <input
                  value={vitalsDraft.tempCelsius}
                  onChange={(e) =>
                    setVitalsDraft((d) => ({
                      ...d,
                      tempCelsius: e.target.value,
                    }))
                  }
                  placeholder="37.0"
                  className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  Weight (kg)
                </label>
                <input
                  value={vitalsDraft.weightKg}
                  onChange={(e) =>
                    setVitalsDraft((d) => ({ ...d, weightKg: e.target.value }))
                  }
                  placeholder="68"
                  className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  Sugar (mg/dL)
                </label>
                <input
                  value={vitalsDraft.bloodSugarMgDl}
                  onChange={(e) =>
                    setVitalsDraft((d) => ({
                      ...d,
                      bloodSugarMgDl: e.target.value,
                    }))
                  }
                  placeholder="110"
                  className="w-full h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>
            </div>
          </section>

          {/* Consultation Notes & Smart Prescription Builder */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* SOAP Notes */}
            <section className="rounded-2xl border border-rule bg-surface p-4 flex flex-col gap-3 print:hidden">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-ink">
                  Consultation notes (SOAP)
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

              <div>
                <label className="block text-[11.5px] text-muted mb-1">
                  Chief complaint
                </label>
                <input
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  placeholder="e.g. Uncontrolled fasting blood sugar & fatigue"
                  className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink"
                />
              </div>

              <div>
                <label className="block text-[11.5px] text-muted mb-1">
                  History & subjective notes
                </label>
                <textarea
                  rows={3}
                  value={subjectiveNotes}
                  onChange={(e) => setSubjectiveNotes(e.target.value)}
                  placeholder="Patient symptoms, duration, adherence notes…"
                  className="w-full p-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11.5px] text-muted mb-1">
                    Assessment / Diagnosis
                  </label>
                  <textarea
                    rows={2}
                    value={assessment}
                    onChange={(e) => setAssessment(e.target.value)}
                    placeholder="Type 2 DM, stable"
                    className="w-full p-2.5 rounded-xl bg-recessed border border-rule text-[13px] text-ink resize-y"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] text-muted mb-1">
                    Clinical plan
                  </label>
                  <textarea
                    rows={2}
                    value={planNotes}
                    onChange={(e) => setPlanNotes(e.target.value)}
                    placeholder="Reduce Metformin, repeat HbA1c"
                    className="w-full p-2.5 rounded-xl bg-recessed border border-rule text-[13px] text-ink resize-y"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] text-muted mb-1">
                  Follow-up review date
                </label>
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="h-8 px-3 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                />
              </div>
            </section>

            {/* Smart Prescription Builder + Printable Pad */}
            <section className="rounded-2xl border border-rule bg-surface p-4 flex flex-col gap-3">
              {/* Printable Rx Letterhead */}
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
                <h2 className="text-[14px] font-semibold text-ink">
                  Prescription (Rx)
                </h2>
                <div className="flex items-center gap-1.5">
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
                    className="h-7 px-2.5 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink inline-flex items-center gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Rx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-7 px-2.5 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink inline-flex items-center gap-1"
                  >
                    <Printer className="h-3 w-3" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {rxDraftItems.length === 0 ? (
                  <p className="text-[12.5px] text-muted py-4 text-center rounded-xl bg-recessed/50">
                    Click “Add Rx”, use “Repeat last Rx”, or dictate e.g.
                    “Decrease Metformin from 500 to 200”.
                  </p>
                ) : (
                  rxDraftItems.map((item, idx) => {
                    const allergyWarn = detectAllergyConflict(
                      item.medicineName,
                      activeEhr.patient.allergies
                    );
                    return (
                      <div
                        key={idx}
                        className={`rounded-xl border p-2.5 flex flex-col gap-2 ${
                          allergyWarn
                            ? "border-red-500/45 bg-red-500/6"
                            : "border-rule bg-recessed/45"
                        }`}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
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
                            placeholder="Medicine name"
                            className="sm:col-span-5 h-8 px-2.5 rounded-lg bg-surface border border-rule text-[12.5px] text-ink"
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
                            className="sm:col-span-3 h-8 px-2.5 rounded-lg bg-surface border border-rule text-[12.5px] text-ink tabular-nums"
                          />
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
                            placeholder="Once daily"
                            className="sm:col-span-3 h-8 px-2.5 rounded-lg bg-surface border border-rule text-[12.5px] text-ink"
                          />
                          <button
                            type="button"
                            aria-label="Remove medicine"
                            onClick={() =>
                              setRxDraftItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="sm:col-span-1 text-muted hover:text-red-600 justify-self-end print:hidden"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                          {item.previousDosage && (
                            <span className="px-2 py-0.5 rounded-full bg-ice text-brand font-medium tabular-nums">
                              Changed from {item.previousDosage}
                            </span>
                          )}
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
                            className="h-7 px-2 rounded bg-surface border border-rule text-[11.5px] text-ink w-28"
                          />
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
                            className="h-7 px-2 rounded bg-surface border border-rule text-[11.5px] text-ink w-16 tabular-nums"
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

              <div className="print:hidden flex flex-col gap-2 pt-1">
                <input
                  value={rxNotes}
                  onChange={(e) => setRxNotes(e.target.value)}
                  placeholder="Pharmacy / dietary instructions…"
                  className="h-8 px-3 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={savingRx || rxDraftItems.length === 0}
                    onClick={() => void handleSignRx()}
                    className="h-8 px-4 rounded-full bg-brand text-white text-[12.5px] font-medium disabled:opacity-45"
                  >
                    {savingRx ? "Signing Rx…" : "Sign & save Rx"}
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
                      className="h-8 px-3.5 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink inline-flex items-center gap-1.5"
                    >
                      <Mail className="h-3.5 w-3.5 text-brand" />
                      <span>
                        {emailRxEntitled
                          ? "Email latest Rx"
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
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
