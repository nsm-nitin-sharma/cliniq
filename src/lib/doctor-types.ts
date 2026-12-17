import type { ClinicRole, TvPrivacyMode } from "@prisma/client";
import type { EntitlementSnapshot } from "@/lib/entitlement-types";

export interface QueueItemDTO {
  id: string;
  doctorId: string;
  doctorName: string;
  cabinLabel: string | null;
  clinicPatientId: string;
  patientName: string;
  patientCode: string | null;
  phoneLast4: string | null;
  serviceId: string | null;
  serviceName: string | null;
  durationMinutes: number | null;
  tokenNumber: number | null;
  tokenLabel: string | null;
  queueOrder: number;
  queuePriority: number;
  status: string;
  bookingSource: string;
  feeSettlementMethod: string;
  startsAt: string;
  endsAt: string;
  notes: string | null;
}

export interface TvQueueEntry {
  appointmentId: string;
  tokenLabel: string | null;
  displayName: string;
  doctorName: string;
  cabinLabel: string | null;
  serviceName: string | null;
  status: string;
}

export interface TvBoardPayload {
  clinicId: string;
  clinicSlug: string;
  clinicName: string;
  privacyMode: TvPrivacyMode;
  nowServing: TvQueueEntry | null;
  upNext: TvQueueEntry[];
  waitingCount: number;
  completedTodayCount: number;
  doctorStatus: "IN_CONSULT" | "READY" | "AWAY";
  updatedAt: string;
}

export interface PatientSummaryDTO {
  id: string;
  patientCode: string | null;
  fullName: string;
  email: string | null;
  phoneMasked: string | null;
  sex: string | null;
  bloodGroup: string | null;
  ageYears: number | null;
  dateOfBirth: string | null;
  allergies: string[];
  chronicConditions: string[];
  pastSurgeries: string[];
  lastVisitAt: string | null;
}

export interface VitalRecordDTO {
  id: string;
  encounterId: string | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulseBpm: number | null;
  spo2Pct: number | null;
  tempCelsius: number | null;
  weightKg: number | null;
  heightCm: number | null;
  bloodSugarMgDl: number | null;
  recordedAt: string;
}

export interface PrescriptionItemDTO {
  id?: string;
  medicineName: string;
  dosage: string;
  previousDosage?: string | null;
  frequency: string;
  timing?: string | null;
  durationDays?: number | null;
  instructions?: string | null;
}

export interface PrescriptionDispatchDTO {
  id: string;
  channel: string;
  recipientEmail: string | null;
  status: string;
  sentAt: string | null;
}

export interface PrescriptionDTO {
  id: string;
  rxNumber: string;
  notes: string | null;
  signedAt: string | null;
  createdAt: string;
  doctorName: string;
  items: PrescriptionItemDTO[];
  dispatches: PrescriptionDispatchDTO[];
}

export interface EncounterDTO {
  id: string;
  appointmentId: string | null;
  chiefComplaint: string | null;
  subjectiveNotes: string | null;
  objectiveNotes: string | null;
  assessment: string | null;
  plan: string | null;
  icdCodes: string[];
  followUpDate: string | null;
  completedAt: string | null;
  createdAt: string;
  doctorName: string;
  vitals: VitalRecordDTO[];
  prescriptions: PrescriptionDTO[];
}

export interface PatientDetailDTO extends PatientSummaryDTO {
  phone: string | null;
  address: string | null;
  emergencyContact: string | null;
  emailRxConsent: boolean;
}

export interface PatientEhrBundle {
  patient: PatientDetailDTO;
  vitalsHistory: VitalRecordDTO[];
  encounters: EncounterDTO[];
  activeMedications: PrescriptionItemDTO[];
  recentAppointments: Array<{
    id: string;
    startsAt: string;
    status: string;
    tokenLabel: string | null;
    serviceName: string | null;
  }>;
}

export interface ServiceDTO {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  bufferAfterMinutes: number;
  pricePaise: number;
  colorTag: string | null;
  isActive: boolean;
}

export interface WeeklyScheduleDTO {
  id: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  isActive: boolean;
}

export interface ScheduleOverrideDTO {
  id: string;
  overrideDate: string;
  isDayOff: boolean;
  startMinute: number | null;
  endMinute: number | null;
  reason: string | null;
}

