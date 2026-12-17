import "server-only";
import { decryptPhi } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import type {
  EncounterDTO,
  PatientDetailDTO,
  PatientEhrBundle,
  PrescriptionDTO,
  PrescriptionItemDTO,
  VitalRecordDTO,
} from "@/lib/doctor-types";

export function safeDecryptPhi(
  payload: string | null | undefined
): string | null {
  if (!payload) return null;
  try {
    return decryptPhi(payload);
  } catch {
    return null;
  }
}

function maskPhone(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.length <= 4) return raw;
  return `•••• ${raw.slice(-4)}`;
}

function computeAgeYears(dob: Date | null): number | null {
  if (!dob) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export async function getPatientEhrBundle(
  clinicId: string,
  clinicPatientId: string
): Promise<PatientEhrBundle | null> {
  const patientRow = await prisma.clinicPatient.findFirst({
    where: {
      id: clinicPatientId,
      clinicId,
      deletedAt: null,
    },
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      email: true,
      phoneEncrypted: true,
      addressEncrypted: true,
      emergencyContactEncrypted: true,
      dateOfBirth: true,
      sex: true,
      bloodGroup: true,
      allergies: true,
      chronicConditions: true,
      pastSurgeries: true,
      emailRxConsent: true,
      updatedAt: true,
    },
  });

  if (!patientRow) return null;

  const [vitalsRows, encounterRows, appointmentRows] = await Promise.all([
    prisma.vitalRecord.findMany({
      where: { clinicId, clinicPatientId },
      orderBy: { recordedAt: "desc" },
      take: 25,
      select: {
        id: true,
        encounterId: true,
        bpSystolic: true,
        bpDiastolic: true,
        pulseBpm: true,
        spo2Pct: true,
        tempCelsius: true,
        weightKg: true,
        heightCm: true,
        bloodSugarMgDl: true,
        recordedAt: true,
      },
    }),
    prisma.encounter.findMany({
      where: { clinicId, clinicPatientId },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        doctor: { select: { displayName: true } },
        vitals: {
          orderBy: { recordedAt: "desc" },
          select: {
            id: true,
            encounterId: true,
            bpSystolic: true,
            bpDiastolic: true,
            pulseBpm: true,
            spo2Pct: true,
            tempCelsius: true,
            weightKg: true,
            heightCm: true,
            bloodSugarMgDl: true,
            recordedAt: true,
          },
        },
        prescriptions: {
          orderBy: { createdAt: "desc" },
          include: {
            doctor: { select: { displayName: true } },
            items: { orderBy: { sortOrder: "asc" } },
            dispatches: { orderBy: { createdAt: "desc" } },
          },
        },
      },
    }),
    prisma.appointment.findMany({
      where: { clinicId, clinicPatientId },
      orderBy: { startsAt: "desc" },
      take: 12,
      select: {
        id: true,
        startsAt: true,
        status: true,
        tokenLabel: true,
        service: { select: { name: true } },
      },
    }),
  ]);

  const phone = safeDecryptPhi(patientRow.phoneEncrypted);
  const address = safeDecryptPhi(patientRow.addressEncrypted);
  const emergencyContact = safeDecryptPhi(patientRow.emergencyContactEncrypted);

  const patient: PatientDetailDTO = {
    id: patientRow.id,
    patientCode: patientRow.patientCode,
    fullName: patientRow.fullName,
    email: patientRow.email,
    phone,
    phoneMasked: maskPhone(phone),
    address,
    emergencyContact,
    emailRxConsent: patientRow.emailRxConsent,
    sex: patientRow.sex,
    bloodGroup: patientRow.bloodGroup,
    ageYears: computeAgeYears(patientRow.dateOfBirth),
    dateOfBirth: patientRow.dateOfBirth
      ? patientRow.dateOfBirth.toISOString().slice(0, 10)
      : null,
    allergies: patientRow.allergies,
    chronicConditions: patientRow.chronicConditions,
    pastSurgeries: patientRow.pastSurgeries,
    lastVisitAt: patientRow.updatedAt.toISOString(),
  };

  const toVitalDto = (v: (typeof vitalsRows)[number]): VitalRecordDTO => ({
    id: v.id,
    encounterId: v.encounterId,
    bpSystolic: v.bpSystolic,
    bpDiastolic: v.bpDiastolic,
    pulseBpm: v.pulseBpm,
    spo2Pct: v.spo2Pct,
    tempCelsius: v.tempCelsius,
    weightKg: v.weightKg,
    heightCm: v.heightCm,
    bloodSugarMgDl: v.bloodSugarMgDl,
    recordedAt: v.recordedAt.toISOString(),
  });

  const encounters: EncounterDTO[] = encounterRows.map((enc) => {
    const prescriptions: PrescriptionDTO[] = enc.prescriptions.map((rx) => ({
      id: rx.id,
      rxNumber: rx.rxNumber,
      notes: rx.notes,
      signedAt: rx.signedAt ? rx.signedAt.toISOString() : null,
      createdAt: rx.createdAt.toISOString(),
      doctorName: rx.doctor.displayName,
      items: rx.items.map((item) => ({
        id: item.id,
        medicineName: item.medicineName,
        dosage: item.dosage,
        previousDosage: item.previousDosage,
        frequency: item.frequency,
        timing: item.timing,
        durationDays: item.durationDays,
        instructions: item.instructions,
      })),
      dispatches: rx.dispatches.map((d) => ({
        id: d.id,
        channel: d.channel,
        recipientEmail: d.recipientEmail,
        status: d.status,
        sentAt: d.sentAt ? d.sentAt.toISOString() : null,
      })),
    }));

    return {
      id: enc.id,
      appointmentId: enc.appointmentId,
      chiefComplaint: enc.chiefComplaint,
      subjectiveNotes: safeDecryptPhi(enc.subjectiveNotesEnc),
      objectiveNotes: safeDecryptPhi(enc.objectiveNotesEnc),
      assessment: safeDecryptPhi(enc.assessmentEnc),
      plan: safeDecryptPhi(enc.planEnc),
      icdCodes: enc.icdCodes,
      followUpDate: enc.followUpDate
        ? enc.followUpDate.toISOString().slice(0, 10)
        : null,
      completedAt: enc.completedAt ? enc.completedAt.toISOString() : null,
      createdAt: enc.createdAt.toISOString(),
      doctorName: enc.doctor.displayName,
      vitals: enc.vitals.map(toVitalDto),
      prescriptions,
    };
  });

  // Derive active/most recent unique medications by lowercase name for dosage delta checks.
  const medMap = new Map<string, PrescriptionItemDTO>();
  for (const enc of encounters) {
    for (const rx of enc.prescriptions) {
      for (const item of rx.items) {
        const key = item.medicineName.trim().toLowerCase();
        if (!medMap.has(key)) {
          medMap.set(key, item);
        }
      }
    }
  }

  return {
    patient,
    vitalsHistory: vitalsRows.map(toVitalDto),
    encounters,
    activeMedications: Array.from(medMap.values()),
    recentAppointments: appointmentRows.map((a) => ({
      id: a.id,
      startsAt: a.startsAt.toISOString(),
      status: a.status,
      tokenLabel: a.tokenLabel,
      serviceName: a.service?.name ?? null,
    })),
  };
}
