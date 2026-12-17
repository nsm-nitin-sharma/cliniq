"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Building2, Loader2, Stethoscope } from "lucide-react";

interface OnboardingFormProps {
  defaultName: string;
  email: string;
  selectedPlan?: "trial" | "pro";
  billingCycle?: "yearly" | "monthly";
}

export function OnboardingForm({
  defaultName,
  email,
  selectedPlan = "trial",
  billingCycle = "yearly",
}: OnboardingFormProps) {
  const router = useRouter();
  const [roleMode, setRoleMode] = useState<"DOCTOR_ADMIN" | "ADMIN_ONLY">(
    "DOCTOR_ADMIN"
  );
  const [clinicName, setClinicName] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [phone, setPhone] = useState("");
  const [doctorDisplayName, setDoctorDisplayName] = useState(
    defaultName ? `Dr. ${defaultName.replace(/^Dr\.?\s*/i, "")}` : ""
  );
  const [specialty, setSpecialty] = useState("General Medicine");
  const [qualifications, setQualifications] = useState("MBBS, MD");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/clinic/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicName,
          city,
          state: stateName || undefined,
          phone,
          roleMode,
          doctorDisplayName:
            roleMode === "DOCTOR_ADMIN" ? doctorDisplayName : undefined,
          specialty: roleMode === "DOCTOR_ADMIN" ? specialty : undefined,
          qualifications:
            roleMode === "DOCTOR_ADMIN" ? qualifications || undefined : undefined,
          registrationNumber:
            roleMode === "DOCTOR_ADMIN"
              ? registrationNumber || undefined
              : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Unable to finish onboarding.");
        setSubmitting(false);
        return;
      }
      router.push(json.redirectTo ?? "/dashboard");
      router.refresh();
    } catch {
      setError("Network error while creating your workspace.");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-[640px] rounded-[24px] bg-surface border border-rule astryx-float-shadow p-6 sm:p-8 space-y-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
            {selectedPlan === "pro"
              ? `Cliniq Pro (${billingCycle}) · Launches workspace on 7-day trial until Phase 3 checkout`
              : "7-day limited trial · No card required"}
          </p>
          <h1 className="cliniq-heading-face text-[28px] sm:text-[32px] font-bold text-ink leading-tight">
            Set up your clinic workspace
          </h1>
          <p className="text-[14px] text-muted">
            Signed in as <span className="text-ink font-medium">{email}</span>
          </p>
        </div>

        <Image
          src="/mascot/niko/niko-wave-transparent.png"
          alt="Niko welcoming you to Cliniq"
          width={88}
          height={88}
          className="h-16 w-16 sm:h-20 sm:w-20 object-contain shrink-0"
        />
      </div>

      {/* Role Mode Switcher */}
      <fieldset className="space-y-2">
        <legend className="text-[13px] font-medium text-ink">
          How will you use Cliniq?
        </legend>
        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setRoleMode("DOCTOR_ADMIN")}
            className={`p-3.5 rounded-2xl border text-left transition-colors ${
              roleMode === "DOCTOR_ADMIN"
                ? "border-brand bg-ice/60"
                : "border-rule bg-workbench hover:border-ink/25"
            }`}
          >
            <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <Stethoscope className="h-4 w-4 text-brand" strokeWidth={1.75} />
              <span>Doctor + Clinic Owner</span>
            </div>
            <p className="text-[12.5px] text-muted mt-1">
              Manage consultations, schedule, and clinic team in one place.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setRoleMode("ADMIN_ONLY")}
            className={`p-3.5 rounded-2xl border text-left transition-colors ${
              roleMode === "ADMIN_ONLY"
                ? "border-brand bg-ice/60"
                : "border-rule bg-workbench hover:border-ink/25"
            }`}
          >
            <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <Building2 className="h-4 w-4 text-brand" strokeWidth={1.75} />
              <span>Clinic Manager / Admin</span>
            </div>
            <p className="text-[12.5px] text-muted mt-1">
              Configure the practice and invite doctors or receptionists.
            </p>
          </button>
        </div>
      </fieldset>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 space-y-1.5">
          <label htmlFor="clinic-name" className="block text-[13px] font-medium text-ink">
            Clinic name
          </label>
          <input
            id="clinic-name"
            name="organization"
            autoComplete="organization"
            required
            value={clinicName}
            onChange={(e) => setClinicName(e.target.value)}
            placeholder="e.g. Indiranagar Care Clinic"
            className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="clinic-city" className="block text-[13px] font-medium text-ink">
            City / Locality
          </label>
          <input
            id="clinic-city"
            name="address-level2"
            autoComplete="address-level2"
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Bengaluru"
            className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="clinic-state" className="block text-[13px] font-medium text-ink">
            State <span className="text-muted">(optional)</span>
          </label>
          <input
            id="clinic-state"
            name="address-level1"
            autoComplete="address-level1"
            value={stateName}
            onChange={(e) => setStateName(e.target.value)}
            placeholder="Karnataka"
            className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40"
          />
        </div>

        <div className="sm:col-span-2 space-y-1.5">
          <label htmlFor="clinic-phone" className="block text-[13px] font-medium text-ink">
            Clinic desk phone
          </label>
          <input
            id="clinic-phone"
            type="tel"
            name="tel"
            autoComplete="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40 tabular-nums"
          />
        </div>
      </div>

      {roleMode === "DOCTOR_ADMIN" && (
        <div className="pt-2 border-t border-rule grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="doc-name" className="block text-[13px] font-medium text-ink">
              Doctor display name
            </label>
            <input
              id="doc-name"
              required
              value={doctorDisplayName}
              onChange={(e) => setDoctorDisplayName(e.target.value)}
              placeholder="Dr. Arjun Rao"
              className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="doc-specialty" className="block text-[13px] font-medium text-ink">
              Specialty
            </label>
            <input
              id="doc-specialty"
              required
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="Cardiology"
              className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="doc-qual" className="block text-[13px] font-medium text-ink">
              Qualifications
            </label>
            <input
              id="doc-qual"
              value={qualifications}
              onChange={(e) => setQualifications(e.target.value)}
              placeholder="MBBS, MD"
              className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="doc-reg" className="block text-[13px] font-medium text-ink">
              Medical Reg. No. <span className="text-muted">(for Rx)</span>
            </label>
            <input
              id="doc-reg"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="KMC-84921"
              className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:outline-none focus:border-ink/40"
            />
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-ink"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        aria-busy={submitting}
        className="w-full h-11 rounded-full bg-pill text-pill-ink text-[14px] font-medium hover:opacity-90 disabled:opacity-65 inline-flex items-center justify-center gap-2 cliniq-control"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        <span>{submitting ? "Launching workspace..." : "Launch clinic workspace"}</span>
      </button>
    </form>
  );
}
