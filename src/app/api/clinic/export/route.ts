import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { safeDecryptPhi } from "@/lib/doctor-ehr";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

export async function POST() {
  try {
    const actor = await requireClinicAccess({ permission: "data:export" });
    await assertClinicEntitlement(actor.clinicId, {
      feature: "FULL_DATA_EXPORT",
      requireWrite: false,
    });

    const [clinic, patients, encounters, appointments, services] =
      await Promise.all([
        prisma.clinic.findUniqueOrThrow({
          where: { id: actor.clinicId },
          select: {
            id: true,
            slug: true,
            name: true,
            city: true,
            state: true,
            country: true,
            timezone: true,
            bookingFeePaise: true,
            tvPrivacyMode: true,
          },
        }),
        prisma.clinicPatient.findMany({
          where: { clinicId: actor.clinicId, deletedAt: null },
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
            createdAt: true,
          },
        }),
        prisma.encounter.findMany({
          where: { clinicId: actor.clinicId },
          include: {
            vitals: true,
            prescriptions: { include: { items: true } },
          },
        }),
        prisma.appointment.findMany({
          where: { clinicId: actor.clinicId },
          select: {
            id: true,
            doctorId: true,
            clinicPatientId: true,
            status: true,
            bookingSource: true,
            feeSettlementMethod: true,
            startsAt: true,
            endsAt: true,
            tokenLabel: true,
            bookingFeePaise: true,
            createdAt: true,
          },
        }),
        prisma.service.findMany({
          where: { clinicId: actor.clinicId },
        }),
      ]);

    const exportJob = await prisma.dataExportJob.create({
      data: {
        clinicId: actor.clinicId,
        requestedByUserId: actor.userId,
        format: "JSON_BUNDLE",
        status: "READY",
        completedAt: new Date(),
      },
      select: { id: true, completedAt: true },
    });

    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "CLINIC_DATA_EXPORTED",
      resourceType: "DataExportJob",
      resourceId: exportJob.id,
      details: {
        patientCount: patients.length,
        encounterCount: encounters.length,
        appointmentCount: appointments.length,
      },
    });

    const bundle = {
      exportJobId: exportJob.id,
      exportedAt: new Date().toISOString(),
      clinic,
      services,
      patients: patients.map((p) => ({
        id: p.id,
        patientCode: p.patientCode,
        fullName: p.fullName,
        email: p.email,
        phone: safeDecryptPhi(p.phoneEncrypted),
        address: safeDecryptPhi(p.addressEncrypted),
        emergencyContact: safeDecryptPhi(p.emergencyContactEncrypted),
        dateOfBirth: p.dateOfBirth?.toISOString().slice(0, 10) ?? null,
        sex: p.sex,
        bloodGroup: p.bloodGroup,
        allergies: p.allergies,
        chronicConditions: p.chronicConditions,
        pastSurgeries: p.pastSurgeries,
        createdAt: p.createdAt.toISOString(),
      })),
      encounters: encounters.map((e) => ({
        id: e.id,
        clinicPatientId: e.clinicPatientId,
        appointmentId: e.appointmentId,
        chiefComplaint: e.chiefComplaint,
        subjectiveNotes: safeDecryptPhi(e.subjectiveNotesEnc),
        objectiveNotes: safeDecryptPhi(e.objectiveNotesEnc),
        assessment: safeDecryptPhi(e.assessmentEnc),
        plan: safeDecryptPhi(e.planEnc),
        icdCodes: e.icdCodes,
        followUpDate: e.followUpDate?.toISOString().slice(0, 10) ?? null,
        vitals: e.vitals,
        prescriptions: e.prescriptions,
        createdAt: e.createdAt.toISOString(),
      })),
      appointments,
    };

    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="cliniq-${clinic.slug}-export.json"`,
      },
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof EntitlementError) {
      return NextResponse.json(
        { error: err.message, code: err.code, feature: err.feature },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to export clinic archive." },
      { status: 500 }
    );
  }
}
