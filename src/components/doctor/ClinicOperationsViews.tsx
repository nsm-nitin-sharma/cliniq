"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  Download,
  ExternalLink,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Wallet,
} from "lucide-react";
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
/* Patients Directory View (Bloom Filter + Sharded LRU Search)                */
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
          `/api/doctor/patients?q=${encodeURIComponent(query)}&limit=30`,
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
    }, 120);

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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Clinic patients & EHR
          </h1>
          <p className="text-[13.5px] text-muted mt-0.5 tabular-nums">
            {totalIndexed} encrypted clinic records indexed for sub-millisecond
            search.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="h-9 px-4 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center gap-1.5 hover:opacity-92 transition-opacity"
        >
          <Plus className="h-4 w-4" />
          <span>New patient chart</span>
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-rule bg-surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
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
              placeholder="e.g. Ananya Sharma"
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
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
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
            />
          </div>
          <div>
            <label
              htmlFor="pt-new-email"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Email (for Rx delivery)
            </label>
            <input
              id="pt-new-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="patient@example.com"
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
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
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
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
              placeholder="O+, B+, AB-"
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
            />
          </div>
          <div>
            <label
              htmlFor="pt-new-allergies"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Known allergies (comma-separated)
            </label>
            <input
              id="pt-new-allergies"
              value={newAllergies}
              onChange={(e) => setNewAllergies(e.target.value)}
              placeholder="Penicillin, Sulfa"
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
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
              placeholder="Street, locality, city"
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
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
              {saving ? "Encrypting & creating…" : "Create & open chart"}
            </button>
          </div>
        </form>
      )}

      <search>
        <div className="relative">
          <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="patient-directory-search" className="sr-only">
            Search patients by name, code, phone digits, or allergy
          </label>
          <input
            id="patient-directory-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by patient name, ID (PT-0101), allergy, or phone digits…"
            className="w-full h-11 pl-10 pr-4 rounded-2xl bg-surface border border-rule text-[13.5px] text-ink placeholder:text-muted/75 focus:outline-none focus:border-ink/35"
          />
        </div>
      </search>

      {loading ? (
        <div className="rounded-2xl border border-rule bg-surface p-8 text-center text-[13.5px] text-muted">
          Searching encrypted clinic directory…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-rule bg-surface p-8 text-center">
          <p className="text-[14px] font-medium text-ink">
            {bloomRejected
              ? `No patient matched “${query}”`
              : "No clinic patient charts recorded yet"}
          </p>
          <p className="text-[13px] text-muted mt-1">
            Register a new patient chart above or start your queue.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((pt) => (
            <button
              key={pt.id}
              type="button"
              onClick={() => onOpenPatientEhr(pt.id)}
              className="text-left rounded-2xl border border-rule bg-surface p-4 hover:border-brand/40 transition-colors flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[14.5px] font-semibold text-ink truncate">
                      {pt.fullName}
                    </span>
                    {pt.patientCode && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-recessed text-muted tabular-nums">
                        {pt.patientCode}
                      </span>
                    )}
                  </div>
                  <p className="text-[12.5px] text-muted mt-0.5 tabular-nums">
                    {[
                      pt.ageYears !== null ? `${pt.ageYears}y` : null,
                      pt.sex,
                      pt.bloodGroup,
                      pt.phoneMasked,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Basic profile"}
                  </p>
                </div>
                <span className="text-[12px] font-medium text-brand shrink-0">
                  Open EHR
                </span>
              </div>

              {pt.allergies.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pt.allergies.map((alg) => (
                    <span
                      key={alg}
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-300"
                    >
                      Allergy: {alg}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Schedule, Appointment Durations & Services View                            */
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">
            Schedule & clinical services
          </h1>
          <p className="text-[13.5px] text-muted mt-0.5">
            Each service duration locks consecutive calendar intervals cleanly —
            a 50-minute consult automatically blocks 50 minutes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void saveAll()}
          disabled={saving}
          className="h-9 px-5 rounded-full bg-ink text-surface text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          <span>{saving ? "Saving…" : "Save schedule"}</span>
        </button>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-rule bg-surface px-4 py-2.5 text-[13px] text-ink"
        >
          {statusMessage}
        </div>
      )}

      {/* Services & Variable Slot Durations */}
      <section className="rounded-2xl border border-rule bg-surface p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">
              Services & appointment durations
            </h2>
            <p className="text-[12.5px] text-muted">
              Patients pick a service online; slot booking matches exact duration
              in minutes.
            </p>
          </div>
          <button
            type="button"
            onClick={addBlankService}
            className="h-8 px-3.5 rounded-full bg-recessed hover:bg-secondary-pill text-[12.5px] font-medium text-ink inline-flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add service</span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          {services.map((svc, idx) => (
            <div
              key={svc.id || `draft-${idx}`}
              className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-xl border border-rule bg-recessed/50 p-3"
            >
              <div className="md:col-span-4">
                <label className="block text-[11px] text-muted mb-1">
                  Service name
                </label>
                <input
                  value={svc.name}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-surface border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] text-muted mb-1">
                  Duration (min)
                </label>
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
                  className="w-full h-8 px-2.5 rounded-lg bg-surface border border-rule text-[13px] text-ink tabular-nums focus:outline-none focus:border-ink/40"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] text-muted mb-1">
                  Buffer (min)
                </label>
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
                  className="w-full h-8 px-2.5 rounded-lg bg-surface border border-rule text-[13px] text-ink tabular-nums focus:outline-none focus:border-ink/40"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] text-muted mb-1">
                  Fee (₹)
                </label>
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
                  className="w-full h-8 px-2.5 rounded-lg bg-surface border border-rule text-[13px] text-ink tabular-nums focus:outline-none focus:border-ink/40"
                />
              </div>

              <div className="md:col-span-2 flex items-end justify-end gap-2 pt-3 md:pt-4">
                <button
                  type="button"
                  onClick={() =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, isActive: !item.isActive } : item
                      )
                    )
                  }
                  className={`h-8 px-3 rounded-lg text-[12px] font-medium ${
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

      {/* Weekly Sitting Hours & Cabin + TV Privacy */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 rounded-2xl border border-rule bg-surface p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-brand" />
            <h2 className="text-[15px] font-semibold text-ink">
              Weekly sitting hours (7-day grid)
            </h2>
          </div>

          <div className="flex flex-col divide-y divide-rule">
            {DAY_NAMES.map((dayName, dayIdx) => {
              const row = weekly.find((w) => w.dayOfWeek === dayIdx);
              const isActive = Boolean(row?.isActive);
              return (
                <div
                  key={dayName}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <label className="inline-flex items-center gap-2.5 min-w-[130px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={() => toggleDayRow(dayIdx)}
                      className="h-4 w-4 accent-[#225BFF]"
                    />
                    <span className="text-[13px] font-medium text-ink">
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
                        className="h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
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
                        className="h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
                      />
                    </div>
                  ) : (
                    <span className="text-[12.5px] text-muted">Clinic off</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-rule bg-surface p-5 flex flex-col gap-4">
          <h2 className="text-[15px] font-semibold text-ink">
            Cabin, TV privacy & holidays
          </h2>

          <div>
            <label
              htmlFor="cabin-label-input"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Consultation cabin label
            </label>
            <input
              id="cabin-label-input"
              value={cabinLabel}
              onChange={(e) => setCabinLabel(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
            />
          </div>

          <div>
            <label
              htmlFor="tv-privacy-select"
              className="block text-[12px] font-medium text-muted mb-1"
            >
              Waiting Room TV patient display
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
              className="w-full h-9 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
            >
              <option value="FIRST_NAME_INITIAL">
                First name + Initial (e.g. Rahul V.)
              </option>
              <option value="FULL_NAME">Full patient name</option>
              <option value="TOKEN_ONLY">Token code only</option>
            </select>
          </div>

          <div className="pt-2 border-t border-rule flex flex-col gap-2">
            <span className="text-[12.5px] font-medium text-ink">
              Mark day off / holiday
            </span>
            <input
              type="date"
              value={overrideDate}
              onChange={(e) => setOverrideDate(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
            />
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Reason (e.g. Conference / Leave)"
              className="h-8 px-2.5 rounded-lg bg-recessed border border-rule text-[12.5px] text-ink"
            />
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
              className="h-8 px-3 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink disabled:opacity-45"
            >
              Add day off
            </button>

            {overrides.length > 0 && (
              <div className="flex flex-col gap-1.5 mt-1">
                {overrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="flex items-center justify-between gap-2 text-[12px] rounded-lg bg-recessed px-2.5 py-1.5"
                  >
                    <span className="tabular-nums text-ink truncate">
                      {ov.overrideDate} · {ov.reason ?? "Off"}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove override ${ov.overrideDate}`}
                      onClick={() => void saveAll({ deleteOverrideId: ov.id })}
                      className="text-muted hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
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
        `Authorized ${email.trim()} — when they sign in with Google, Cliniq will automatically link them to your clinic.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">
          Clinic team & front desk access
        </h1>
        <p className="text-[13.5px] text-muted mt-0.5">
          Doctors hold full EHR & prescription authority; reception staff manage
          desk walk-ins, QR holdings, and live queue order without viewing private
          SOAP notes.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-rule bg-surface p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] text-muted">Doctor seats</p>
            <p className="text-[20px] font-semibold text-ink tabular-nums mt-0.5">
              {initialTeam.filter((m) => m.role === "DOCTOR" || m.role === "CLINIC_ADMIN").length} /{" "}
              {entitlements.maxDoctors}
            </p>
          </div>
          <ShieldCheck className="h-5 w-5 text-brand" />
        </div>
        <div className="rounded-2xl border border-rule bg-surface p-4 flex items-center justify-between">
          <div>
            <p className="text-[12px] text-muted">Front desk staff seats</p>
            <p className="text-[20px] font-semibold text-ink tabular-nums mt-0.5">
              {initialTeam.filter((m) => m.role === "RECEPTION_STAFF").length} /{" "}
              {entitlements.maxStaff}
            </p>
          </div>
          <UserPlus className="h-5 w-5 text-brand" />
        </div>
      </div>

      {isAdmin && (
        <form
          onSubmit={sendInvite}
          className="rounded-2xl border border-rule bg-surface p-5 flex flex-col gap-3"
        >
          <h2 className="text-[15px] font-semibold text-ink">
            Authorize Google email for staff or doctor
          </h2>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="receptionist@clinic.in"
              className="flex-1 h-10 px-3.5 rounded-xl bg-recessed border border-rule text-[13.5px] text-ink focus:outline-none focus:border-ink/40"
            />
            <select
              value={role}
              onChange={(e) =>
                setRole(e.target.value as "RECEPTION_STAFF" | "DOCTOR")
              }
              className="h-10 px-3 rounded-xl bg-recessed border border-rule text-[13px] text-ink focus:outline-none focus:border-ink/40"
            >
              <option value="RECEPTION_STAFF">Reception / Front Desk</option>
              <option value="DOCTOR">Doctor</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-full bg-ink text-surface text-[13px] font-medium shrink-0 disabled:opacity-50"
            >
              {submitting ? "Authorizing…" : "Authorize member"}
            </button>
          </div>
          {feedback && (
            <p className="text-[12.5px] text-brand flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              <span>{feedback}</span>
            </p>
          )}
        </form>
      )}

      <div className="rounded-2xl border border-rule bg-surface divide-y divide-rule">
        {initialTeam.map((m) => (
          <div
            key={m.membershipId}
            className="px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium text-ink truncate">
                {m.name ?? m.email}
              </p>
              <p className="text-[12px] text-muted truncate">{m.email}</p>
            </div>
            <span className="text-[11.5px] font-medium px-2.5 py-1 rounded-full bg-recessed text-ink shrink-0">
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
            className="px-4 py-3 flex items-center justify-between gap-3 bg-recessed/35"
          >
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink truncate">
                {inv.email}
              </p>
              <p className="text-[11.5px] text-muted">
                Pending Google sign-in ({inv.role})
              </p>
            </div>
            <span className="text-[11.5px] px-2.5 py-1 rounded-full bg-ice text-brand shrink-0">
              Invited
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Prepaid Wallet, Subscription Plan & Data Export View                       */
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
        setTopUpNote(err.error ?? "Cliniq Pro is required for full data export.");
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

  const requestTopUpBundle = async (bundleCredits: 10 | 25 | 50 | 100) => {
    setTopUpNote(null);
    const res = await fetch("/api/clinic/wallet/topup-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bundleCredits }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      checkoutIntent?: { amountPaise: number; credits: number };
      notice?: string;
    };
    if (!res.ok) {
      setTopUpNote(json.error ?? "Unable to prepare wallet top-up.");
      return;
    }
    setTopUpNote(
      json.notice ??
        `Prepared ${bundleCredits} prepaid walk-in credits (${formatInr(bundleCredits * wallet.feePerWalkInPaise)}).`
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">
          Wallet, plan & clinic data ownership
        </h1>
        <p className="text-[13.5px] text-muted mt-0.5">
          Instant 1-tap desk walk-in credits, Pro subscription controls, and full
          decrypted clinic data archive.
        </p>
      </div>

      {topUpNote && (
        <div
          role="status"
          className="rounded-xl border border-rule bg-surface px-4 py-2.5 text-[13px] text-ink"
        >
          {topUpNote}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Prepaid Desk Walk-In Wallet */}
        <section className="rounded-2xl border border-rule bg-surface p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-brand" />
                <h2 className="text-[15px] font-semibold text-ink">
                  Prepaid walk-in wallet
                </h2>
              </div>
              <p className="text-[28px] font-semibold text-ink tabular-nums mt-2">
                {formatInr(wallet.balancePaise)}
              </p>
              <p className="text-[12.5px] text-muted tabular-nums">
                {wallet.remainingWalkInCredits} walk-in slot credits remaining (
                {formatInr(wallet.feePerWalkInPaise)} fixed fee each)
              </p>
            </div>
            {wallet.isLowBalance && (
              <span className="px-2.5 py-1 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[11.5px] font-medium">
                Low credits
              </span>
            )}
          </div>

          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              {([10, 25, 50] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => void requestTopUpBundle(cnt)}
                  className="h-8 px-3.5 rounded-full bg-recessed hover:bg-secondary-pill text-[12.5px] font-medium text-ink tabular-nums"
                >
                  +{cnt} slots ({formatInr(cnt * wallet.feePerWalkInPaise)})
                </button>
              ))}
            </div>
          )}

          {wallet.recentLedger.length > 0 && (
            <div className="pt-2 border-t border-rule flex flex-col gap-1.5">
              {wallet.recentLedger.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between text-[12px]"
                >
                  <span className="text-muted truncate">{entry.description}</span>
                  <span className="font-medium text-ink tabular-nums">
                    {entry.amountPaise >= 0 ? "+" : ""}
                    {formatInr(entry.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Plan & Full Data Ownership */}
        <section className="rounded-2xl border border-rule bg-surface p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-semibold text-ink">
                {entitlements.planTier === "TRIAL"
                  ? "7-day limited trial"
                  : "Cliniq Pro active"}
              </span>
              <span className="text-[12px] font-medium px-2.5 py-0.5 rounded-full bg-ice text-brand tabular-nums">
                {entitlements.planTier === "TRIAL"
                  ? `${entitlements.daysLeftInTrial}d left`
                  : "Unlimited"}
              </span>
            </div>
            <p className="text-[13px] text-muted">
              {entitlements.planTier === "TRIAL"
                ? `Online & walk-in quota: ${entitlements.trialBookingsUsed} / ${entitlements.trialBookingQuota} bookings used. Upgrade to unlock Voice Copilot Niko, Waiting Room TV, Email Rx, and Full Data Export.`
                : "All Pro clinical automation, real-time TV queues, voice charting, and exports are unlocked."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {entitlements.planTier === "TRIAL" && (
              <button
                type="button"
                onClick={onUpgradePro}
                className="h-9 px-4 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Upgrade to Cliniq Pro</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={exporting || !entitlements.features.FULL_DATA_EXPORT}
              className="h-9 px-4 rounded-full bg-ink text-surface text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {exporting
                  ? "Preparing JSON archive…"
                  : entitlements.features.FULL_DATA_EXPORT
                    ? "Export full clinic archive"
                    : "Export (Cliniq Pro)"}
              </span>
            </button>

            <a
              href="/staff"
              className="h-9 px-4 rounded-full bg-recessed text-ink text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <span>Open desk console</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
