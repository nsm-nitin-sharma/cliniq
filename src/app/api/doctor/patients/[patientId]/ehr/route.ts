import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { encryptPhi, hashPhone } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { getPatientEhrBundle } from "@/lib/doctor-ehr";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { invalidateClinicPatientIndex } from "@/lib/fast-lookup/patient-search";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

const ehrPatchSchema = z.object({
  patient: z
    .object({
      fullName: z.string().trim().min(2).max(120).optional(),
      phone: z.string().trim().max(24).optional().nullable(),
      email: z.string().trim().email().optional().or(z.literal("")).nullable(),
      address: z.string().trim().max(300).optional().nullable(),
      emergencyContact: z.string().trim().max(120).optional().nullable(),
      dateOfBirth: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .or(z.literal(""))
        .nullable(),
      sex: z.string().trim().max(24).optional().nullable(),
      bloodGroup: z.string().trim().max(12).optional().nullable(),
      allergies: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
      chronicConditions: z
        .array(z.string().trim().min(1).max(80))
        .max(30)
        .optional(),
      pastSurgeries: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
    })
    .optional(),
  vitals: z
    .object({
      encounterId: z.string().min(1).optional().nullable(),
      bpSystolic: z.number().int().min(40).max(280).optional().nullable(),
      bpDiastolic: z.number().int().min(20).max(180).optional().nullable(),
      pulseBpm: z.number().int().min(20).max(240).optional().nullable(),
      spo2Pct: z.number().int().min(50).max(100).optional().nullable(),
      tempCelsius: z.number().min(30).max(45).optional().nullable(),
      weightKg: z.number().min(0.5).max(400).optional().nullable(),
      heightCm: z.number().min(25).max(260).optional().nullable(),
      bloodSugarMgDl: z.number().int().min(20).max(900).optional().nullable(),
    })
    .optional(),
  encounter: z
    .object({
      encounterId: z.string().min(1).optional().nullable(),
      appointmentId: z.string().min(1).optional().nullable(),
      chiefComplaint: z.string().trim().max(400).optional().nullable(),
      subjectiveNotes: z.string().trim().max(8000).optional().nullable(),
      objectiveNotes: z.string().trim().max(8000).optional().nullable(),
      assessment: z.string().trim().max(4000).optional().nullable(),
      plan: z.string().trim().max(4000).optional().nullable(),
      icdCodes: z.array(z.string().trim().min(1).max(24)).max(20).optional(),
      followUpDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .or(z.literal(""))
        .nullable(),
    })
    .optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ patientId: string }> }
) {
  try {
    const actor = await requireClinicAccess({ permission: "ehr:read" });
    const { patientId } = await context.params;
    const ehr = await getPatientEhrBundle(actor.clinicId, patientId);
    if (!ehr) {
      return NextResponse.json({ error: "Patient record not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ehr });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to load patient record." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ patientId: string }> }
) {
  try {
    const actor = await requireClinicAccess({ permission: "ehr:write" });
    await assertClinicEntitlement(actor.clinicId, { requireWrite: true });
    const { patientId } = await context.params;

    const existingPatient = await prisma.clinicPatient.findFirst({
      where: { id: patientId, clinicId: actor.clinicId, deletedAt: null },
      select: { id: true },
    });
    if (!existingPatient) {
      return NextResponse.json({ error: "Patient record not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = ehrPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid EHR update." },
        { status: 400 }
      );
    }

    let resolvedDoctorId = actor.doctorId;
    if (!resolvedDoctorId) {
      const primary = await prisma.clinicDoctorAssignment.findFirst({
        where: { clinicId: actor.clinicId, isActive: true },
        orderBy: { isPrimaryClinic: "desc" },
        select: { doctorId: true },
      });
      resolvedDoctorId = primary?.doctorId ?? null;
    }

    let updatedEncounterId: string | null = null;

    await prisma.$transaction(async (tx) => {
      if (parsed.data.patient) {
        const p = parsed.data.patient;
        await tx.clinicPatient.update({
          where: { id: patientId },
          data: {
            ...(p.fullName !== undefined ? { fullName: p.fullName } : {}),
            ...(p.email !== undefined ? { email: p.email || null } : {}),
            ...(p.phone !== undefined
              ? {
                  phoneHash: p.phone ? hashPhone(p.phone) : null,
                  phoneEncrypted: p.phone ? encryptPhi(p.phone) : null,
                }
              : {}),
            ...(p.address !== undefined
              ? { addressEncrypted: p.address ? encryptPhi(p.address) : null }
              : {}),
            ...(p.emergencyContact !== undefined
              ? {
                  emergencyContactEncrypted: p.emergencyContact
                    ? encryptPhi(p.emergencyContact)
                    : null,
                }
              : {}),
            ...(p.dateOfBirth !== undefined
              ? {
                  dateOfBirth: p.dateOfBirth ? new Date(p.dateOfBirth) : null,
                }
              : {}),
            ...(p.sex !== undefined ? { sex: p.sex || null } : {}),
            ...(p.bloodGroup !== undefined
              ? { bloodGroup: p.bloodGroup || null }
              : {}),
            ...(p.allergies !== undefined ? { allergies: p.allergies } : {}),
            ...(p.chronicConditions !== undefined
              ? { chronicConditions: p.chronicConditions }
              : {}),
            ...(p.pastSurgeries !== undefined
              ? { pastSurgeries: p.pastSurgeries }
              : {}),
          },
        });
      }

      if (parsed.data.encounter) {
        const enc = parsed.data.encounter;
        const encData = {
          ...(enc.chiefComplaint !== undefined
            ? { chiefComplaint: enc.chiefComplaint || null }
            : {}),
          ...(enc.subjectiveNotes !== undefined
            ? {
                subjectiveNotesEnc: enc.subjectiveNotes
                  ? encryptPhi(enc.subjectiveNotes)
                  : null,
              }
            : {}),
          ...(enc.objectiveNotes !== undefined
            ? {
                objectiveNotesEnc: enc.objectiveNotes
                  ? encryptPhi(enc.objectiveNotes)
                  : null,
              }
            : {}),
          ...(enc.assessment !== undefined
            ? {
                assessmentEnc: enc.assessment
                  ? encryptPhi(enc.assessment)
                  : null,
              }
            : {}),
          ...(enc.plan !== undefined
            ? { planEnc: enc.plan ? encryptPhi(enc.plan) : null }
            : {}),
          ...(enc.icdCodes !== undefined ? { icdCodes: enc.icdCodes } : {}),
          ...(enc.followUpDate !== undefined
            ? {
                followUpDate: enc.followUpDate
                  ? new Date(enc.followUpDate)
                  : null,
              }
            : {}),
        };

        if (enc.encounterId) {
          const verified = await tx.encounter.findFirst({
            where: {
              id: enc.encounterId,
              clinicId: actor.clinicId,
              clinicPatientId: patientId,
            },
            select: { id: true },
          });
          if (verified) {
            await tx.encounter.update({
              where: { id: verified.id },
              data: encData,
            });
            updatedEncounterId = verified.id;
          }
        } else if (enc.appointmentId) {
          const existingByAppt = await tx.encounter.findFirst({
            where: {
              appointmentId: enc.appointmentId,
              clinicId: actor.clinicId,
              clinicPatientId: patientId,
            },
            select: { id: true },
          });
          if (existingByAppt) {
            await tx.encounter.update({
              where: { id: existingByAppt.id },
              data: encData,
            });
            updatedEncounterId = existingByAppt.id;
          } else if (resolvedDoctorId) {
            const created = await tx.encounter.create({
              data: {
                clinicId: actor.clinicId,
                doctorId: resolvedDoctorId,
                clinicPatientId: patientId,
                appointmentId: enc.appointmentId,
                ...encData,
              },
              select: { id: true },
            });
            updatedEncounterId = created.id;
          }
        } else if (resolvedDoctorId) {
          const created = await tx.encounter.create({
            data: {
              clinicId: actor.clinicId,
              doctorId: resolvedDoctorId,
              clinicPatientId: patientId,
              ...encData,
            },
            select: { id: true },
          });
          updatedEncounterId = created.id;
        }
      }

      if (parsed.data.vitals) {
        const v = parsed.data.vitals;
        const hasAnyVital =
          v.bpSystolic !== undefined ||
          v.bpDiastolic !== undefined ||
          v.pulseBpm !== undefined ||
          v.spo2Pct !== undefined ||
          v.tempCelsius !== undefined ||
          v.weightKg !== undefined ||
          v.heightCm !== undefined ||
          v.bloodSugarMgDl !== undefined;

        if (hasAnyVital) {
          await tx.vitalRecord.create({
            data: {
              clinicId: actor.clinicId,
              clinicPatientId: patientId,
              encounterId: v.encounterId ?? updatedEncounterId ?? null,
              recordedByUserId: actor.userId,
              bpSystolic: v.bpSystolic ?? null,
              bpDiastolic: v.bpDiastolic ?? null,
              pulseBpm: v.pulseBpm ?? null,
              spo2Pct: v.spo2Pct ?? null,
              tempCelsius: v.tempCelsius ?? null,
              weightKg: v.weightKg ?? null,
              heightCm: v.heightCm ?? null,
              bloodSugarMgDl: v.bloodSugarMgDl ?? null,
            },
          });
        }
      }
    });

    invalidateClinicPatientIndex(actor.clinicId);
    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "PATIENT_EHR_UPDATED",
      resourceType: "ClinicPatient",
      resourceId: patientId,
      details: {
        updatedEncounterId,
        hasVitals: Boolean(parsed.data.vitals),
      },
    });

    const ehr = await getPatientEhrBundle(actor.clinicId, patientId);
    return NextResponse.json({ ok: true, updatedEncounterId, ehr });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof EntitlementError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to save patient EHR." },
      { status: 500 }
    );
  }
}
