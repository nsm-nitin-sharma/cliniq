"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  Activity,
  CalendarClock,
  ExternalLink,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  PatientsDirectoryView,
  ScheduleServicesView,
  TeamManagementView,
  WalletPlanExportView,
} from "@/components/doctor/ClinicOperationsViews";
import {
  ClinicalFlowWave,
  DotNumber,
} from "@/components/doctor/ClinicalVisuals";
import { ConsultationWorkspace } from "@/components/doctor/ConsultationWorkspace";
import { VoiceOrb } from "@/components/doctor/VoiceOrb";
import type {
  DashboardSectionKey,
  DoctorWorkspaceBootstrap,
  PatientEhrBundle,
  PatientSummaryDTO,
  PrescriptionItemDTO,
  QueueItemDTO,
  VoiceStagedActionPayload,
} from "@/lib/doctor-types";

interface DoctorDashboardClientProps {
  initialWorkspace: DoctorWorkspaceBootstrap;
  initialEhr: PatientEhrBundle | null;
}

const CLINICAL_NAV: Array<{
  key: DashboardSectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { key: "consult", label: "Consult room", icon: Activity },
  { key: "patients", label: "Patients & EHR", icon: Users },
  { key: "schedule", label: "Schedule & slots", icon: CalendarClock },
];

const PRACTICE_NAV: Array<{
  key: DashboardSectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { key: "team", label: "Team & desk", icon: ShieldCheck },
  { key: "wallet", label: "Wallet & plan", icon: Wallet },
  { key: "tv", label: "Waiting room TV", icon: Monitor },
];

const ALL_NAV = [...CLINICAL_NAV, ...PRACTICE_NAV];

function computeFollowUpIso(daysFromNow: number): string {
  const target = new Date();
  target.setDate(target.getDate() + daysFromNow);
  return target.toISOString().slice(0, 10);
}

