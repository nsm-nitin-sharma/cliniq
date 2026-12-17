"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Clock,
  Link2,
  Loader2,
  LogOut,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";

interface OnboardingFormProps {
  defaultName: string;
  email: string;
  selectedPlan?: "trial" | "pro";
  billingCycle?: "yearly" | "monthly";
}

const SPECIALTY_PRESETS = [
  "General Medicine",
  "Cardiology",
  "Dermatology",
  "Pediatrics",
  "Orthopedics",
  "Dental Care",
  "ENT",
  "Gynecology",
];

function previewSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 42) || "your-clinic"
  );
}

export function OnboardingForm({
  defaultName,
  email,
  selectedPlan = "trial",
  billingCycle = "yearly",
}: OnboardingFormProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [step, setStep] = useState<1 | 2 | 3>(1);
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

  const [slugInfo, setSlugInfo] = useState<{
    slug: string;
    available: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const liveSlug = previewSlug(clinicName);
  const activeSlugInfo =
    clinicName.trim().length >= 2 && slugInfo?.slug === liveSlug
      ? slugInfo
      : null;

  // Instant Bloom-filter + sharded-cache clinic URL availability probe.
  useEffect(() => {
    if (clinicName.trim().length < 2) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/clinic/slug-check?name=${encodeURIComponent(clinicName.trim())}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const json = await res.json();
          setSlugInfo({ slug: json.slug, available: Boolean(json.available) });
        }
      } catch {
        // ignore aborted probes
      }
    }, 160);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [clinicName]);

  const totalSteps = roleMode === "DOCTOR_ADMIN" ? 3 : 2;
  const displayStep =
    roleMode === "ADMIN_ONLY" && step === 3 ? 2 : step;

  function goNextFromStep1() {
    setError(null);
    if (clinicName.trim().length < 2) {
      setError("Enter your clinic name to continue.");
      return;
    }
    if (city.trim().length < 2) {
      setError("Enter your clinic city or locality.");
      return;
    }
    if (phone.trim().length < 8) {
      setError("Enter a valid clinic phone number.");
      return;
    }
    setStep(roleMode === "DOCTOR_ADMIN" ? 2 : 3);
  }

  function goNextFromStep2() {
    setError(null);
    if (doctorDisplayName.trim().length < 2) {
      setError("Enter your doctor display name.");
      return;
    }
    if (specialty.trim().length < 2) {
      setError("Select or enter a medical specialty.");
      return;
    }
    setStep(3);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (step === 1) {
      goNextFromStep1();
      return;
    }
    if (step === 2) {
      goNextFromStep2();
      return;
    }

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

  const transitionSpring = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: "spring" as const, bounce: 0, duration: 0.32 };

  return (
    <div className="min-h-screen bg-ivory relative overflow-x-clip flex flex-col">
      {/* Subtle Astryx atmospheric wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 astryx-hero-glow-ivory opacity-75"
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-[1100px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex items-center gap-2 cliniq-control">
          <Image
            src="/brand/cliniq-logo.png"
            alt="Cliniq"
            width={26}
            height={26}
            className="h-6.5 w-6.5 object-contain"
          />
        </Link>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-[13px] text-muted">{email}</span>
          <button
            type="button"
            onClick={() => signOut({ redirectTo: "/" })}
            className="h-8 px-3.5 rounded-full bg-surface border border-rule text-[12.5px] font-medium text-ink hover:bg-recessed inline-flex items-center gap-1.5 cliniq-control"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      {/* Editorial Two-Column Studio */}
      <main className="relative z-10 flex-1 max-w-[1100px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Column: Live Clinic Preview + Niko */}
        <div className="lg:col-span-5 space-y-6 order-2 lg:order-1">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface border border-rule text-[12px] font-medium text-ink">
                {selectedPlan === "pro"
                  ? `Cliniq Pro (${billingCycle}) · 7-day trial start`
                  : "7-day limited trial"}
              </span>
              <h1 className="cliniq-heading-face text-[28px] sm:text-[34px] font-bold text-ink">
                Your clinic, live in seconds
              </h1>
            </div>
            <div className="relative h-20 w-20 shrink-0">
              <Image
                src="/mascot/niko/niko-idle-transparent.png"
                alt="Niko clinic assistant"
                fill
                sizes="80px"
                className={`object-contain transition-opacity duration-300 ${
                  step === 1 ? "opacity-100" : "opacity-0"
                }`}
              />
              <Image
                src="/mascot/niko/niko-wave-transparent.png"
                alt="Niko waving"
                fill
                sizes="80px"
                className={`object-contain transition-opacity duration-300 ${
                  step > 1 ? "opacity-100" : "opacity-0"
                }`}
              />
            </div>
          </div>

          {/* Floating Live Preview Artifact */}
          <div className="rounded-[24px] bg-surface border border-rule astryx-float-shadow p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] text-muted">Public booking link</p>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-[13px] text-ink truncate">
                  <Link2 className="h-3.5 w-3.5 text-brand shrink-0" />
                  <span className="truncate">
                    cliniq.app/c/{activeSlugInfo?.slug || liveSlug}
                  </span>
                </div>
              </div>
              {activeSlugInfo && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium shrink-0 ${
                    activeSlugInfo.available
                      ? "bg-ice text-brand"
                      : "bg-recessed text-ink"
                  }`}
                >
                  {activeSlugInfo.available ? "Available" : "Unique ID ready"}
                </span>
              )}
            </div>

            <div className="border-t border-rule pt-4 space-y-1">
              <p className="text-[17px] font-semibold text-ink truncate">
                {clinicName.trim() || "Indiranagar Care Clinic"}
              </p>
              <p className="text-[13px] text-muted truncate">
                {[city.trim() || "Bengaluru", stateName.trim()]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>

            {roleMode === "DOCTOR_ADMIN" && (
              <div className="rounded-2xl bg-workbench p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-ink truncate">
                    {doctorDisplayName.trim() || "Dr. Nitin Sharma"}
                  </p>
                  <p className="text-[12.5px] text-muted truncate">
                    {specialty.trim() || "General Medicine"}
                    {qualifications.trim() ? ` · ${qualifications.trim()}` : ""}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink shrink-0">
                  Room 1
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-[12.5px]">
              <div className="rounded-xl bg-workbench p-3 flex items-center gap-2 text-ink">
                <Clock className="h-3.5 w-3.5 text-brand shrink-0" />
                <span className="tabular-nums">15m · ₹500 slot</span>
              </div>
              <div className="rounded-xl bg-workbench p-3 flex items-center gap-2 text-ink">
                <ShieldCheck className="h-3.5 w-3.5 text-brand shrink-0" />
                <span>1-person slot lock</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Interactive 3-Step Form */}
        <div className="lg:col-span-7 order-1 lg:order-2">
          <form
            onSubmit={onSubmit}
            className="rounded-[24px] bg-surface border border-rule astryx-float-shadow p-6 sm:p-8 space-y-6"
          >
            {/* Progress Header */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {Array.from({ length: totalSteps }).map((_, idx) => {
                  const active = idx + 1 === displayStep;
                  const done = idx + 1 < displayStep;
                  return (
                    <span
                      key={idx}
                      className={`h-2 rounded-full transition-all duration-200 ${
                        active
                          ? "w-7 bg-brand"
                          : done
                            ? "w-4 bg-ink"
                            : "w-2 bg-recessed"
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-[12.5px] text-muted tabular-nums">
                Step {displayStep} of {totalSteps}
              </span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {step === 1 && (
                <motion.div
                  key="step-1"
                  initial={prefersReducedMotion ? false : { opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, x: -12 }}
                  transition={transitionSpring}
                  className="space-y-5"
                >
                  <div>
                    <h2 className="text-[20px] font-semibold text-ink">
                      Practice identity
                    </h2>
                    <p className="text-[13.5px] text-muted mt-0.5">
                      Choose your role and enter clinic details.
                    </p>
                  </div>

                  {/* Role Switcher */}
                  <div
                    role="radiogroup"
                    aria-label="Workspace role"
                    className="grid sm:grid-cols-2 gap-3"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={roleMode === "DOCTOR_ADMIN"}
                      onClick={() => setRoleMode("DOCTOR_ADMIN")}
                      className={`p-3.5 rounded-2xl border text-left transition-colors cliniq-control ${
                        roleMode === "DOCTOR_ADMIN"
                          ? "border-brand bg-ice/60"
                          : "border-rule bg-workbench hover:border-ink/25"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                        <Stethoscope className="h-4 w-4 text-brand" strokeWidth={1.75} />
                        <span>Doctor + Owner</span>
                      </div>
                      <p className="text-[12.5px] text-muted mt-1">
                        Consult patients and manage your clinic.
                      </p>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={roleMode === "ADMIN_ONLY"}
                      onClick={() => setRoleMode("ADMIN_ONLY")}
                      className={`p-3.5 rounded-2xl border text-left transition-colors cliniq-control ${
                        roleMode === "ADMIN_ONLY"
                          ? "border-brand bg-ice/60"
                          : "border-rule bg-workbench hover:border-ink/25"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                        <Building2 className="h-4 w-4 text-brand" strokeWidth={1.75} />
                        <span>Clinic Admin</span>
                      </div>
                      <p className="text-[12.5px] text-muted mt-1">
                        Set up the clinic and invite your doctors.
                      </p>
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2 space-y-1.5">
                      <label
                        htmlFor="clinic-name"
                        className="block text-[13px] font-medium text-ink"
                      >
                        Clinic name
                      </label>
                      <input
                        id="clinic-name"
                        name="organization"
                        autoComplete="organization"
                        required
                        value={clinicName}
                        onChange={(e) => setClinicName(e.target.value)}
                        placeholder="Indiranagar Care Clinic"
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:border-ink/40"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="clinic-city"
                        className="block text-[13px] font-medium text-ink"
                      >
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
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:border-ink/40"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="clinic-state"
                        className="block text-[13px] font-medium text-ink"
                      >
                        State <span className="text-muted">(optional)</span>
                      </label>
                      <input
                        id="clinic-state"
                        name="address-level1"
                        autoComplete="address-level1"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="Karnataka"
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:border-ink/40"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1.5">
                      <label
                        htmlFor="clinic-phone"
                        className="block text-[13px] font-medium text-ink"
                      >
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
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:border-ink/40 tabular-nums"
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step-2"
                  initial={prefersReducedMotion ? false : { opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, x: -12 }}
                  transition={transitionSpring}
                  className="space-y-5"
                >
                  <div>
                    <h2 className="text-[20px] font-semibold text-ink">
                      Clinician details
                    </h2>
                    <p className="text-[13.5px] text-muted mt-0.5">
                      Displayed on your booking profile and digital prescriptions.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-[13px] font-medium text-ink">
                      Primary specialty
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {SPECIALTY_PRESETS.map((item) => {
                        const selected = specialty === item;
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setSpecialty(item)}
                            className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium border transition-colors cliniq-control ${
                              selected
                                ? "bg-pill text-pill-ink border-pill"
                                : "bg-workbench text-ink border-rule hover:border-ink/30"
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="doc-name"
                        className="block text-[13px] font-medium text-ink"
                      >
                        Doctor display name
                      </label>
                      <input
                        id="doc-name"
                        required
                        value={doctorDisplayName}
                        onChange={(e) => setDoctorDisplayName(e.target.value)}
                        placeholder="Dr. Nitin Sharma"
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:border-ink/40"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="doc-specialty"
                        className="block text-[13px] font-medium text-ink"
                      >
                        Or type custom specialty
                      </label>
                      <input
                        id="doc-specialty"
                        required
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink focus:border-ink/40"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="doc-qual"
                        className="block text-[13px] font-medium text-ink"
                      >
                        Qualifications
                      </label>
                      <input
                        id="doc-qual"
                        value={qualifications}
                        onChange={(e) => setQualifications(e.target.value)}
                        placeholder="MBBS, MD"
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:border-ink/40"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="doc-reg"
                        className="block text-[13px] font-medium text-ink"
                      >
                        Medical Reg. No. <span className="text-muted">(for Rx)</span>
                      </label>
                      <input
                        id="doc-reg"
                        value={registrationNumber}
                        onChange={(e) => setRegistrationNumber(e.target.value)}
                        placeholder="KMC-84921"
                        className="w-full h-11 px-3.5 rounded-xl border border-rule bg-workbench text-[14px] text-ink placeholder:text-muted focus:border-ink/40"
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step-3"
                  initial={prefersReducedMotion ? false : { opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, x: -12 }}
                  transition={transitionSpring}
                  className="space-y-5"
                >
                  <div>
                    <h2 className="text-[20px] font-semibold text-ink">
                      Ready to launch
                    </h2>
                    <p className="text-[13.5px] text-muted mt-0.5">
                      Everything is encrypted and backed by strict slot locking.
                    </p>
                  </div>

                  <div className="rounded-2xl bg-workbench border border-rule divide-y divide-rule text-[13.5px]">
                    <div className="px-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-muted">Clinic</span>
                      <span className="font-medium text-ink text-right">
                        {clinicName} ({city})
                      </span>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-muted">Public link</span>
                      <span className="font-mono text-ink text-right truncate">
                        /c/{activeSlugInfo?.slug || liveSlug}
                      </span>
                    </div>
                    {roleMode === "DOCTOR_ADMIN" && (
                      <div className="px-4 py-3 flex items-center justify-between gap-4">
                        <span className="text-muted">Doctor</span>
                        <span className="font-medium text-ink text-right">
                          {doctorDisplayName} · {specialty}
                        </span>
                      </div>
                    )}
                    <div className="px-4 py-3 flex items-center justify-between gap-4">
                      <span className="text-muted">Plan</span>
                      <span className="font-medium text-ink text-right">
                        {selectedPlan === "pro"
                          ? `Cliniq Pro (${billingCycle} preference)`
                          : "7-day limited trial"}
                      </span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <p
                role="alert"
                aria-live="polite"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-ink"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep(
                      step === 3 && roleMode === "ADMIN_ONLY" ? 1 : ((step - 1) as 1 | 2)
                    );
                  }}
                  className="h-11 px-5 rounded-full bg-secondary-pill text-ink text-[13.5px] font-medium hover:opacity-85 inline-flex items-center gap-1.5 cliniq-control"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                  <span>Back</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="h-11 px-7 rounded-full bg-pill text-pill-ink text-[14px] font-medium hover:opacity-90 disabled:opacity-65 inline-flex items-center justify-center gap-2 cliniq-control"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : step === 3 ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? "Launching..."
                    : step === 3
                      ? "Launch clinic workspace"
                      : "Continue"}
                </span>
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
