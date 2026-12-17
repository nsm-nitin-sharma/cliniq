"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  Activity,
  CalendarClock,
  ExternalLink,
  LogOut,
  Menu,
  Mic,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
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
import { ConsultationWorkspace } from "@/components/doctor/ConsultationWorkspace";
import { VoiceOrb } from "@/components/doctor/VoiceOrb";
import type {
  DashboardSectionKey,
  DoctorWorkspaceBootstrap,
  PatientEhrBundle,
  PrescriptionItemDTO,
  QueueItemDTO,
  VoiceScopeMode,
  VoiceStagedActionPayload,
} from "@/lib/doctor-types";

interface DoctorDashboardClientProps {
  initialWorkspace: DoctorWorkspaceBootstrap;
  initialEhr: PatientEhrBundle | null;
}

const NAV_ITEMS: Array<{
  key: DashboardSectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { key: "consult", label: "Queue & consult", icon: Activity },
  { key: "patients", label: "Patients & EHR", icon: Users },
  { key: "schedule", label: "Schedule & services", icon: CalendarClock },
  { key: "team", label: "Team & staff", icon: ShieldCheck },
  { key: "wallet", label: "Wallet, plan & data", icon: Wallet },
  { key: "tv", label: "Waiting room TV", icon: Monitor },
];