export function DoctorDashboardClient({
  initialWorkspace,
  initialEhr,
}: DoctorDashboardClientProps) {
  const [workspace, setWorkspace] =
    useState<DoctorWorkspaceBootstrap>(initialWorkspace);
  const [section, setSection] = useState<DashboardSectionKey>("consult");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [spotlightQuery, setSpotlightQuery] = useState("");
  const [spotlightResults, setSpotlightResults] = useState<PatientSummaryDTO[]>(
    []
  );

  const [queue, setQueue] = useState<QueueItemDTO[]>(initialWorkspace.queue);
  const [completedQueue, setCompletedQueue] = useState<QueueItemDTO[]>(
    initialWorkspace.completedQueue
  );
  const [activeAppointmentId, setActiveAppointmentId] = useState<string | null>(
    () =>
      initialWorkspace.queue.find((q) => q.status === "IN_CONSULTATION")?.id ??
      null
  );
  const [activeEhr, setActiveEhr] = useState<PatientEhrBundle | null>(
    initialEhr
  );
  const [loadingEhr, setLoadingEhr] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showUpgradeBanner, setShowUpgradeBanner] = useState(false);

  const initialEnc = activeAppointmentId
    ? initialEhr?.encounters.find(
        (e) => e.appointmentId === activeAppointmentId
      )
    : initialEhr?.encounters[0];

  const [chiefComplaint, setChiefComplaint] = useState(
    () => initialEnc?.chiefComplaint ?? ""
  );
  const [subjectiveNotes, setSubjectiveNotes] = useState(
    () => initialEnc?.subjectiveNotes ?? ""
  );
  const [assessment, setAssessment] = useState(
    () => initialEnc?.assessment ?? ""
  );
  const [planNotes, setPlanNotes] = useState(() => initialEnc?.plan ?? "");
  const [followUpDate, setFollowUpDate] = useState(
    () => initialEnc?.followUpDate ?? ""
  );
  const [rxDraftItems, setRxDraftItems] = useState<PrescriptionItemDTO[]>(
    () => initialEnc?.prescriptions[0]?.items ?? []
  );
  const [vitalsDraft, setVitalsDraft] = useState(() => {
    const v = initialEnc?.vitals[0];
    return {
      bpSystolic: v?.bpSystolic ? String(v.bpSystolic) : "",
      bpDiastolic: v?.bpDiastolic ? String(v.bpDiastolic) : "",
      pulseBpm: v?.pulseBpm ? String(v.pulseBpm) : "",
      spo2Pct: v?.spo2Pct ? String(v.spo2Pct) : "",
      tempCelsius: v?.tempCelsius ? String(v.tempCelsius) : "",
      weightKg: v?.weightKg ? String(v.weightKg) : "",
      bloodSugarMgDl: v?.bloodSugarMgDl ? String(v.bloodSugarMgDl) : "",
    };
  });

  const ehrCacheRef = useRef<Map<string, PatientEhrBundle>>(new Map());
  useEffect(() => {
    if (initialEhr) {
      ehrCacheRef.current.set(initialEhr.patient.id, initialEhr);
    }
  }, [initialEhr]);

  const undoSnapshotRef = useRef<
    Map<
      string,
      {
        rxDraftItems: PrescriptionItemDTO[];
        vitalsDraft: typeof vitalsDraft;
        chiefComplaint: string;
        subjectiveNotes: string;
        assessment: string;
        planNotes: string;
        followUpDate: string;
      }
    >
  >(new Map());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setDarkMode(document.documentElement.classList.contains("dark"));
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (!inInput && e.key === "[") {
        setSidebarCollapsed((v) => !v);
      } else if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/doctor/patients?q=${encodeURIComponent(spotlightQuery)}&limit=8`,
          { signal: ctrl.signal }
        );
        if (res.ok) {
          const json = (await res.json()) as { items: PatientSummaryDTO[] };
          setSpotlightResults(json.items);
        }
      } catch {
        // ignore abort
      }
    }, 90);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [searchOpen, spotlightQuery]);

  const hydrateDraftFromEhr = useCallback(
    (bundle: PatientEhrBundle | null, targetApptId: string | null) => {
      if (!bundle) {
        setChiefComplaint("");
        setSubjectiveNotes("");
        setAssessment("");
        setPlanNotes("");
        setFollowUpDate("");
        setRxDraftItems([]);
        setVitalsDraft({
          bpSystolic: "",
          bpDiastolic: "",
          pulseBpm: "",
          spo2Pct: "",
          tempCelsius: "",
          weightKg: "",
          bloodSugarMgDl: "",
        });
        return;
      }

      const matchedEnc = targetApptId
        ? bundle.encounters.find((e) => e.appointmentId === targetApptId)
        : bundle.encounters[0];

      setChiefComplaint(matchedEnc?.chiefComplaint ?? "");
      setSubjectiveNotes(matchedEnc?.subjectiveNotes ?? "");
      setAssessment(matchedEnc?.assessment ?? "");
      setPlanNotes(matchedEnc?.plan ?? "");
      setFollowUpDate(matchedEnc?.followUpDate ?? "");

      const existingRx = matchedEnc?.prescriptions[0]?.items;
      setRxDraftItems(existingRx ? [...existingRx] : []);

      const v = matchedEnc?.vitals[0];
      setVitalsDraft({
        bpSystolic: v?.bpSystolic ? String(v.bpSystolic) : "",
        bpDiastolic: v?.bpDiastolic ? String(v.bpDiastolic) : "",
        pulseBpm: v?.pulseBpm ? String(v.pulseBpm) : "",
        spo2Pct: v?.spo2Pct ? String(v.spo2Pct) : "",
        tempCelsius: v?.tempCelsius ? String(v.tempCelsius) : "",
        weightKg: v?.weightKg ? String(v.weightKg) : "",
        bloodSugarMgDl: v?.bloodSugarMgDl ? String(v.bloodSugarMgDl) : "",
      });
    },
    []
  );

  useEffect(() => {
    const waiting = queue.filter((q) => q.id !== activeAppointmentId);
    for (const item of waiting.slice(0, 2)) {
      if (ehrCacheRef.current.has(item.clinicPatientId)) continue;
      void fetch(`/api/doctor/patients/${item.clinicPatientId}/ehr`)
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { ehr?: PatientEhrBundle } | null) => {
          if (json?.ehr) {
            ehrCacheRef.current.set(item.clinicPatientId, json.ehr);
          }
        })
        .catch(() => {});
    }
  }, [queue, activeAppointmentId]);

  const applyThemeMode = useCallback((mode?: "dark" | "light") => {
    setDarkMode((curr) => {
      const next = mode ? mode === "dark" : !curr;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem("cliniq-theme", next ? "dark" : "light");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const openPatientEhr = useCallback(
    async (clinicPatientId: string, apptId: string | null = null) => {
      const cached = ehrCacheRef.current.get(clinicPatientId);
      if (cached) {
        setActiveEhr(cached);
        hydrateDraftFromEhr(cached, apptId);
        setSection("consult");
      } else {
        setLoadingEhr(true);
      }

      try {
        const res = await fetch(`/api/doctor/patients/${clinicPatientId}/ehr`);
        if (res.ok) {
          const json = (await res.json()) as { ehr?: PatientEhrBundle };
          if (json.ehr) {
            ehrCacheRef.current.set(clinicPatientId, json.ehr);
            setActiveEhr(json.ehr);
            hydrateDraftFromEhr(json.ehr, apptId);
            setSection("consult");
          }
        }
      } finally {
        setLoadingEhr(false);
      }
    },
    [hydrateDraftFromEhr]
  );

  const handleQueueAction = useCallback(
    async (
      action: "START" | "NEXT" | "PREVIOUS" | "COMPLETE",
      appointmentId?: string
    ) => {
      const res = await fetch("/api/doctor/queue/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          appointmentId,
          date: workspace.queueDate,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        activeAppointmentId?: string | null;
        queue?: QueueItemDTO[];
        completedQueue?: QueueItemDTO[];
        ehr?: PatientEhrBundle | null;
      };
      if (!res.ok || !json.ok) {
        showToast(json.error ?? "Unable to update queue.");
        return;
      }

      if (json.queue) setQueue(json.queue);
      if (json.completedQueue) setCompletedQueue(json.completedQueue);
      setActiveAppointmentId(json.activeAppointmentId ?? null);

      if (json.ehr) {
        ehrCacheRef.current.set(json.ehr.patient.id, json.ehr);
        setActiveEhr(json.ehr);
        hydrateDraftFromEhr(json.ehr, json.activeAppointmentId ?? null);
      } else {
        setActiveEhr(null);
        hydrateDraftFromEhr(null, null);
      }

      const activeRow = json.queue?.find(
        (q) => q.id === json.activeAppointmentId
      );
      showToast(
        activeRow
          ? `Now serving ${activeRow.patientName} · Waiting room TV synced`
          : action === "COMPLETE"
            ? "Consultation completed · TV updated"
            : "Queue finished cleanly"
      );
    },
    [hydrateDraftFromEhr, showToast, workspace.queueDate]
  );

  const handleQuickCreatePatient = useCallback(
    async (payload: {
      fullName: string;
      phone: string;
      email?: string;
      address?: string;
      sex?: string;
      bloodGroup?: string;
      allergies?: string[];
    }) => {
      const res = await fetch("/api/doctor/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        ehr?: PatientEhrBundle;
      };
      if (!res.ok || !json.ok || !json.ehr) {
        showToast(json.error ?? "Unable to create patient chart.");
        return;
      }
      ehrCacheRef.current.set(json.ehr.patient.id, json.ehr);
      setActiveAppointmentId(null);
      setActiveEhr(json.ehr);
      hydrateDraftFromEhr(json.ehr, null);
      setSection("consult");
      showToast(`Opened chart for ${json.ehr.patient.fullName}`);
    },
    [hydrateDraftFromEhr, showToast]
  );

  const handleQueueWalkIn = useCallback(
    async (payload: {
      serviceId?: string;
      patientName: string;
      patientPhone: string;
      durationMinutes: number;
    }) => {
      if (!workspace.doctor?.id) {
        return { ok: false, error: "No assigned doctor profile found." };
      }
      const startsAt = new Date(Date.now() + 60_000);
      const endsAt = new Date(
        startsAt.getTime() + payload.durationMinutes * 60_000
      );
      const res = await fetch("/api/staff/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctorId: workspace.doctor.id,
          serviceId: payload.serviceId,
          patientName: payload.patientName,
          patientPhone: payload.patientPhone,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        tokenLabel?: string;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error ?? "Walk-in booking failed." };
      }

      const wsRes = await fetch(
        `/api/doctor/workspace?date=${encodeURIComponent(workspace.queueDate)}`
      );
      if (wsRes.ok) {
        const wsJson = (await wsRes.json()) as {
          workspace?: DoctorWorkspaceBootstrap;
        };
        if (wsJson.workspace) {
          setWorkspace(wsJson.workspace);
          setQueue(wsJson.workspace.queue);
          setCompletedQueue(wsJson.workspace.completedQueue);
        }
      }
      showToast(`Walk-in ${json.tokenLabel ?? ""} queued & TV synced`);
      return { ok: true };
    },
    [showToast, workspace.doctor, workspace.queueDate]
  );

  const handleSaveChart = useCallback(async () => {
    if (!activeEhr) return;
    const activeEnc = activeAppointmentId
      ? activeEhr.encounters.find((e) => e.appointmentId === activeAppointmentId)
      : activeEhr.encounters[0];

    const numOrUndef = (v: string) =>
      v.trim() === "" || Number.isNaN(Number(v)) ? undefined : Number(v);

    const res = await fetch(
      `/api/doctor/patients/${activeEhr.patient.id}/ehr`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          encounter: {
            encounterId: activeEnc?.id ?? null,
            appointmentId: activeAppointmentId,
            chiefComplaint,
            subjectiveNotes,
            assessment,
            plan: planNotes,
            followUpDate: followUpDate || null,
          },
          vitals: {
            encounterId: activeEnc?.id ?? null,
            bpSystolic: numOrUndef(vitalsDraft.bpSystolic),
            bpDiastolic: numOrUndef(vitalsDraft.bpDiastolic),
            pulseBpm: numOrUndef(vitalsDraft.pulseBpm),
            spo2Pct: numOrUndef(vitalsDraft.spo2Pct),
            tempCelsius: numOrUndef(vitalsDraft.tempCelsius),
            weightKg: numOrUndef(vitalsDraft.weightKg),
            bloodSugarMgDl: numOrUndef(vitalsDraft.bloodSugarMgDl),
          },
        }),
      }
    );

    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      ehr?: PatientEhrBundle;
    };
    if (!res.ok || !json.ok || !json.ehr) {
      showToast(json.error ?? "Unable to save chart.");
      return;
    }
    ehrCacheRef.current.set(json.ehr.patient.id, json.ehr);
    setActiveEhr(json.ehr);
    showToast("Encrypted EHR saved.");
  }, [
    activeAppointmentId,
    activeEhr,
    assessment,
    chiefComplaint,
    followUpDate,
    planNotes,
    showToast,
    subjectiveNotes,
    vitalsDraft,
  ]);

  const handleSavePrescription = useCallback(
    async (notes: string) => {
      if (!activeEhr) return { ok: false, error: "No open patient." };
      const cleanItems = rxDraftItems.filter(
        (i) => i.medicineName.trim().length > 0
      );
      if (cleanItems.length === 0) {
        return { ok: false, error: "Add at least one medicine." };
      }
      const activeEnc = activeAppointmentId
        ? activeEhr.encounters.find(
            (e) => e.appointmentId === activeAppointmentId
          )
        : activeEhr.encounters[0];

      const res = await fetch("/api/doctor/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicPatientId: activeEhr.patient.id,
          encounterId: activeEnc?.id ?? null,
          appointmentId: activeAppointmentId,
          notes: notes.trim() || null,
          items: cleanItems.map((i) => ({
            medicineName: i.medicineName.trim(),
            dosage: i.dosage.trim() || "500 mg",
            previousDosage: i.previousDosage ?? null,
            frequency: i.frequency.trim() || "Once daily",
            timing: i.timing ?? null,
            durationDays: i.durationDays ?? 5,
            instructions: i.instructions ?? null,
          })),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        prescription?: { id: string };
        ehr?: PatientEhrBundle;
      };
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error ?? "Failed to sign Rx." };
      }
      if (json.ehr) {
        ehrCacheRef.current.set(json.ehr.patient.id, json.ehr);
        setActiveEhr(json.ehr);
      }
      return { ok: true, prescriptionId: json.prescription?.id };
    },
    [activeAppointmentId, activeEhr, rxDraftItems]
  );

  const handleEmailPrescription = useCallback(
    async (prescriptionId: string, email?: string) => {
      const res = await fetch(
        `/api/doctor/prescriptions/${prescriptionId}/email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(email ? { recipientEmail: email } : {}),
        }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        queuedLocally?: boolean;
        mailtoUrl?: string;
      };
      if (!res.ok || !json.ok) {
        showToast(json.error ?? "Unable to email prescription.");
        return;
      }
      if (json.queuedLocally && json.mailtoUrl) {
        showToast("Rx logged — opening mail composer.");
        window.open(json.mailtoUrl, "_blank", "noopener,noreferrer");
      } else {
        showToast("Prescription emailed to patient.");
      }
    },
    [showToast]
  );

  const handleUpdatePatientMeta = useCallback(
    async (payload: {
      email?: string;
      phone?: string;
      address?: string;
      emergencyContact?: string;
      allergies?: string[];
    }) => {
      if (!activeEhr) return;
      const res = await fetch(
        `/api/doctor/patients/${activeEhr.patient.id}/ehr`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ patient: payload }),
        }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        ehr?: PatientEhrBundle;
      };
      if (!res.ok || !json.ok || !json.ehr) {
        showToast(json.error ?? "Unable to update patient info.");
        return;
      }
      ehrCacheRef.current.set(json.ehr.patient.id, json.ehr);
      setActiveEhr(json.ehr);
      showToast("Patient info encrypted and saved.");
    },
    [activeEhr, showToast]
  );

  const handleVoiceExecute = useCallback(
    async (action: VoiceStagedActionPayload, transcript: string) => {
      if (action.kind === "NAVIGATE_VIEW") {
        setSection(action.section);
        showToast(`Switched to ${action.section}`);
        return { ok: true };
      }

      if (action.kind === "TOGGLE_THEME") {
        applyThemeMode(action.mode);
        showToast(action.summary);
        return { ok: true };
      }

      if (action.kind === "QUEUE_ACTION") {
        await handleQueueAction(action.action);
        return { ok: true };
      }

      if (action.kind === "OPEN_PATIENT_BY_NAME") {
        const res = await fetch(
          `/api/doctor/patients?q=${encodeURIComponent(action.patientQuery)}&limit=5`
        );
        const json = (await res.json()) as {
          items?: Array<{ id: string; fullName: string }>;
        };
        const match = json.items?.[0];
        if (!match) {
          showToast(`No patient matched “${action.patientQuery}”`);
          return { ok: false };
        }
        await openPatientEhr(match.id);
        return { ok: true };
      }

      const preEditSnapshot = {
        rxDraftItems: [...rxDraftItems],
        vitalsDraft: { ...vitalsDraft },
        chiefComplaint,
        subjectiveNotes,
        assessment,
        planNotes,
        followUpDate,
      };

      if (action.kind === "UPDATE_MEDICATION_DOSAGE") {
        setRxDraftItems((prev) => {
          const idx = prev.findIndex((i) =>
            i.medicineName
              .toLowerCase()
              .includes(action.medicineName.toLowerCase())
          );
          if (idx >= 0) {
            return prev.map((item, i) =>
              i === idx
                ? {
                    ...item,
                    previousDosage: item.dosage || action.previousDosage,
                    dosage: action.newDosage,
                  }
                : item
            );
          }
          return [
            ...prev,
            {
              medicineName: action.medicineName,
              previousDosage: action.previousDosage,
              dosage: action.newDosage,
              frequency: action.frequency ?? "Once daily",
              timing: "After food",
              durationDays: action.durationDays ?? 30,
            },
          ];
        });
      } else if (action.kind === "ADD_PRESCRIPTION_ITEM") {
        setRxDraftItems((prev) => [...prev, action.item]);
      } else if (action.kind === "UPDATE_VITALS") {
        setVitalsDraft((d) => ({
          bpSystolic: action.bpSystolic ? String(action.bpSystolic) : d.bpSystolic,
          bpDiastolic: action.bpDiastolic
            ? String(action.bpDiastolic)
            : d.bpDiastolic,
          pulseBpm: action.pulseBpm ? String(action.pulseBpm) : d.pulseBpm,
          spo2Pct: action.spo2Pct ? String(action.spo2Pct) : d.spo2Pct,
          tempCelsius: action.tempCelsius
            ? String(action.tempCelsius)
            : d.tempCelsius,
          weightKg: action.weightKg ? String(action.weightKg) : d.weightKg,
          bloodSugarMgDl: action.bloodSugarMgDl
            ? String(action.bloodSugarMgDl)
            : d.bloodSugarMgDl,
        }));
      } else if (action.kind === "APPEND_CLINICAL_NOTE") {
        if (action.target === "chiefComplaint") {
          setChiefComplaint(action.text);
        } else if (action.target === "subjectiveNotes") {
          setSubjectiveNotes((s) =>
            s ? `${s}\n${action.text}` : action.text
          );
        } else if (action.target === "assessment") {
          setAssessment((s) => (s ? `${s}\n${action.text}` : action.text));
        } else {
          setPlanNotes((s) => (s ? `${s}\n${action.text}` : action.text));
          if (action.followUpDays) {
            setFollowUpDate(computeFollowUpIso(action.followUpDays));
          }
        }
      }

      const activeEncId = activeAppointmentId
        ? activeEhr?.encounters.find(
            (e) => e.appointmentId === activeAppointmentId
          )?.id ?? null
        : activeEhr?.encounters[0]?.id ?? null;

      let loggedId: string | undefined;
      try {
        const logRes = await fetch("/api/doctor/voice/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope: action.scope,
            transcript,
            encounterId: activeEncId,
            executionStatus: "CONFIRMED",
            allergyCheckPassed: true,
            stagedAction: action,
          }),
        });
        if (logRes.ok) {
          const logJson = (await logRes.json()) as { log?: { id: string } };
          loggedId = logJson.log?.id;
          if (loggedId) {
            undoSnapshotRef.current.set(loggedId, preEditSnapshot);
          }
        }
      } catch {
        // non-fatal log error
      }

      showToast(action.summary);
      return { ok: true, logId: loggedId };
    },
    [
      activeAppointmentId,
      activeEhr?.encounters,
      applyThemeMode,
      assessment,
      chiefComplaint,
      followUpDate,
      handleQueueAction,
      openPatientEhr,
      planNotes,
      rxDraftItems,
      showToast,
      subjectiveNotes,
      vitalsDraft,
    ]
  );

  const handleUndoVoice = useCallback(
    async (logId: string) => {
      const snap = undoSnapshotRef.current.get(logId);
      if (snap) {
        setRxDraftItems(snap.rxDraftItems);
        setVitalsDraft(snap.vitalsDraft);
        setChiefComplaint(snap.chiefComplaint);
        setSubjectiveNotes(snap.subjectiveNotes);
        setAssessment(snap.assessment);
        setPlanNotes(snap.planNotes);
        setFollowUpDate(snap.followUpDate);
        undoSnapshotRef.current.delete(logId);
      }
      await fetch("/api/doctor/voice/log", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logId, executionStatus: "UNDONE" }),
      }).catch(() => {});
      showToast("Voice change undone.");
    },
    [showToast]
  );

  const activeAppt = queue.find((q) => q.id === activeAppointmentId) ?? null;
  const upNext = queue.filter((q) => q.id !== activeAppointmentId).slice(0, 4);
  const railWidthPx = sidebarCollapsed ? 80 : 244;
  const [formattedToday] = useState(() =>
    new Date().toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    })
  );
  const reducedMotion = useReducedMotion();

  const renderNavGroup = (label: string, items: typeof CLINICAL_NAV) => (
    <div className="flex flex-col gap-1">
      {!sidebarCollapsed && (
        <span className="px-3 pt-2 pb-1 text-[11px] font-semibold text-muted/80">
          {label}
        </span>
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const active = section === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => setSection(item.key)}
            title={sidebarCollapsed ? item.label : undefined}
            aria-current={active ? "page" : undefined}
            className={`relative h-9.5 rounded-full px-3 flex items-center gap-2.5 text-[13px] font-medium transition-colors ${
              active ? "text-surface" : "text-muted hover:text-ink hover:bg-recessed/70"
            } ${sidebarCollapsed ? "justify-center px-0" : ""}`}
          >
            {active && (
              <motion.span
                layoutId="railActivePill"
                transition={
                  reducedMotion
                    ? { duration: 0.05 }
                    : { type: "spring", stiffness: 420, damping: 34 }
                }
                className="absolute inset-0 rounded-full bg-ink cliniq-pill-shadow"
              />
            )}
            <Icon
              className={`relative z-10 h-4 w-4 shrink-0 ${
                active ? "text-brand-soft" : ""
              }`}
              strokeWidth={1.8}
            />
            {!sidebarCollapsed && (
              <span className="relative z-10 truncate">{item.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen cliniq-mesh-ivory text-ink flex">
      {/* FLOATING TRANSLUCENT GLASS NAVIGATION RAIL */}
      <div className="hidden md:flex shrink-0 p-3 pr-0 print:hidden">
        <aside
          aria-label="Doctor workspace navigation"
          className={`cliniq-glass-rail rounded-3xl flex flex-col sticky top-3 h-[calc(100vh-24px)] overflow-hidden ${
            sidebarCollapsed ? "w-[68px]" : "w-[232px]"
          }`}
        >
          <div className="h-14 px-3.5 flex items-center justify-between gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 min-w-0"
              title="Cliniq home"
            >
              <Image
                src="/brand/cliniq-logo.png"
                alt="Cliniq"
                width={26}
                height={26}
                className="h-6.5 w-6.5 object-contain shrink-0"
              />
              {!sidebarCollapsed && (
                <span className="cliniq-heading-face text-[15px] text-ink truncate">
                  {workspace.clinic.name}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title="Toggle sidebar ([)"
              className="h-7.5 w-7.5 rounded-full text-muted hover:text-ink hover:bg-recessed inline-flex items-center justify-center shrink-0 transition-colors"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftClose className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <nav className="flex-1 px-2.5 py-2 flex flex-col gap-3">
            {renderNavGroup("Clinical", CLINICAL_NAV)}
            {renderNavGroup("Practice", PRACTICE_NAV)}
          </nav>

          <div className="p-3 border-t border-rule flex flex-col gap-2.5">
            {!sidebarCollapsed && workspace.doctor && (
              <div className="px-2 py-1">
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-ok shrink-0" />
                  <p className="text-[12.5px] font-semibold text-ink truncate">
                    {workspace.doctor.displayName}
                  </p>
                </div>
                <p className="text-[11px] text-muted truncate pl-3">
                  {workspace.doctor.specialty}
                </p>
              </div>
            )}

            <div
              className={`flex items-center gap-1.5 ${
                sidebarCollapsed ? "flex-col" : "justify-between"
              }`}
            >
              <button
                type="button"
                onClick={() => applyThemeMode()}
                aria-label="Toggle color theme"
                className="h-8.5 w-8.5 rounded-full bg-recessed hover:bg-ice border border-rule text-ink inline-flex items-center justify-center transition-colors"
              >
                {darkMode ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => signOut({ redirectTo: "/" })}
                title="Sign out"
                className={`h-8.5 rounded-full bg-recessed hover:bg-ice border border-rule text-ink text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                  sidebarCollapsed ? "w-8.5 px-0" : "flex-1 px-3"
                }`}
              >
                <LogOut className="h-3.5 w-3.5" />
                {!sidebarCollapsed && <span>Sign out</span>}
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* MOBILE DRAWER */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex print:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 cliniq-scrim"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.nav
              initial={reducedMotion ? { opacity: 0 } : { x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { x: -24, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="relative z-10 w-64 bg-surface border-r border-rule h-full p-4 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-rule mb-2">
                <span className="cliniq-heading-face text-[16px] text-ink">
                  {workspace.clinic.name}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-8 w-8 rounded-full bg-recessed inline-flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {ALL_NAV.map((item) => {
                const Icon = item.icon;
                const active = section === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSection(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`h-10 rounded-full px-3.5 flex items-center gap-3 text-[13.5px] font-medium ${
                      active ? "bg-ink text-surface" : "text-ink hover:bg-recessed"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <div className="mt-auto pt-3 border-t border-rule flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => applyThemeMode()}
                  className="h-9 px-3 rounded-full bg-recessed text-[12.5px] font-medium inline-flex items-center gap-2"
                >
                  {darkMode ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                  <span>{darkMode ? "Light" : "Dark"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => signOut({ redirectTo: "/" })}
                  className="h-9 px-3 rounded-full bg-recessed text-[12.5px] font-medium inline-flex items-center gap-1.5"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>

      {/* RIGHT WORKSPACE STUDIO CANVAS */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Airy Inset Top Command Strip */}
        <header className="px-4 sm:px-6 lg:px-8 pt-4 pb-1 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden h-9 w-9 rounded-full bg-surface border border-rule inline-flex items-center justify-center text-ink"
            >
              <Menu className="h-4 w-4" />
            </button>

            <span className="px-3.5 py-1.5 rounded-full bg-surface/85 border border-rule text-[12.5px] font-medium text-ink tabular-nums truncate">
              {formattedToday}
            </span>

            {activeAppt && (
              <button
                type="button"
                onClick={() => setSection("consult")}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-ok/15 text-ink text-[12.5px] font-medium hover:bg-ok/25 transition-colors"
              >
                <span className="h-2 w-2 rounded-full bg-ok" />
                <span>
                  {activeAppt.tokenLabel ?? "Serving"} · {activeAppt.patientName}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="h-10 px-4 sm:w-72 md:w-80 lg:w-96 justify-between rounded-full bg-surface hover:bg-ice active:scale-95 disabled:opacity-45 border border-rule text-[12.5px] text-muted hover:text-ink inline-flex items-center gap-3 transition-colors"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline truncate">
                  Search patients by name or phone…
                </span>
              </span>
              <kbd className="hidden md:inline text-[10.5px] px-2 py-0.5 rounded bg-recessed text-muted tabular-nums shrink-0">
                ⌘K
              </kbd>
            </button>

            {workspace.entitlements.planTier === "TRIAL" && (
              <button
                type="button"
                onClick={() => setShowUpgradeBanner((v) => !v)}
                className="h-9.5 px-3.5 rounded-full bg-ink text-surface text-[12px] font-medium inline-flex items-center gap-1.5 tabular-nums hover:opacity-90 transition-opacity"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand-soft" />
                <span>
                  {workspace.entitlements.daysLeftInTrial}d trial · Pro
                </span>
              </button>
            )}
          </div>
        </header>

        <AnimatePresence>
          {showUpgradeBanner && (
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              className="mx-4 sm:mx-6 lg:mx-8 mt-3 cliniq-bento-ice px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] print:hidden"
            >
              <span className="text-ink">
                <strong>Cliniq Pro</strong> adds live Niko voice execution,
                Waiting Room TV streams, Direct Email Rx, and Full Clinic Export.
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href="/#pricing"
                  className="h-8 px-4 rounded-full bg-brand text-white text-[12px] font-medium inline-flex items-center"
                >
                  View Pro plans
                </Link>
                <button
                  type="button"
                  onClick={() => setShowUpgradeBanner(false)}
                  className="h-8 w-8 rounded-full bg-surface text-muted hover:text-ink inline-flex items-center justify-center"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 flex flex-col pb-32">
          {section === "consult" && (
            <ConsultationWorkspace
              clinicName={workspace.clinic.name}
              clinicSlug={workspace.clinic.slug}
              doctorName={
                workspace.doctor?.displayName ??
                workspace.actor.name ??
                "Doctor"
              }
              doctorCredentials={workspace.doctor?.qualifications ?? null}
              doctorRegNo={workspace.doctor?.registrationNumber ?? null}
              rxHeaderText={workspace.clinic.rxHeaderText}
              rxFooterText={workspace.clinic.rxFooterText}
              queue={queue}
              completedQueue={completedQueue}
              services={workspace.services}
              weeklySchedules={workspace.weeklySchedules}
              wallet={workspace.wallet}
              activeEhr={activeEhr}
              activeAppointmentId={activeAppointmentId}
              loadingEhr={loadingEhr}
              emailRxEntitled={workspace.entitlements.features.DIRECT_EMAIL_RX}
              tvEntitled={workspace.entitlements.features.WAITING_ROOM_TV}
              chiefComplaint={chiefComplaint}
              setChiefComplaint={setChiefComplaint}
              subjectiveNotes={subjectiveNotes}
              setSubjectiveNotes={setSubjectiveNotes}
              assessment={assessment}
              setAssessment={setAssessment}
              planNotes={planNotes}
              setPlanNotes={setPlanNotes}
              followUpDate={followUpDate}
              setFollowUpDate={setFollowUpDate}
              rxDraftItems={rxDraftItems}
              setRxDraftItems={setRxDraftItems}
              vitalsDraft={vitalsDraft}
              setVitalsDraft={setVitalsDraft}
              onQueueAction={handleQueueAction}
              onOpenPatientEhr={(id) => openPatientEhr(id, null)}
              onCloseChartToOverview={() => setActiveEhr(null)}
              onQuickCreatePatient={handleQuickCreatePatient}
              onQueueWalkIn={handleQueueWalkIn}
              onSaveChart={handleSaveChart}
              onSavePrescription={handleSavePrescription}
              onEmailPrescription={handleEmailPrescription}
              onUpdatePatientMeta={handleUpdatePatientMeta}
              onNavigateSchedule={() => setSection("schedule")}
              onNavigateWallet={() => setSection("wallet")}
              onUpgradeRequest={() => setShowUpgradeBanner(true)}
            />
          )}

          {section === "patients" && (
            <PatientsDirectoryView
              onOpenPatientEhr={(id) => void openPatientEhr(id, null)}
              onRegisterNewPatient={handleQuickCreatePatient}
            />
          )}

          {section === "schedule" && (
            <ScheduleServicesView
              workspace={workspace}
              onWorkspaceUpdate={(partial) =>
                setWorkspace((prev) => ({ ...prev, ...partial }))
              }
            />
          )}

          {section === "team" && (
            <TeamManagementView
              team={workspace.team}
              invitations={workspace.invitations}
              entitlements={workspace.entitlements}
              isAdmin={workspace.actor.role === "CLINIC_ADMIN"}
            />
          )}

          {section === "wallet" && (
            <WalletPlanExportView
              wallet={workspace.wallet}
              entitlements={workspace.entitlements}
              isAdmin={workspace.actor.role === "CLINIC_ADMIN"}
              onUpgradePro={() => setShowUpgradeBanner(true)}
            />
          )}

          {section === "tv" && (
            <div className="p-4 sm:p-6 lg:px-8 flex flex-col gap-6 max-w-[1440px] w-full mx-auto">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-brand flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-ok" />
                    <span>Reception screen · Real-time SSE</span>
                  </p>
                  <h1 className="cliniq-heading-face text-[30px] sm:text-[34px] text-ink mt-1">
                    Waiting room TV feed
                  </h1>
                </div>
                <a
                  href={`/tv/${workspace.clinic.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="h-10 px-5 rounded-full bg-brand text-white text-[13px] font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                >
                  <span>Open full screen TV</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="cliniq-mesh-cobalt rounded-3xl p-7 sm:p-10 overflow-hidden flex flex-col gap-8">
                <div aria-hidden="true" className="cliniq-grain" />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[13px] text-white/75 font-medium">
                    {workspace.clinic.name} · Display preview
                  </span>
                  <span className="px-3 py-1 rounded-full bg-white/10 text-[12px] text-white/85 font-medium">
                    {workspace.entitlements.features.WAITING_ROOM_TV
                      ? "Live SSE stream active"
                      : "Preview · Pro includes standalone TV"}
                  </span>
                </div>

                <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-6 rounded-3xl bg-white/10 border border-white/15 p-6 sm:p-7 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[12px] text-brand-soft font-semibold">
                        Now serving
                      </p>
                      <DotNumber
                        value={activeAppt?.tokenLabel ?? "00"}
                        size="sm"
                        tone="ivory"
                      />
                    </div>
                    <p className="cliniq-heading-face text-[32px] sm:text-[38px] text-white leading-tight">
                      {activeAppt?.patientName ?? "Ready for next patient"}
                    </p>
                    <ClinicalFlowWave tone="ivory" />
                    <p className="text-[13.5px] text-white/75 tabular-nums">
                      {activeAppt
                        ? `${activeAppt.tokenLabel ?? ""} · ${activeAppt.cabinLabel ?? "Consult Room 1"}`
                        : "Waiting room clear"}
                    </p>
                  </div>

                  <div className="lg:col-span-6 flex flex-col gap-2.5">
                    <p className="text-[12px] text-white/65 font-semibold">
                      Up next ({upNext.length})
                    </p>
                    {upNext.length === 0 ? (
                      <div className="rounded-2xl bg-white/5 border border-white/10 p-6 text-[13.5px] text-white/55">
                        No upcoming patients queued.
                      </div>
                    ) : (
                      upNext.map((item, idx) => (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white/10 border border-white/10 px-4 py-3.5 flex items-center justify-between"
                        >
                          <span className="font-semibold text-[15px] text-white">
                            {item.patientName}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[12px] text-white tabular-nums">
                            #{idx + 1} · {item.tokenLabel ?? "Token"}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Cmd+K Patient Spotlight Modal */}
      <AnimatePresence>
        {searchOpen && (
          <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 print:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 cliniq-scrim"
              onClick={() => setSearchOpen(false)}
            />
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
              className="relative z-10 w-full max-w-2xl cliniq-bento-card overflow-hidden"
            >
              <div className="px-4 h-13 border-b border-rule flex items-center gap-2.5">
                <Search className="h-4 w-4 text-muted shrink-0" />
                <input
                  autoFocus
                  value={spotlightQuery}
                  onChange={(e) => setSpotlightQuery(e.target.value)}
                  placeholder="Search encrypted patient records (name, ID, phone, allergy)…"
                  className="flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-muted/70 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-recessed text-muted"
                >
                  Esc
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-rule">
                {spotlightResults.length === 0 ? (
                  <p className="p-6 text-center text-[13px] text-muted">
                    {spotlightQuery
                      ? `No patient matching “${spotlightQuery}”`
                      : "Start typing a patient name or phone digits…"}
                  </p>
                ) : (
                  spotlightResults.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSpotlightQuery("");
                        void openPatientEhr(pt.id, null);
                      }}
                      className="w-full text-left px-4 py-3.5 hover:bg-ice/60 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div>
                        <p className="text-[13.5px] font-semibold text-ink">
                          {pt.fullName}
                        </p>
                        <p className="text-[11.5px] text-muted tabular-nums">
                          {[pt.patientCode, pt.phoneMasked, pt.bloodGroup]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <span className="text-[12px] font-semibold text-brand">
                        Open EHR
                      </span>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bottom-Center Acoustic Hardware Voice Dock */}
      <VoiceOrb
        currentSection={section}
        activePatientName={activeEhr?.patient.fullName ?? null}
        patientAllergies={activeEhr?.patient.allergies ?? []}
        activeMedications={activeEhr?.activeMedications ?? []}
        voiceEntitled={workspace.entitlements.features.VOICE_AI_NIKO}
        sidebarOffsetPx={railWidthPx}
        onUpgradeRequest={() => setShowUpgradeBanner(true)}
        onExecuteAction={handleVoiceExecute}
        onUndoLast={handleUndoVoice}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-5 z-50 px-4 py-2 rounded-full bg-ink text-surface text-[12.5px] font-medium shadow-lg print:hidden"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