export interface TeamMemberDTO {
  membershipId: string;
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
  role: ClinicRole;
  isActive: boolean;
  specialty?: string | null;
  cabinLabel?: string | null;
}

export interface ClinicInvitationDTO {
  id: string;
  email: string;
  role: ClinicRole;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export interface WalletSnapshotDTO {
  balancePaise: number;
  feePerWalkInPaise: number;
  remainingWalkInCredits: number;
  isLowBalance: boolean;
  recentLedger: Array<{
    id: string;
    entryType: string;
    amountPaise: number;
    balanceAfterPaise: number;
    description: string;
    createdAt: string;
  }>;
}

export type DashboardSectionKey =
  | "consult"
  | "patients"
  | "schedule"
  | "team"
  | "wallet"
  | "tv";

export type VoiceOrbState =
  | "idle"
  | "listening"
  | "thinking"
  | "working"
  | "confirmed"
  | "canceled";

export type VoiceScopeMode = "PATIENT" | "GLOBAL";

export type VoiceStagedActionPayload =
  | {
      kind: "UPDATE_MEDICATION_DOSAGE";
      scope: "PATIENT";
      medicineName: string;
      previousDosage: string | null;
      newDosage: string;
      frequency?: string;
      durationDays?: number;
      summary: string;
    }
  | {
      kind: "ADD_PRESCRIPTION_ITEM";
      scope: "PATIENT";
      item: PrescriptionItemDTO;
      summary: string;
    }
  | {
      kind: "UPDATE_VITALS";
      scope: "PATIENT";
      bpSystolic?: number;
      bpDiastolic?: number;
      pulseBpm?: number;
      spo2Pct?: number;
      tempCelsius?: number;
      weightKg?: number;
      bloodSugarMgDl?: number;
      summary: string;
    }
  | {
      kind: "APPEND_CLINICAL_NOTE";
      scope: "PATIENT";
      target: "chiefComplaint" | "subjectiveNotes" | "assessment" | "plan";
      text: string;
      followUpDays?: number;
      summary: string;
    }
  | {
      kind: "QUEUE_ACTION";
      scope: "GLOBAL";
      action: "START" | "NEXT" | "PREVIOUS" | "COMPLETE";
      summary: string;
    }
  | {
      kind: "OPEN_PATIENT_BY_NAME";
      scope: "GLOBAL";
      patientQuery: string;
      summary: string;
    }
  | {
      kind: "NAVIGATE_VIEW";
      scope: "GLOBAL";
      section: DashboardSectionKey;
      summary: string;
    }
  | {
      kind: "TOGGLE_THEME";
      scope: "GLOBAL";
      mode?: "dark" | "light";
      summary: string;
    }
  | {
      kind: "CANCEL_VOICE";
      scope: VoiceScopeMode;
      summary: string;
    };

export interface ParsedVoiceCommand {
  matched: boolean;
  transcript: string;
  scope: VoiceScopeMode;
  confidence: number;
  allergyConflict: string | null;
  action: VoiceStagedActionPayload | null;
  hint: string;
}

export interface DoctorWorkspaceBootstrap {
  clinic: {
    id: string;
    slug: string;
    name: string;
    city: string | null;
    state: string | null;
    phone: string | null;
    tvPrivacyMode: TvPrivacyMode;
    bookingFeePaise: number;
    rxHeaderText: string | null;
    rxFooterText: string | null;
  };
  actor: {
    userId: string;
    email: string;
    name: string | null;
    image: string | null;
    role: ClinicRole;
  };
  doctor: {
    id: string;
    slug: string;
    displayName: string;
    qualifications: string | null;
    specialty: string;
    registrationNumber: string | null;
    consultationFeePaise: number;
    defaultSlotBufferMinutes: number;
    cabinLabel: string | null;
  } | null;
  entitlements: EntitlementSnapshot;
  queueDate: string;
  queue: QueueItemDTO[];
  completedQueue: QueueItemDTO[];
  services: ServiceDTO[];
  weeklySchedules: WeeklyScheduleDTO[];
  overrides: ScheduleOverrideDTO[];
  team: TeamMemberDTO[];
  invitations: ClinicInvitationDTO[];
  wallet: WalletSnapshotDTO;
}
