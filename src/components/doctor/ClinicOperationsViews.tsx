"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Download,
  ExternalLink,
  Mail,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  ClinicalFlowWave,
  DotNumber,
} from "@/components/doctor/ClinicalVisuals";
import type {
  ClinicInvitationDTO,
  DoctorWorkspaceBootstrap,
  PatientSummaryDTO,
  ScheduleOverrideDTO,
  ServiceDTO,
  TeamMemberDTO,
  WalletSnapshotDTO,
  WeeklyScheduleDTO,
} from "@/lib/doctor-types";

const DAY_NAMES = [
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

function minutesToTimeInput(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function timeInputToMinutes(value: string): number {
  const [hStr, mStr] = value.split(":");
  const h = Number(hStr ?? 9);
  const m = Number(mStr ?? 0);
  return h * 60 + m;
}

/* -------------------------------------------------------------------------- */
/* Patients Directory View                                                    */
/* -------------------------------------------------------------------------- */

export function PatientsDirectoryView({
  onOpenPatientEhr,
  onRegisterNewPatient,
}: {
  onOpenPatientEhr: (clinicPatientId: string) => void;
  onRegisterNewPatient: (payload: {
    fullName: string;
    phone: string;
    email?: string;
    address?: string;
    sex?: string;
    bloodGroup?: string;
    allergies?: string[];
  }) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<PatientSummaryDTO[]>([]);
  const [totalIndexed, setTotalIndexed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [bloomRejected, setBloomRejected] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newBloodGroup, setNewBloodGroup] = useState("");
  const [newSex, setNewSex] = useState("");
  const [newAllergies, setNewAllergies] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/doctor/patients?q=${encodeURIComponent(query)}&limit=40`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            items: PatientSummaryDTO[];
            bloomRejected: boolean;
            totalIndexed: number;
          };
          setItems(json.items);
          setBloomRejected(json.bloomRejected);
          setTotalIndexed(json.totalIndexed);
        }
      } catch {
        // Abort cleanup
      } finally {
        setLoading(false);
      }
    }, 110);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || saving) return;
    setSaving(true);
    try {
      await onRegisterNewPatient({
        fullName: newName.trim(),
        phone: newPhone.trim(),
        email: newEmail.trim() || undefined,
        address: newAddress.trim() || undefined,
        sex: newSex || undefined,
        bloodGroup: newBloodGroup || undefined,
        allergies: newAllergies
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowNewForm(false);
      setNewName("");
      setNewPhone("");
      setNewEmail("");
      setNewAddress("");
      setNewBloodGroup("");
      setNewSex("");
      setNewAllergies("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:px-8 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold text-brand flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" />
            <span>Bloom-filtered encrypted directory</span>
          </p>
          <h1 className="cliniq-heading-face text-[30px] sm:text-[34px] text-ink mt-1">
            Patients &amp; EHR
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2.5 px-4 py-2 rounded-full bg-surface border border-rule">
            <DotNumber value={totalIndexed} size="sm" tone="ink" />
            <span className="text-[12px] font-medium text-muted">indexed</span>
          </div>
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="h-10 px-5 rounded-full bg-brand text-white text-[13px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 active:scale-95 transition-transform motion-reduce:transition-none"
          >
            <Plus className="h-4 w-4" />
            <span>New patient</span>
          </button>
        </div>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="cliniq-bento-card p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          <div>
            <label
              htmlFor="pt-new-name"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Full name *
            </label>
            <input
              id="pt-new-name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ananya Sharma"
              className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label
              htmlFor="pt-new-phone"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Phone number
            </label>
            <input
              id="pt-new-phone"
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label
              htmlFor="pt-new-email"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Email (Rx delivery)
            </label>
            <input
              id="pt-new-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="patient@example.com"
              className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label
              htmlFor="pt-new-sex"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Sex
            </label>
            <select
              id="pt-new-sex"
              value={newSex}
              onChange={(e) => setNewSex(e.target.value)}
              className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink focus:outline-none focus:border-brand"
            >
              <option value="">Select</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="pt-new-bg"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Blood group
            </label>
            <input
              id="pt-new-bg"
              value={newBloodGroup}
              onChange={(e) => setNewBloodGroup(e.target.value)}
              placeholder="O+, B+"
              className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label
              htmlFor="pt-new-allergies"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Allergies
            </label>
            <input
              id="pt-new-allergies"
              value={newAllergies}
              onChange={(e) => setNewAllergies(e.target.value)}
              placeholder="Penicillin, Sulfa"
              className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label
              htmlFor="pt-new-addr"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Address
            </label>
            <input
              id="pt-new-addr"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="Locality, city"
              className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="h-9 px-4 rounded-full bg-recessed text-[13px] font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-full bg-ink text-surface text-[13px] font-medium disabled:opacity-50"
            >
              {saving ? "Creating…" : "Create & open"}
            </button>
          </div>
        </form>
      )}

      <div className="cliniq-bento-card p-3 sm:p-4">
        <search>
          <div className="relative">
            <Search className="h-4 w-4 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="patient-directory-search" className="sr-only">
              Search patients
            </label>
            <input
              id="patient-directory-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by patient name, PT-code, allergy, or phone digits…"
              className="w-full h-11 pl-11 pr-4 rounded-2xl bg-recessed/65 text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none"
            />
          </div>
        </search>

        <div className="mt-4">
          {loading ? (
            <p className="p-8 text-center text-[13.5px] text-muted">
              Searching clinic directory…
            </p>
          ) : items.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-[14.5px] font-semibold text-ink">
                {bloomRejected
                  ? `No patient matched “${query}”`
                  : "No patient charts recorded yet"}
              </p>
              <p className="text-[13px] text-muted mt-1">
                Add a new patient above or start your consultation queue.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {items.map((pt) => (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => onOpenPatientEhr(pt.id)}
                  className="text-left p-4 rounded-2xl bg-recessed/55 hover:bg-ice/75 border border-rule transition-colors flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14.5px] font-semibold text-ink truncate">
                        {pt.fullName}
                      </span>
                      {pt.patientCode && (
                        <span className="text-[11.5px] text-muted tabular-nums">
                          {pt.patientCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[12.5px] text-muted tabular-nums mt-0.5">
                      {[
                        pt.ageYears !== null ? `${pt.ageYears}y` : null,
                        pt.sex,
                        pt.bloodGroup,
                        pt.phoneMasked,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Basic chart"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {pt.allergies.map((alg) => (
                      <span
                        key={alg}
                        className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-alert/15 text-alert"
                      >
                        {alg}
                      </span>
                    ))}
                    <span className="text-[12px] font-semibold text-brand px-3 py-1 rounded-full bg-surface border border-rule">
                      Open chart
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Schedule, Services & TV Settings View                                      */
/* -------------------------------------------------------------------------- */

export function ScheduleServicesView({
  workspace,
  onWorkspaceUpdate,
}: {
  workspace: DoctorWorkspaceBootstrap;
  onWorkspaceUpdate: (next: Partial<DoctorWorkspaceBootstrap>) => void;
}) {
  const [services, setServices] = useState<ServiceDTO[]>(workspace.services);
  const [weekly, setWeekly] = useState<WeeklyScheduleDTO[]>(() => {
    if (workspace.weeklySchedules.length > 0) return workspace.weeklySchedules;
    return [1, 2, 3, 4, 5, 6].map((day) => ({
      id: `new-${day}`,
      dayOfWeek: day,
      startMinute: 540,
      endMinute: 1080,
      isActive: true,
    }));
  });
  const [overrides, setOverrides] = useState<ScheduleOverrideDTO[]>(
    workspace.overrides
  );
  const [tvPrivacyMode, setTvPrivacyMode] = useState(
    workspace.clinic.tvPrivacyMode
  );
  const [cabinLabel, setCabinLabel] = useState(
    workspace.doctor?.cabinLabel ?? "Consult Room 1"
  );
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [overrideDate, setOverrideDate] = useState("");
  const [overrideReason, setOverrideReason] = useState("");

  const addBlankService = () => {
    setServices((prev) => [
      ...prev,
      {
        id: "",
        name: "Specialist Consultation",
        description: "",
        durationMinutes: 30,
        bufferAfterMinutes: 5,
        pricePaise: 70000,
        colorTag: "#225BFF",
        isActive: true,
      },
    ]);
  };

  const toggleDayRow = (dayOfWeek: number) => {
    setWeekly((prev) => {
      const exists = prev.find((w) => w.dayOfWeek === dayOfWeek);
      if (exists) {
        return prev.map((w) =>
          w.dayOfWeek === dayOfWeek ? { ...w, isActive: !w.isActive } : w
        );
      }
      return [
        ...prev,
        {
          id: `new-${dayOfWeek}`,
          dayOfWeek,
          startMinute: 540,
          endMinute: 1020,
          isActive: true,
        },
      ];
    });
  };

  const saveAll = async (extra?: {
    override?: { overrideDate: string; isDayOff: boolean; reason?: string };
    deleteOverrideId?: string;
  }) => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/doctor/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          services: services.map((s) => ({
            ...(s.id ? { id: s.id } : {}),
            name: s.name,
            description: s.description,
            durationMinutes: Number(s.durationMinutes),
            bufferAfterMinutes: Number(s.bufferAfterMinutes),
            pricePaise: Number(s.pricePaise),
            colorTag: s.colorTag,
            isActive: s.isActive,
          })),
          weeklySchedules: weekly.map((w) => ({
            dayOfWeek: w.dayOfWeek,
            startMinute: w.startMinute,
            endMinute: w.endMinute,
            isActive: w.isActive,
          })),
          clinicSettings: { tvPrivacyMode },
          doctorSettings: { cabinLabel },
          ...(extra?.override ? { override: extra.override } : {}),
          ...(extra?.deleteOverrideId
            ? { deleteOverrideId: extra.deleteOverrideId }
            : {}),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        services?: ServiceDTO[];
        weeklySchedules?: WeeklyScheduleDTO[];
        overrides?: ScheduleOverrideDTO[];
      };
      if (!res.ok || !json.ok) {
        setStatusMessage(json.error ?? "Unable to save schedule.");
        return;
      }
      if (json.services) setServices(json.services);
      if (json.weeklySchedules) setWeekly(json.weeklySchedules);
      if (json.overrides) setOverrides(json.overrides);
      onWorkspaceUpdate({
        services: json.services ?? services,
        weeklySchedules: json.weeklySchedules ?? weekly,
        overrides: json.overrides ?? overrides,
        clinic: { ...workspace.clinic, tvPrivacyMode },
        doctor: workspace.doctor
          ? { ...workspace.doctor, cabinLabel }
          : workspace.doctor,
      });
      setStatusMessage("Schedule and consultation durations updated.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:px-8 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold text-brand">
            Database slot-lock engine
          </p>
          <h1 className="cliniq-heading-face text-[30px] sm:text-[34px] text-ink mt-1">
            Schedule &amp; services
          </h1>
          <p className="text-[13px] text-muted mt-0.5">
            Online slots match each service duration with atomic double-booking protection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void saveAll()}
          disabled={saving}
          className="h-10 px-6 rounded-full bg-ink text-surface text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 hover:opacity-90 transition-opacity"
        >
          <Check className="h-4 w-4" />
          <span>{saving ? "Saving…" : "Save changes"}</span>
        </button>
      </div>

      {statusMessage && (
        <div className="cliniq-bento-ice px-5 py-3 text-[13px] font-medium text-brand">
          {statusMessage}
        </div>
      )}

      {/* Services Bento Card */}
      <section className="cliniq-bento-card p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="cliniq-heading-face text-[20px] text-ink">
              Consultation services &amp; durations
            </h2>
            <p className="text-[12px] text-muted mt-0.5">
              Patients book exact durations with optional transition buffers.
            </p>
          </div>
          <button
            type="button"
            onClick={addBlankService}
            className="h-9 px-4 rounded-full bg-ice text-brand text-[12.5px] font-semibold inline-flex items-center gap-1 hover:bg-brand hover:text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add service</span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          {services.map((svc, idx) => (
            <div
              key={svc.id || `draft-${idx}`}
              className="rounded-2xl bg-recessed/65 border border-rule px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
            >
              <input
                aria-label="Service name"
                value={svc.name}
                onChange={(e) =>
                  setServices((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, name: e.target.value } : item
                    )
                  )
                }
                className="md:col-span-5 bg-transparent text-[14px] font-semibold text-ink focus:outline-none"
              />
              <label className="md:col-span-2 flex items-center gap-1.5 text-[13px] text-muted tabular-nums">
                <input
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  value={svc.durationMinutes}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, durationMinutes: Number(e.target.value) }
                          : item
                      )
                    )
                  }
                  className="w-14 bg-surface border border-rule rounded-xl px-2 py-1 text-ink font-medium focus:outline-none"
                />
                <span>min</span>
              </label>
              <label className="md:col-span-2 flex items-center gap-1.5 text-[13px] text-muted tabular-nums">
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={5}
                  value={svc.bufferAfterMinutes}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              bufferAfterMinutes: Number(e.target.value),
                            }
                          : item
                      )
                    )
                  }
                  className="w-12 bg-surface border border-rule rounded-xl px-2 py-1 text-ink font-medium focus:outline-none"
                />
                <span>buf</span>
              </label>
              <label className="md:col-span-2 flex items-center gap-1 text-[13px] text-muted tabular-nums">
                <span>₹</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={Math.round(svc.pricePaise / 100)}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, pricePaise: Number(e.target.value) * 100 }
                          : item
                      )
                    )
                  }
                  className="w-20 bg-surface border border-rule rounded-xl px-2 py-1 text-ink font-medium focus:outline-none"
                />
              </label>
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, isActive: !item.isActive } : item
                      )
                    )
                  }
                  className={`text-[11.5px] font-semibold px-3 py-1 rounded-full ${
                    svc.isActive
                      ? "bg-ice text-brand"
                      : "bg-surface text-muted border border-rule"
                  }`}
                >
                  {svc.isActive ? "Active" : "Paused"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Weekly Sitting Hours & Cabin / Leaves Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 cliniq-bento-card p-6 flex flex-col gap-4">
          <h2 className="cliniq-heading-face text-[20px] text-ink">
            7-day sitting hours
          </h2>
          <div className="flex flex-col gap-2">
            {DAY_NAMES.map((dayName, dayIdx) => {
              const row = weekly.find((w) => w.dayOfWeek === dayIdx);
              const isActive = Boolean(row?.isActive);
              return (
                <div
                  key={dayName}
                  className="rounded-2xl bg-recessed/55 border border-rule px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <label className="inline-flex items-center gap-2.5 min-w-32 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={() => toggleDayRow(dayIdx)}
                      className="h-4 w-4 accent-brand"
                    />
                    <span className="text-[13.5px] font-medium text-ink">
                      {dayName}
                    </span>
                  </label>
                  {isActive && row ? (
                    <div className="flex items-center gap-2 tabular-nums">
                      <input
                        type="time"
                        value={minutesToTimeInput(row.startMinute)}
                        onChange={(e) => {
                          const mins = timeInputToMinutes(e.target.value);
                          setWeekly((prev) =>
                            prev.map((w) =>
                              w.dayOfWeek === dayIdx
                                ? { ...w, startMinute: mins }
                                : w
                            )
                          );
                        }}
                        className="h-8 px-2.5 rounded-xl bg-surface border border-rule text-[12.5px] text-ink"
                      />
                      <span className="text-[12px] text-muted">to</span>
                      <input
                        type="time"
                        value={minutesToTimeInput(row.endMinute)}
                        onChange={(e) => {
                          const mins = timeInputToMinutes(e.target.value);
                          setWeekly((prev) =>
                            prev.map((w) =>
                              w.dayOfWeek === dayIdx
                                ? { ...w, endMinute: mins }
                                : w
                            )
                          );
                        }}
                        className="h-8 px-2.5 rounded-xl bg-surface border border-rule text-[12.5px] text-ink"
                      />
                    </div>
                  ) : (
                    <span className="text-[12.5px] text-muted">Closed</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 cliniq-bento-card p-6 flex flex-col gap-5">
          <h2 className="cliniq-heading-face text-[20px] text-ink">
            Cabin, TV privacy &amp; holidays
          </h2>
          <div className="flex flex-col gap-4">
            <div>
              <label
                htmlFor="cabin-label-input"
                className="block text-[12px] font-medium text-muted mb-1"
              >
                Consultation room label
              </label>
              <input
                id="cabin-label-input"
                value={cabinLabel}
                onChange={(e) => setCabinLabel(e.target.value)}
                className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="tv-privacy-select"
                className="block text-[12px] font-medium text-muted mb-1"
              >
                Waiting room TV name privacy
              </label>
              <select
                id="tv-privacy-select"
                value={tvPrivacyMode}
                onChange={(e) =>
                  setTvPrivacyMode(
                    e.target.value as
                      | "FIRST_NAME_INITIAL"
                      | "FULL_NAME"
                      | "TOKEN_ONLY"
                  )
                }
                className="w-full h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink"
              >
                <option value="FIRST_NAME_INITIAL">
                  First name + Initial (e.g. Rahul V.)
                </option>
                <option value="FULL_NAME">Full patient name</option>
                <option value="TOKEN_ONLY">Token code only</option>
              </select>
            </div>

            <div className="pt-3 border-t border-rule flex flex-col gap-2.5">
              <span className="text-[12.5px] font-semibold text-ink">
                Date override / Day off
              </span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={overrideDate}
                  onChange={(e) => setOverrideDate(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-recessed border border-rule text-[12px] text-ink"
                />
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Reason"
                  className="h-9 px-3 rounded-xl bg-recessed border border-rule text-[12px] text-ink"
                />
              </div>
              <button
                type="button"
                disabled={!overrideDate || saving}
                onClick={() => {
                  if (!overrideDate) return;
                  void saveAll({
                    override: {
                      overrideDate,
                      isDayOff: true,
                      reason: overrideReason || "Day off",
                    },
                  });
                  setOverrideDate("");
                  setOverrideReason("");
                }}
                className="h-9 rounded-full bg-ink text-surface text-[12.5px] font-medium disabled:opacity-45 hover:opacity-90 transition-opacity"
              >
                Block date
              </button>

              {overrides.map((ov) => (
                <div
                  key={ov.id}
                  className="flex items-center justify-between text-[12px] py-1.5 px-3 rounded-xl bg-recessed/65"
                >
                  <span className="tabular-nums text-ink">
                    {ov.overrideDate} · {ov.reason ?? "Off"}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${ov.overrideDate}`}
                    onClick={() => void saveAll({ deleteOverrideId: ov.id })}
                    className="text-muted hover:text-alert transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Team & Staff Invitations View                                              */
/* -------------------------------------------------------------------------- */

export function TeamManagementView({
  team: initialTeam,
  invitations: initialInvites,
  entitlements,
  isAdmin,
}: {
  team: TeamMemberDTO[];
  invitations: ClinicInvitationDTO[];
  entitlements: DoctorWorkspaceBootstrap["entitlements"];
  isAdmin: boolean;
}) {
  const [invitations, setInvitations] =
    useState<ClinicInvitationDTO[]>(initialInvites);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"RECEPTION_STAFF" | "DOCTOR">(
    "RECEPTION_STAFF"
  );
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/clinic/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        invitation?: ClinicInvitationDTO;
      };
      if (!res.ok || !json.ok) {
        setFeedback(json.error ?? "Unable to send invitation.");
        return;
      }
      if (json.invitation) {
        setInvitations((prev) => [json.invitation!, ...prev]);
      }
      setEmail("");
      setFeedback(
        `Authorized ${email.trim()} — they can now sign in with Google as clinic team.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:px-8 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold text-brand">
            Role-isolated clinical access
          </p>
          <h1 className="cliniq-heading-face text-[30px] sm:text-[34px] text-ink mt-1">
            Team &amp; reception desk
          </h1>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <div className="px-4 py-2 rounded-full bg-surface border border-rule text-[12.5px] text-muted">
            Doctors{" "}
            <strong className="text-ink font-semibold">
              {initialTeam.filter((m) => m.role !== "RECEPTION_STAFF").length}/
              {entitlements.maxDoctors}
            </strong>
          </div>
          <div className="px-4 py-2 rounded-full bg-surface border border-rule text-[12.5px] text-muted">
            Front desk{" "}
            <strong className="text-ink font-semibold">
              {initialTeam.filter((m) => m.role === "RECEPTION_STAFF").length}/
              {entitlements.maxStaff}
            </strong>
          </div>
        </div>
      </div>

      {isAdmin && (
        <form
          onSubmit={sendInvite}
          className="cliniq-bento-card p-5 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Authorize Google email (e.g. frontdesk@clinic.in)"
            className="flex-1 h-10 px-4 rounded-2xl bg-recessed/75 border border-rule text-[13.5px] text-ink focus:outline-none focus:border-brand"
          />
          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value as "RECEPTION_STAFF" | "DOCTOR")
            }
            className="h-10 px-3.5 rounded-2xl bg-recessed/75 border border-rule text-[13px] text-ink"
          >
            <option value="RECEPTION_STAFF">Reception / Front Desk</option>
            <option value="DOCTOR">Doctor</option>
          </select>
          <button
            type="submit"
            disabled={submitting}
            className="h-10 px-5 rounded-full bg-ink text-surface text-[13px] font-medium shrink-0 disabled:opacity-50 hover:opacity-90 transition-opacity"
          >
            {submitting ? "Authorizing…" : "Authorize member"}
          </button>
        </form>
      )}

      {feedback && (
        <p className="cliniq-bento-ice px-5 py-3 text-[12.5px] font-medium text-brand flex items-center gap-1.5">
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span>{feedback}</span>
        </p>
      )}

      <div className="cliniq-bento-card p-5 flex flex-col gap-2.5">
        {initialTeam.map((m) => (
          <div
            key={m.membershipId}
            className="rounded-2xl bg-recessed/60 border border-rule px-5 py-3.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-ink truncate">
                {m.name ?? m.email}
              </p>
              <p className="text-[12px] text-muted truncate">{m.email}</p>
            </div>
            <span className="text-[11.5px] font-semibold px-3 py-1 rounded-full bg-surface border border-rule text-ink shrink-0">
              {m.role === "CLINIC_ADMIN"
                ? "Admin & Doctor"
                : m.role === "DOCTOR"
                  ? "Doctor"
                  : "Front Desk"}
            </span>
          </div>
        ))}
        {invitations.map((inv) => (
          <div
            key={inv.id}
            className="rounded-2xl bg-ice/55 border border-brand/20 px-5 py-3.5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-ink truncate">
                {inv.email}
              </p>
              <p className="text-[12px] text-muted">
                Pending sign-in · {inv.role}
              </p>
            </div>
            <span className="text-[11.5px] font-semibold px-3 py-1 rounded-full bg-brand text-white shrink-0">
              Authorized
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Prepaid Wallet, Plan & Data Ownership View                                 */
/* -------------------------------------------------------------------------- */

export function WalletPlanExportView({
  wallet,
  entitlements,
  isAdmin,
  onUpgradePro,
}: {
  wallet: WalletSnapshotDTO;
  entitlements: DoctorWorkspaceBootstrap["entitlements"];
  isAdmin: boolean;
  onUpgradePro: () => void;
}) {
  const [exporting, setExporting] = useState(false);
  const [topUpNote, setTopUpNote] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setTopUpNote(null);
    try {
      const res = await fetch("/api/clinic/export", { method: "POST" });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setTopUpNote(err.error ?? "Cliniq Pro is required for full export.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `cliniq-archive-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const requestTopUpBundle = async (bundleCredits: 10 | 25 | 50) => {
    setTopUpNote(null);
    const res = await fetch("/api/clinic/wallet/topup-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bundleCredits }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      notice?: string;
    };
    if (!res.ok) {
      setTopUpNote(json.error ?? "Unable to prepare wallet top-up.");
      return;
    }
    setTopUpNote(
      json.notice ??
        `Prepared ${bundleCredits} walk-in credits (${formatInr(bundleCredits * wallet.feePerWalkInPaise)}).`
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:px-8 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
      <div>
        <p className="text-[12px] font-semibold text-brand">
          Clinic billing &amp; portability
        </p>
        <h1 className="cliniq-heading-face text-[30px] sm:text-[34px] text-ink mt-1">
          Wallet, plan &amp; data ownership
        </h1>
      </div>

      {topUpNote && (
        <p
          role="status"
          className="cliniq-bento-ice px-5 py-3 text-[13px] font-medium text-brand"
        >
          {topUpNote}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-6 cliniq-mesh-emerald rounded-3xl p-6 sm:p-8 overflow-hidden flex flex-col justify-between gap-6">
          <div aria-hidden="true" className="cliniq-grain" />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div>
              <p className="text-[12.5px] text-white/75 font-medium">
                Prepaid walk-in wallet
              </p>
              <div className="mt-3">
                <DotNumber
                  value={formatInr(wallet.balancePaise)}
                  size="lg"
                  tone="ivory"
                />
              </div>
              <p className="text-[13px] text-white/70 tabular-nums mt-2">
                {wallet.remainingWalkInCredits} walk-in credits left (
                {formatInr(wallet.feePerWalkInPaise)} fixed fee)
              </p>
            </div>
            {wallet.isLowBalance && (
              <span className="px-3 py-1 rounded-full bg-hold/25 text-white text-[11.5px] font-semibold">
                Low credits
              </span>
            )}
          </div>

          <div className="relative z-10 flex flex-col gap-4">
            <ClinicalFlowWave tone="ivory" />
            {isAdmin && (
              <div className="flex flex-wrap gap-2">
                {([10, 25, 50] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => void requestTopUpBundle(cnt)}
                    className="h-9 px-4 rounded-full bg-white/15 hover:bg-white/25 text-[12.5px] font-semibold text-white tabular-nums transition-colors"
                  >
                    +{cnt} credits ({formatInr(cnt * wallet.feePerWalkInPaise)})
                  </button>
                ))}
              </div>
            )}
          </div>

          {wallet.recentLedger.length > 0 && (
            <div className="relative z-10 pt-4 border-t border-white/15 flex flex-col gap-2">
              {wallet.recentLedger.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between text-[12.5px]"
                >
                  <span className="text-white/70 truncate">
                    {entry.description}
                  </span>
                  <span className="font-semibold text-white tabular-nums">
                    {entry.amountPaise >= 0 ? "+" : ""}
                    {formatInr(entry.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 cliniq-bento-card p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="cliniq-heading-face text-[22px] text-ink">
                {entitlements.planTier === "TRIAL"
                  ? "7-day limited trial"
                  : "Cliniq Pro active"}
              </h2>
              <span className="text-[12px] font-semibold px-3 py-1 rounded-full bg-ice text-brand tabular-nums">
                {entitlements.planTier === "TRIAL"
                  ? `${entitlements.daysLeftInTrial}d left`
                  : "Active"}
              </span>
            </div>
            <p className="text-[13.5px] text-muted mt-3 leading-relaxed">
              {entitlements.planTier === "TRIAL"
                ? `Usage: ${entitlements.trialBookingsUsed} / ${entitlements.trialBookingQuota} trial bookings. Cliniq Pro enables live Niko voice execution, standalone TV feeds, direct patient email Rx, and full archive exports.`
                : "All Pro capabilities — voice execution, TV broadcast streams, direct email Rx, and full clinic exports — are active."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {entitlements.planTier === "TRIAL" && (
              <button
                type="button"
                onClick={onUpgradePro}
                className="h-10 px-5 rounded-full bg-brand text-white text-[13px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Upgrade to Pro</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={exporting || !entitlements.features.FULL_DATA_EXPORT}
              className="h-10 px-5 rounded-full bg-ink text-surface text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:opacity-90 transition-opacity"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {exporting
                  ? "Preparing archive…"
                  : entitlements.features.FULL_DATA_EXPORT
                    ? "Export clinic archive"
                    : "Export (Cliniq Pro)"}
              </span>
            </button>

            <a
              href="/staff"
              className="h-10 px-5 rounded-full bg-recessed hover:bg-ice text-ink text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Staff desk</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
