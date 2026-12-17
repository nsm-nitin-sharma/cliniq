import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

const emailRxSchema = z.object({
  recipientEmail: z.string().trim().email().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ prescriptionId: string }> }
) {
  try {
    const actor = await requireClinicAccess({ permission: "rx:email" });
    await assertClinicEntitlement(actor.clinicId, {
      feature: "DIRECT_EMAIL_RX",
      requireWrite: true,
    });

    const { prescriptionId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = emailRxSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid recipient email." },
        { status: 400 }
      );
    }

    const rx = await prisma.prescription.findFirst({
      where: { id: prescriptionId, clinicId: actor.clinicId },
      include: {
        clinic: { select: { name: true, phone: true } },
        doctor: { select: { displayName: true, qualifications: true } },
        clinicPatient: { select: { fullName: true, email: true, emailRxConsent: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!rx) {
      return NextResponse.json({ error: "Prescription not found." }, { status: 404 });
    }

    const targetEmail =
      parsed.data.recipientEmail ?? rx.clinicPatient.email ?? null;
    if (!targetEmail) {
      return NextResponse.json(
        { error: "Patient email is missing. Add an email address first." },
        { status: 400 }
      );
    }
    if (!rx.clinicPatient.emailRxConsent) {
      return NextResponse.json(
        { error: "Patient has opted out of email prescription delivery." },
        { status: 403 }
      );
    }

    const lines = rx.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.medicineName} — ${item.dosage} (${item.frequency}${item.timing ? `, ${item.timing}` : ""}${item.durationDays ? ` for ${item.durationDays} days` : ""})`
    );
    const subject = `${rx.clinic.name} Prescription ${rx.rxNumber}`;
    const textBody = [
      `Dear ${rx.clinicPatient.fullName},`,
      ``,
      `Prescription ${rx.rxNumber} from ${rx.doctor.displayName}${rx.doctor.qualifications ? ` (${rx.doctor.qualifications})` : ""}:`,
      ...lines,
      rx.notes ? `\nNotes: ${rx.notes}` : "",
      `\n— ${rx.clinic.name}${rx.clinic.phone ? ` (${rx.clinic.phone})` : ""}`,
    ]
      .filter(Boolean)
      .join("\n");

    let providerId: string | null = null;
    let status: "SENT" | "FAILED" = "SENT";
    let errorMessage: string | null = null;

    const resendKey = process.env.RESEND_API_KEY;
    const fromAddr = process.env.CLINIC_FROM_EMAIL;
    if (resendKey && fromAddr) {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [targetEmail],
          subject,
          text: textBody,
        }),
      }).catch((e) => {
        status = "FAILED";
        errorMessage = e instanceof Error ? e.message : "Email dispatch failed";
        return null;
      });
      if (resp && resp.ok) {
        const json = (await resp.json().catch(() => ({}))) as { id?: string };
        providerId = json.id ?? null;
      } else if (resp && !resp.ok) {
        status = "FAILED";
        errorMessage = `Provider status ${resp.status}`;
      }
    }

    const dispatch = await prisma.prescriptionDispatchLog.create({
      data: {
        clinicId: actor.clinicId,
        prescriptionId: rx.id,
        channel: "EMAIL",
        recipientEmail: targetEmail,
        status,
        providerMessageId: providerId,
        errorMessage,
        sentAt: status === "SENT" ? new Date() : null,
      },
      select: {
        id: true,
        channel: true,
        recipientEmail: true,
        status: true,
        sentAt: true,
      },
    });

    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "PRESCRIPTION_EMAILED",
      resourceType: "Prescription",
      resourceId: rx.id,
      details: { status, dispatchId: dispatch.id },
    });

    return NextResponse.json({
      ok: true,
      dispatch,
      queuedLocally: !(resendKey && fromAddr),
      mailtoUrl: `mailto:${encodeURIComponent(targetEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textBody)}`,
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
      { error: "Unable to dispatch prescription email." },
      { status: 500 }
    );
  }
}
