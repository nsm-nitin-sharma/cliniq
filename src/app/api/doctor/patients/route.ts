import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { encryptPhi, hashPhone } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { getPatientEhrBundle } from "@/lib/doctor-ehr";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import {
  invalidateClinicPatientIndex,
  searchClinicPatientsFast,
} from "@/lib/fast-lookup/patient-search";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { checkRateLimit, recordAuditLog } from "@/lib/security";

const createPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(20).optional().or(z.literal("")),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  emergencyContact: z.string().trim().max(120).optional().or(z.literal("")),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  sex: z.string().trim().max(24).optional().or(z.literal("")),
  bloodGroup: z.string().trim().max(12).optional().or(z.literal("")),
  allergies: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  chronicConditions: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "patient:read" });
    const q = request.nextUrl.searchParams.get("q") ?? "";
    const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? "25");

    const data = await searchClinicPatientsFast({
      clinicId: actor.clinicId,
      query: q,
      limit: Number.isFinite(limitParam) ? limitParam : 25,
    });

    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to search clinic patients." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "patient:write" });
    const rl = checkRateLimit({
      key: `patient_create:${actor.clinicId}:${actor.userId}`,
      limit: 40,
      windowMs: 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many patient creations. Wait a moment." },
        { status: 429 }
      );
    }

    await assertClinicEntitlement(actor.clinicId, { requireWrite: true });

    const body = await request.json().catch(() => null);
    const parsed = createPatientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid patient fields." },
        { status: 400 }
      );
    }

    const cleanPhone = parsed.data.phone?.trim() || null;
    const phoneDigest = cleanPhone ? hashPhone(cleanPhone) : null;

    if (phoneDigest) {
      const existing = await prisma.clinicPatient.findFirst({
        where: {
          clinicId: actor.clinicId,
          phoneHash: phoneDigest,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (existing) {
        const ehr = await getPatientEhrBundle(actor.clinicId, existing.id);
        return NextResponse.json(
          { ok: true, existing: true, ehr },
          { status: 200 }
        );
      }
    }

    const patientCount = await prisma.clinicPatient.count({
      where: { clinicId: actor.clinicId },
    });
    const patientCode = `PT-${String(patientCount + 101).padStart(4, "0")}`;

    const created = await prisma.clinicPatient.create({
      data: {
        clinicId: actor.clinicId,
        patientCode,
        fullName: parsed.data.fullName,
        email: parsed.data.email || null,
        phoneHash: phoneDigest,
        phoneEncrypted: cleanPhone ? encryptPhi(cleanPhone) : null,
        addressEncrypted: parsed.data.address
          ? encryptPhi(parsed.data.address)
          : null,
        emergencyContactEncrypted: parsed.data.emergencyContact
          ? encryptPhi(parsed.data.emergencyContact)
          : null,
        dateOfBirth: parsed.data.dateOfBirth
          ? new Date(parsed.data.dateOfBirth)
          : null,
        sex: parsed.data.sex || null,
        bloodGroup: parsed.data.bloodGroup || null,
        allergies: parsed.data.allergies ?? [],
        chronicConditions: parsed.data.chronicConditions ?? [],
      },
      select: { id: true },
    });

    invalidateClinicPatientIndex(actor.clinicId);
    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "CLINIC_PATIENT_CREATED",
      resourceType: "ClinicPatient",
      resourceId: created.id,
      details: { patientCode },
    });

    const ehr = await getPatientEhrBundle(actor.clinicId, created.id);
    return NextResponse.json({ ok: true, existing: false, ehr }, { status: 201 });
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
      { error: "Unable to create patient chart." },
      { status: 500 }
    );
  }
}
