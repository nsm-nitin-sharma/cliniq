"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  FileText,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";

export interface PatientDependentDTO {
  id: string;
  fullName: string;
  sex: string;
  bloodGroup: string;
  dateOfBirth: string;
}

export interface PatientAppointmentDTO {
  id: string;
  status: string;
  startsAt: string;
  clinicName: string;
  clinicCity: string | null;
  doctorName: string;
  specialty: string;
  serviceName: string | null;
  durationMinutes: number | null;
}

export interface PatientPrescriptionDTO {
  id: string;
  rxNumber: string;
  clinicName: string;
  doctorName: string;
  createdAt: string;
  emailed: boolean;
}

interface PatientProfileDashboardProps {
  initialProfile: {
    fullName: string;
    email: string;
    phone: string;
    dateOfBirth: string;
    sex: string;
    bloodGroup: string;
    dependents: PatientDependentDTO[];
  };
  appointments: PatientAppointmentDTO[];
  prescriptions: PatientPrescriptionDTO[];
  linkedClinicsCount: number;
}

export function PatientProfileDashboard({
  initialProfile,
  appointments,
  prescriptions,
  linkedClinicsCount,
}: PatientProfileDashboardProps) {
  const [fullName, setFullName] = useState(initialProfile.fullName);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [dateOfBirth, setDateOfBirth] = useState(initialProfile.dateOfBirth);
  const [sex, setSex] = useState(initialProfile.sex);
  const [bloodGroup, setBloodGroup] = useState(initialProfile.bloodGroup);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [dependents, setDependents] = useState<PatientDependentDTO[]>(
    initialProfile.dependents
  );
  const [depName, setDepName] = useState("");
  const [depSex, setDepSex] = useState("");
  const [depBlood, setDepBlood] = useState("");
  const [addingDep, setAddingDep] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileSaved(false);
    setProfileError(null);
    try {
      const res = await fetch("/api/patient/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          dateOfBirth,
          sex,
          bloodGroup,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setProfileError(json.error ?? "Unable to save profile.");
        setSavingProfile(false);
        return;
      }
      setProfileSaved(true);
      setSavingProfile(false);
      window.setTimeout(() => setProfileSaved(false), 2400);
    } catch {
      setProfileError("Network error while saving profile.");
      setSavingProfile(false);
    }
  }

  async function addDependent(e: FormEvent) {
    e.preventDefault();
    if (addingDep || !depName.trim()) return;
    setAddingDep(true);
    setDepError(null);
    try {
      const res = await fetch("/api/patient/dependents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: depName,
          sex: depSex,
          bloodGroup: depBlood,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDepError(json.error ?? "Could not add family member.");
        setAddingDep(false);
        return;
      }
      setDependents((prev) => [...prev, json.dependent]);
      setDepName("");
      setDepSex("");
      setDepBlood("");
      setAddingDep(false);
    } catch {
      setDepError("Network error adding family member.");
      setAddingDep(false);
    }
  }

  async function removeDependent(id: string) {
    const prev = dependents;
    setDependents((items) => items.filter((d) => d.id !== id));
    const res = await fetch(
      `/api/patient/dependents?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setDependents(prev);
    }
  }

  return (
    <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
            Patient Profile &amp; Dashboard
          </p>
          <h1 className="cliniq-heading-face text-[30px] sm:text-[36px] font-bold text-ink">
            Hello, {fullName.split(" ")[0] || "there"}
          </h1>
          <p className="text-[14px] text-muted">
            Manage your encrypted patient card, family dependents, booked
            visits, and clinic prescriptions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/#workbench"
            className="h-10 px-5 rounded-full bg-pill text-pill-ink text-[13px] font-medium inline-flex items-center gap-2 hover:opacity-90 cliniq-control"
          >
            <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Search doctor</span>
          </Link>
          <Link
            href="/"
            className="h-10 px-5 rounded-full bg-secondary-pill text-ink text-[13px] font-medium inline-flex items-center justify-center hover:opacity-85 cliniq-control"
          >
            Landing page
          </Link>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-surface border border-rule p-4 sm:p-5">
          <p className="text-[12px] text-muted">Appointments</p>
          <p className="cliniq-heading-face text-[24px] font-bold text-ink tabular-nums mt-1">
            {appointments.length}
          </p>
        </div>
        <div className="rounded-2xl bg-surface border border-rule p-4 sm:p-5">
          <p className="text-[12px] text-muted">Family profiles</p>
          <p className="cliniq-heading-face text-[24px] font-bold text-ink tabular-nums mt-1">
            {dependents.length}
          </p>
        </div>
        <div className="rounded-2xl bg-surface border border-rule p-4 sm:p-5">
          <p className="text-[12px] text-muted">Isolated clinic charts</p>
          <p className="cliniq-heading-face text-[24px] font-bold text-ink tabular-nums mt-1">
            {linkedClinicsCount}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Column: Encrypted Personal Profile + Family Dependents */}
        <div className="lg:col-span-6 space-y-6">
          <section className="rounded-[24px] bg-surface border border-rule astryx-float-shadow p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <UserRound className="h-4 w-4 text-brand" strokeWidth={1.75} />
                <h2 className="text-[18px] font-semibold text-ink">
                  Personal Health Details
                </h2>
              </div>
              <span className="text-[11.5px] font-medium text-muted inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-brand" />
                AES-256 encrypted
              </span>
            </div>

            <form onSubmit={saveProfile} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="pt-fullname"
                    className="block text-[13px] font-medium text-ink"
                  >
                    Full name
                  </label>
                  <input
                    id="pt-fullname"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink focus:outline-none focus:border-brand"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pt-phone"
                    className="block text-[13px] font-medium text-ink"
                  >
                    Mobile phone
                  </label>
                  <input
                    id="pt-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full h-10 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink tabular-nums focus:outline-none focus:border-brand"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pt-dob"
                    className="block text-[13px] font-medium text-ink"
                  >
                    Date of birth
                  </label>
                  <input
                    id="pt-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink tabular-nums focus:outline-none focus:border-brand"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pt-sex"
                    className="block text-[13px] font-medium text-ink"
                  >
                    Sex
                  </label>
                  <select
                    id="pt-sex"
                    value={sex}
                    onChange={(e) => setSex(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-rule bg-workbench text-[14px] text-ink focus:outline-none focus:border-brand"
                  >
                    <option value="">Select</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pt-blood"
                    className="block text-[13px] font-medium text-ink"
                  >
                    Blood group
                  </label>
                  <select
                    id="pt-blood"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-rule bg-workbench text-[14px] text-ink focus:outline-none focus:border-brand"
                  >
                    <option value="">Select</option>
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
                      (bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              {profileError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-[13px] text-ink"
                >
                  {profileError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="h-10 px-5 rounded-full bg-pill text-pill-ink text-[13.5px] font-medium hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2 cliniq-control"
              >
                {savingProfile ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : profileSaved ? (
                  <Check className="h-3.5 w-3.5 text-brand" />
                ) : null}
                <span>
                  {savingProfile
                    ? "Saving..."
                    : profileSaved
                      ? "Saved securely"
                      : "Save profile"}
                </span>
              </button>
            </form>
          </section>

          <section className="rounded-[24px] bg-surface border border-rule p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-2.5">
              <Users className="h-4 w-4 text-brand" strokeWidth={1.75} />
              <h2 className="text-[18px] font-semibold text-ink">
                Family Members &amp; Dependents
              </h2>
            </div>

            {dependents.length > 0 && (
              <div className="divide-y divide-rule rounded-2xl border border-rule bg-workbench overflow-hidden">
                {dependents.map((dep) => (
                  <div
                    key={dep.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-[13.5px]"
                  >
                    <div>
                      <p className="font-medium text-ink">{dep.fullName}</p>
                      <p className="text-[12px] text-muted">
                        {[dep.sex, dep.bloodGroup].filter(Boolean).join(" · ") ||
                          "Family member"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeDependent(dep.id)}
                      aria-label={`Remove ${dep.fullName}`}
                      className="h-8 w-8 rounded-full hover:bg-surface inline-flex items-center justify-center text-muted hover:text-ink transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={addDependent} className="grid sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                value={depName}
                onChange={(e) => setDepName(e.target.value)}
                placeholder="Child or parent full name"
                className="sm:col-span-6 h-10 px-3.5 rounded-xl border border-rule bg-workbench text-[13.5px] text-ink focus:outline-none focus:border-brand"
              />
              <select
                value={depSex}
                onChange={(e) => setDepSex(e.target.value)}
                className="sm:col-span-3 h-10 px-2.5 rounded-xl border border-rule bg-workbench text-[13px] text-ink focus:outline-none focus:border-brand"
              >
                <option value="">Sex</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
              <button
                type="submit"
                disabled={addingDep}
                className="sm:col-span-3 h-10 px-4 rounded-full bg-pill text-pill-ink text-[13px] font-medium hover:opacity-90 inline-flex items-center justify-center gap-1.5 cliniq-control"
              >
                {addingDep ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Add</span>
              </button>
              {depError && (
                <p role="alert" className="sm:col-span-12 text-[12.5px] text-red-600">
                  {depError}
                </p>
              )}
            </form>
          </section>
        </div>

        {/* Right Column: Appointments & Emailed Prescriptions */}
        <div className="lg:col-span-6 space-y-6">
          <section className="rounded-[24px] bg-surface border border-rule astryx-float-shadow p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-4 w-4 text-brand" strokeWidth={1.75} />
              <h2 className="text-[18px] font-semibold text-ink">
                Appointments &amp; Live Queue
              </h2>
            </div>

            {appointments.length === 0 ? (
              <div className="rounded-2xl bg-workbench border border-rule p-6 text-center space-y-2.5">
                <p className="text-[14px] font-medium text-ink">
                  No clinic visits scheduled yet
                </p>
                <p className="text-[13px] text-muted">
                  Online 7-day slot search and booking lock launch next in Phase
                  3.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {appointments.map((appt) => (
                  <div
                    key={appt.id}
                    className="rounded-2xl bg-workbench border border-rule p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {appt.doctorName} · {appt.specialty}
                      </p>
                      <p className="text-[12.5px] text-muted">
                        {appt.clinicName}
                        {appt.clinicCity ? `, ${appt.clinicCity}` : ""}
                        {appt.serviceName
                          ? ` · ${appt.serviceName} (${appt.durationMinutes}m)`
                          : ""}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-ice text-brand text-[12px] font-medium tabular-nums">
                      {appt.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[24px] bg-ice border border-rule p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-brand" strokeWidth={1.75} />
              <h2 className="text-[18px] font-semibold text-ink">
                Prescriptions &amp; Mail Delivery
              </h2>
            </div>

            {prescriptions.length === 0 ? (
              <p className="text-[13.5px] text-muted leading-relaxed">
                Branded PDF prescriptions signed by your doctor will appear here
                and can be mailed directly to your Google email{" "}
                <span className="text-ink font-medium">
                  ({initialProfile.email})
                </span>
                .
              </p>
            ) : (
              <div className="space-y-2.5">
                {prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="rounded-2xl bg-surface border border-rule p-4 flex items-center justify-between gap-3 text-[13.5px]"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {rx.rxNumber} · {rx.doctorName}
                      </p>
                      <p className="text-[12px] text-muted">
                        {rx.clinicName} ·{" "}
                        {new Date(rx.createdAt).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-workbench border border-rule text-[11.5px] font-medium text-ink">
                      {rx.emailed ? "Mailed" : "Signed"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className="pt-1 flex items-center gap-2 text-[12px] text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-brand shrink-0" />
              Each clinic maintains a strictly isolated chart — doctors cannot
              access your visits from other clinics.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
