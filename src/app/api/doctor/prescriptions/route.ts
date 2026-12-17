import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getPatientEhrBundle } from "@/lib/doctor-ehr";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

const rxItemSchema = z.object({
  medicineName: z.string().trim().min(1).max(120),
  dosage: z.string().trim().min(1).max(80),
  previousDosage: z.string().trim().max(80).optional().nullable(),
  frequency: z.string().trim().min(1).max(80),
  timing: z.string().trim().max(80).optional().nullable(),
  durationDays: z.number().int().min(1).max(365).optional().nullable(),
  instructions: z.string().trim().max(300).optional().nullable(),
});

const createRxSchema = z.object({
  clinicPatientId: z.string().min(1),
  encounterId: z.string().min(1).optional().nullable(),
  appointmentId: z.string().min(1).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z.array(rxItemSchema).min(1).max(25),
});

export async function POST(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "ehr:write" });
    await assertClinicEntitlement(actor.clinicId, { requireWrite: true });

    const body = await request.json().catch(() => null);
    const parsed = createRxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid prescription payload." },
        { status: 400 }
      );
    }

    const patient = await prisma.clinicPatient.findFirst({
      where: {
        id: parsed.data.clinicPatientId,
        clinicId: actor.clinicId,
        deletedAt: null,
      },
      select: { id: true, allergies: true },
    });
    if (!patient) {
      return NextResponse.json({ error: "Patient not found in clinic." }, { status: 404 });
    }

    let doctorId = actor.doctorId;
    if (!doctorId) {
      const fallback = await prisma.clinicDoctorAssignment.findFirst({
        where: { clinicId: actor.clinicId, isActive: true },
        orderBy: { isPrimaryClinic: "desc" },
        select: { doctorId: true },
      });
      doctorId = fallback?.doctorId ?? null;
    }
    if (!doctorId) {
      return NextResponse.json(
        { error: "No active doctor profile linked to sign prescriptions." },
        { status: 400 }
      );
    }

    const allergyConflicts: string[] = [];
    const lowerAllergies = patient.allergies.map((a) => a.toLowerCase());
    for (const item of parsed.data.items) {
      const medLower = item.medicineName.toLowerCase();
      for (let i = 0; i < lowerAllergies.length; i++) {
        if (medLower.includes(lowerAllergies[i]) || lowerAllergies[i].includes(medLower)) {
          allergyConflicts.push(`${item.medicineName} matches recorded allergy "${patient.allergies[i]}"`);
        }
      }
    }

    const createdRx = await prisma.$transaction(async (tx) => {
      let encounterId = parsed.data.encounterId ?? null;
      if (encounterId) {
        const verified = await tx.encounter.findFirst({
          where: {
            id: encounterId,
            clinicId: actor.clinicId,
            clinicPatientId: patient.id,
          },
          select: { id: true },
        });
        if (!verified) encounterId = null;
      }

      if (!encounterId && parsed.data.appointmentId) {
        const existingApptEnc = await tx.encounter.findFirst({
          where: {
            appointmentId: parsed.data.appointmentId,
            clinicId: actor.clinicId,
            clinicPatientId: patient.id,
          },
          select: { id: true },
        });
        if (existingApptEnc) encounterId = existingApptEnc.id;
      }

      if (!encounterId) {
        const newEnc = await tx.encounter.create({
          data: {
            clinicId: actor.clinicId,
            doctorId,
            clinicPatientId: patient.id,
            appointmentId: parsed.data.appointmentId ?? null,
          },
          select: { id: true },
        });
        encounterId = newEnc.id;
      }

      const rxCount = await tx.prescription.count({
        where: { clinicId: actor.clinicId },
      });
      const rxNumber = `RX-${new Date().getFullYear()}-${String(rxCount + 1001).padStart(5, "0")}`;

      return tx.prescription.create({
        data: {
          clinicId: actor.clinicId,
          encounterId,
          doctorId,
          clinicPatientId: patient.id,
          rxNumber,
          notes: parsed.data.notes ?? null,
          signedAt: new Date(),
          items: {
            create: parsed.data.items.map((item, idx) => ({
              medicineName: item.medicineName,
              dosage: item.dosage,
              previousDosage: item.previousDosage ?? null,
              frequency: item.frequency,
              timing: item.timing ?? null,
              durationDays: item.durationDays ?? null,
              instructions: item.instructions ?? null,
              sortOrder: idx,
            })),
          },
        },
        select: { id: true, rxNumber: true, encounterId: true },
      });
    });

    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "PRESCRIPTION_SIGNED",
      resourceType: "Prescription",
      resourceId: createdRx.id,
      details: {
        rxNumber: createdRx.rxNumber,
        itemCount: parsed.data.items.length,
        allergyConflicts,
      },
    });

    const ehr = await getPatientEhrBundle(actor.clinicId, patient.id);
    return NextResponse.json(
      {
        ok: true,
        prescription: createdRx,
        allergyConflicts,
        ehr,
      },
      { status: 201 }
    );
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
      { error: "Unable to sign prescription." },
      { status: 500 }
    );
  }
}