export function DoctorDashboardClient({
  initialWorkspace,
  initialEhr,
}: DoctorDashboardClientProps) {
  const [workspace, setWorkspace] =
    useState<DoctorWorkspaceBootstrap>(initialWorkspace);
  const [section, setSection] = useState<DashboardSectionKey>("consult");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileVoiceOpen, setMobileVoiceOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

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

  // Voice & Chart shared controlled state
  const [voiceScope, setVoiceScope] = useState<VoiceScopeMode>("PATIENT");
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

  // In-memory prefetched EHR cache to make Next/Start swaps instant.
  const ehrCacheRef = useRef<Map<string, PatientEhrBundle>>(new Map());
  useEffect(() => {
    if (initialEhr) {
      ehrCacheRef.current.set(initialEhr.patient.id, initialEhr);
    }
  }, [initialEhr]);

  // Undo snapshots keyed by VoiceCommandLog id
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
    }, 3600);
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setDarkMode(document.documentElement.classList.contains("dark"));
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Keyboard shortcuts: `[` or `Cmd/Ctrl + B` toggles rail collapse.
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
      } else if (!inInput && e.key === "[") {
        setSidebarCollapsed((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Sync draft form fields cleanly when active patient EHR swaps.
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

  // Prefetch next 2 waiting patients cleanly in background so clicking Next has 0ms lag.
  useEffect(() => {
    const waiting = queue.filter((q) => q.id !== activeAppointmentId);
    const toPrefetch = waiting.slice(0, 2);
    for (const item of toPrefetch) {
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

  const toggleTheme = () => {
    const next = !darkMode;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("cliniq-theme", next ? "dark" : "light");
    } catch {
      // ignore
    }
    setDarkMode(next);
  };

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
            : "Queue finished for now"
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
    showToast("Encrypted EHR notes & vitals saved.");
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
        return { ok: false, error: json.error ?? "Failed to save Rx." };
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
        showToast("Rx logged & ready to send via your mail app.");
        window.open(json.mailtoUrl, "_blank", "noopener,noreferrer");
      } else {
        showToast("Prescription emailed directly to patient.");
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
        showToast(json.error ?? "Unable to update patient profile.");
        return;
      }
      ehrCacheRef.current.set(json.ehr.patient.id, json.ehr);
      setActiveEhr(json.ehr);
      showToast("Patient info encrypted and updated.");
    },
    [activeEhr, showToast]
  );

  // Executes confirmed Voice Orb clinical & global commands with Undo audit log.
  const handleVoiceExecute = useCallback(
    async (action: VoiceStagedActionPayload, transcript: string) => {
      if (action.kind === "NAVIGATE_VIEW") {
        setSection(action.section);
        showToast(`Switched to ${action.section}`);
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
          showToast(`No patient found matching “${action.patientQuery}”`);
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
            const targetDate = new Date(
              Date.now() + action.followUpDays * 86_400_000
            )
              .toISOString()
              .slice(0, 10);
            setFollowUpDate(targetDate);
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
        // non-fatal audit log failure
      }

      showToast(action.summary);
      return { ok: true, logId: loggedId };
    },
    [
      activeAppointmentId,
      activeEhr?.encounters,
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
      showToast("Voice edit reverted cleanly.");
    },
    [showToast]
  );

  const activeAppt = queue.find((q) => q.id === activeAppointmentId) ?? null;
  const upNext = queue.filter((q) => q.id !== activeAppointmentId).slice(0, 3);

  return (
    <div className="min-h-screen bg-ivory text-ink flex flex-col">
      {/* Main 2-column / 3-zone Astryx Shell */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop Collapsible Sidebar Rail */}
        <aside
          aria-label="Doctor workspace navigation"
          className={`hidden md:flex flex-col shrink-0 border-r border-rule bg-surface/90 backdrop-blur-xl transition-[width] duration-200 ease-out print:hidden ${
            sidebarCollapsed ? "w-[68px]" : "w-[252px]"
          }`}
        >
          <div className="h-14 px-3.5 flex items-center justify-between gap-2 border-b border-rule">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 min-w-0"
              title="Back to Cliniq home"
            >
              <Image
                src="/brand/cliniq-logo.png"
                alt="Cliniq"
                width={26}
                height={26}
                className="h-6.5 w-6.5 object-contain shrink-0"
              />
              {!sidebarCollapsed && (
                <span className="text-[14px] font-semibold text-ink truncate">
                  {workspace.clinic.name}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={
                sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
              }
              title="Toggle sidebar ([)"
              className="h-7 w-7 rounded-lg text-muted hover:text-ink hover:bg-recessed inline-flex items-center justify-center shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="flex-1 p-2.5 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSection(item.key)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`h-9 rounded-xl px-2.5 flex items-center gap-2.5 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-ink text-surface"
                      : "text-muted hover:text-ink hover:bg-recessed"
                  } ${sidebarCollapsed ? "justify-center px-0" : ""}`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                  {!sidebarCollapsed && (
                    <span className="truncate">{item.label}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Doctor identity & theme footer inside rail */}
          <div className="p-2.5 border-t border-rule flex flex-col gap-2">
            {!sidebarCollapsed && workspace.doctor && (
              <div className="px-2.5 py-2 rounded-xl bg-recessed/70">
                <p className="text-[12.5px] font-semibold text-ink truncate">
                  {workspace.doctor.displayName}
                </p>
                <p className="text-[11px] text-muted truncate">
                  {workspace.doctor.specialty}
                  {workspace.doctor.cabinLabel
                    ? ` · ${workspace.doctor.cabinLabel}`
                    : ""}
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
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="h-8 w-8 rounded-lg bg-recessed hover:bg-secondary-pill text-ink inline-flex items-center justify-center"
              >
                {darkMode ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => signOut({ redirectTo: "/" })}
                title="Sign out"
                className={`h-8 rounded-lg bg-recessed hover:bg-secondary-pill text-ink text-[12px] font-medium inline-flex items-center justify-center gap-1.5 ${
                  sidebarCollapsed ? "w-8 px-0" : "flex-1 px-3"
                }`}
              >
                <LogOut className="h-3.5 w-3.5" />
                {!sidebarCollapsed && <span>Sign out</span>}
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex print:hidden">
            <div
              className="fixed inset-0 bg-black/35 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <nav className="relative z-10 w-[264px] bg-surface border-r border-rule h-full p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between pb-3 border-b border-rule">
                <span className="font-semibold text-[15px] text-ink">
                  {workspace.clinic.name}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-8 w-8 rounded-lg bg-recessed inline-flex items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {NAV_ITEMS.map((item) => {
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
                    className={`h-10 rounded-xl px-3 flex items-center gap-3 text-[13.5px] font-medium ${
                      active
                        ? "bg-ink text-surface"
                        : "text-ink hover:bg-recessed"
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
                  onClick={toggleTheme}
                  className="h-9 px-3 rounded-lg bg-recessed text-[12.5px] font-medium inline-flex items-center gap-2"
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
                  className="h-9 px-3 rounded-lg bg-recessed text-[12.5px] font-medium inline-flex items-center gap-1.5"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </nav>
          </div>
        )}

        {/* Right Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Compact Context Bar */}
          <header className="h-14 border-b border-rule bg-surface/80 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 print:hidden">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="md:hidden h-9 w-9 rounded-xl bg-recessed inline-flex items-center justify-center text-ink"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="text-[13.5px] font-semibold text-ink truncate">
                {NAV_ITEMS.find((n) => n.key === section)?.label}
              </span>
              {activeAppt && (
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ice text-brand text-[12px] font-medium">
                  Active: {activeAppt.patientName}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {workspace.entitlements.planTier === "TRIAL" && (
                <button
                  type="button"
                  onClick={() => setShowUpgradeBanner((v) => !v)}
                  className="h-8 px-3 rounded-full bg-recessed hover:bg-secondary-pill text-[12px] font-medium text-ink inline-flex items-center gap-1.5 tabular-nums"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand" />
                  <span>
                    {workspace.entitlements.daysLeftInTrial}d trial ·{" "}
                    {workspace.entitlements.trialBookingsUsed}/
                    {workspace.entitlements.trialBookingQuota}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileVoiceOpen((v) => !v)}
                className="xl:hidden h-8 px-3 rounded-full bg-brand text-white text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Voice AI</span>
              </button>
            </div>
          </header>

          {showUpgradeBanner && (
            <div className="bg-ice border-b border-brand/25 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] print:hidden">
              <span className="text-ink">
                <strong>Cliniq Pro</strong> unlocks live Niko Voice execution,
                dedicated Waiting Room TV broadcasts, Direct Email Rx, and Full
                Clinic Data Export.
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href="/#pricing"
                  className="h-7 px-3 rounded-full bg-brand text-white text-[12px] font-medium inline-flex items-center"
                >
                  View Pro plans
                </Link>
                <button
                  type="button"
                  onClick={() => setShowUpgradeBanner(false)}
                  className="text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Main Workspace + Sticky Voice Copilot Dock */}
          <main className="flex-1 max-w-[1520px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_328px] gap-5 items-start">
            <div className="min-w-0">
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
                  activeEhr={activeEhr}
                  activeAppointmentId={activeAppointmentId}
                  loadingEhr={loadingEhr}
                  emailRxEntitled={
                    workspace.entitlements.features.DIRECT_EMAIL_RX
                  }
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
                  onQuickCreatePatient={handleQuickCreatePatient}
                  onQueueWalkIn={handleQueueWalkIn}
                  onSaveChart={handleSaveChart}
                  onSavePrescription={handleSavePrescription}
                  onEmailPrescription={handleEmailPrescription}
                  onUpdatePatientMeta={handleUpdatePatientMeta}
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
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="text-[22px] font-semibold tracking-tight text-ink">
                        Waiting room TV feed
                      </h1>
                      <p className="text-[13.5px] text-muted mt-0.5">
                        Updates instantly whenever you tap Start, Next, or
                        Previous. Patients see names per your privacy setting.
                      </p>
                    </div>
                    <a
                      href={`/tv/${workspace.clinic.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="h-9 px-4 rounded-full bg-brand text-white text-[13px] font-medium inline-flex items-center gap-1.5"
                    >
                      <span>Open TV screen</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  {/* Embedded TV Board Preview */}
                  <div className="rounded-3xl bg-[#0C0F16] text-white p-6 sm:p-8 flex flex-col gap-6 border border-white/10">
                    <div className="flex items-center justify-between text-[13px] text-white/65">
                      <span>{workspace.clinic.name} · Reception screen</span>
                      <span>
                        {workspace.entitlements.features.WAITING_ROOM_TV
                          ? "Live stream active"
                          : "Preview · Pro unlocks standalone TV"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                      <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
                        <p className="text-[12px] text-[#7DA2FF] font-medium">
                          Now serving
                        </p>
                        <p className="text-[32px] font-semibold tracking-tight mt-2">
                          {activeAppt?.patientName ?? "Ready for next patient"}
                        </p>
                        <p className="text-[13.5px] text-white/70 mt-1 tabular-nums">
                          {activeAppt
                            ? `${activeAppt.tokenLabel ?? ""} · ${activeAppt.cabinLabel ?? "Consult Room 1"}`
                            : "Waiting room clear"}
                        </p>
                      </div>

                      <div className="flex flex-col gap-2">
                        <p className="text-[12px] text-white/60 font-medium">
                          Up next ({upNext.length})
                        </p>
                        {upNext.length === 0 ? (
                          <p className="text-[13.5px] text-white/50">
                            No waiting patients queued.
                          </p>
                        ) : (
                          upNext.map((item, idx) => (
                            <div
                              key={item.id}
                              className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 flex items-center justify-between"
                            >
                              <span className="font-medium text-[15px]">
                                {item.patientName}
                              </span>
                              <span className="text-[12px] text-white/65 tabular-nums">
                                #{idx + 1} · {item.tokenLabel ?? ""}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Sticky Dock: Sculptural Voice Orb + Queue Pulse */}
            <aside className="hidden xl:flex flex-col gap-3.5 sticky top-[76px] print:hidden">
              <VoiceOrb
                scope={voiceScope}
                onScopeChange={setVoiceScope}
                activePatientName={activeEhr?.patient.fullName ?? null}
                patientAllergies={activeEhr?.patient.allergies ?? []}
                activeMedications={activeEhr?.activeMedications ?? []}
                voiceEntitled={workspace.entitlements.features.VOICE_AI_NIKO}
                onUpgradeRequest={() => setShowUpgradeBanner(true)}
                onExecuteAction={handleVoiceExecute}
                onUndoLast={handleUndoVoice}
              />

              {/* Compact TV & Queue Pulse Card */}
              <div className="rounded-2xl border border-rule bg-surface p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-ink">
                    Lobby TV feed
                  </span>
                  <span className="text-[11px] font-medium text-brand tabular-nums">
                    {queue.length} active
                  </span>
                </div>
                <p className="text-[12.5px] text-muted truncate">
                  Now:{" "}
                  <strong className="text-ink font-medium">
                    {activeAppt?.patientName ?? "Room idle"}
                  </strong>
                </p>
                {upNext[0] && (
                  <p className="text-[12px] text-muted truncate">
                    Next: {upNext[0].patientName}
                  </p>
                )}
              </div>
            </aside>
          </main>
        </div>
      </div>

      {/* Mobile / Tablet Floating Voice Sheet */}
      {mobileVoiceOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex items-end sm:items-center justify-center p-3 print:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileVoiceOpen(false)}
          />
          <div className="relative z-10 w-full max-w-[420px]">
            <VoiceOrb
              scope={voiceScope}
              onScopeChange={setVoiceScope}
              activePatientName={activeEhr?.patient.fullName ?? null}
              patientAllergies={activeEhr?.patient.allergies ?? []}
              activeMedications={activeEhr?.activeMedications ?? []}
              voiceEntitled={workspace.entitlements.features.VOICE_AI_NIKO}
              onUpgradeRequest={() => setShowUpgradeBanner(true)}
              onExecuteAction={handleVoiceExecute}
              onUndoLast={handleUndoVoice}
            />
          </div>
        </div>
      )}

      {/* Subtle Apple-style Non-blocking Status Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-ink text-surface text-[13px] font-medium shadow-lg print:hidden"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
