import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { checkRateLimit, recordAuditLog } from "@/lib/security";

const addDependentSchema = z.object({
  fullName: z.string().trim().min(2, "Dependent name is required").max(100),
  sex: z.enum(["Female", "Male", "Other", ""]).optional(),
  bloodGroup: z
    .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", ""])
    .optional(),
  dateOfBirth: z.string().trim().optional().or(z.literal("")),
});

export async function POST(request: Request) {
  try {
    const actor = await requireAuthenticatedUser();
    const rl = checkRateLimit({
      key: `add-dep:${actor.userId}`,
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many family member requests. Wait a moment." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = addDependentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid dependent details." },
        { status: 400 }
      );
    }

    const parent = await prisma.patientProfile.upsert({
      where: { userId: actor.userId },
      update: {},
      create: {
        userId: actor.userId,
        fullName: actor.name ?? actor.email.split("@")[0] ?? "Patient",
        email: actor.email,
      },
      select: { id: true },
    });

    const count = await prisma.patientProfile.count({
      where: { guardianProfileId: parent.id, deletedAt: null },
    });
    if (count >= 10) {
      return NextResponse.json(
        { error: "Maximum of 10 family members reached on one profile." },
        { status: 400 }
      );
    }

    const dob = parsed.data.dateOfBirth
      ? new Date(parsed.data.dateOfBirth)
      : null;
    if (dob && Number.isNaN(dob.getTime())) {
      return NextResponse.json(
        { error: "Invalid date of birth." },
        { status: 400 }
      );
    }

    const created = await prisma.patientProfile.create({
      data: {
        guardianProfileId: parent.id,
        fullName: parsed.data.fullName,
        sex: parsed.data.sex || null,
        bloodGroup: parsed.data.bloodGroup || null,
        dateOfBirth: dob,
      },
      select: {
        id: true,
        fullName: true,
        sex: true,
        bloodGroup: true,
        dateOfBirth: true,
      },
    });

    await recordAuditLog({
      actorUserId: actor.userId,
      action: "PATIENT_DEPENDENT_ADDED",
      resourceType: "PatientProfile",
      resourceId: created.id,
    });

    return NextResponse.json(
      {
        ok: true,
        dependent: {
          ...created,
          dateOfBirth: created.dateOfBirth
            ? created.dateOfBirth.toISOString().slice(0, 10)
            : "",
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to add family member right now." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing dependent ID." }, { status: 400 });
    }

    const parent = await prisma.patientProfile.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!parent) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }

    // Strict ownership check prevents IDOR across accounts.
    const removed = await prisma.patientProfile.updateMany({
      where: { id, guardianProfileId: parent.id, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    if (removed.count === 0) {
      return NextResponse.json(
        { error: "Family member not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to remove family member right now." },
      { status: 500 }
    );
  }
}
