import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";
import {
  invalidateDoctorPublicCache,
  publishDoctorSlotUpdate,
} from "@/lib/booking-pubsub";
import { publishClinicTvUpdate } from "@/lib/tv-pubsub";

const serviceInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().nullable(),
  durationMinutes: z.number().int().min(5).max(240),
  bufferAfterMinutes: z.number().int().min(0).max(60).default(0),
  pricePaise: z.number().int().min(0).max(10_000_000),
  colorTag: z.string().trim().max(24).optional().nullable(),
  isActive: z.boolean().default(true),
});

const weeklySlotSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1430),
  endMinute: z.number().int().min(10).max(1440),
  isActive: z.boolean(),
});

const overrideSchema = z.object({
  overrideDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isDayOff: z.boolean(),
  startMinute: z.number().int().min(0).max(1430).optional().nullable(),
  endMinute: z.number().int().min(10).max(1440).optional().nullable(),
  reason: z.string().trim().max(180).optional().nullable(),
});

const schedulePutSchema = z.object({
  services: z.array(serviceInputSchema).max(30).optional(),
  weeklySchedules: z.array(weeklySlotSchema).max(14).optional(),
  override: overrideSchema.optional(),
  deleteOverrideId: z.string().min(1).optional(),
  clinicSettings: z
    .object({
      tvPrivacyMode: z
        .enum(["FULL_NAME", "FIRST_NAME_INITIAL", "TOKEN_ONLY"])
        .optional(),
      rxHeaderText: z.string().trim().max(240).optional().nullable(),
      rxFooterText: z.string().trim().max(240).optional().nullable(),
    })
    .optional(),
  doctorSettings: z
    .object({
      consultationFeePaise: z.number().int().min(0).max(10_000_000).optional(),
      defaultSlotBufferMinutes: z.number().int().min(0).max(60).optional(),
      cabinLabel: z.string().trim().max(40).optional().nullable(),
    })
    .optional(),
});

export async function PUT(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "schedule:write_self" });
    await assertClinicEntitlement(actor.clinicId, { requireWrite: true });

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
        { error: "No active doctor assigned to this clinic." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = schedulePutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid schedule settings." },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      if (parsed.data.clinicSettings && actor.role === "CLINIC_ADMIN") {
        const cs = parsed.data.clinicSettings;
        await tx.clinic.update({
          where: { id: actor.clinicId },
          data: {
            ...(cs.tvPrivacyMode ? { tvPrivacyMode: cs.tvPrivacyMode } : {}),
            ...(cs.rxHeaderText !== undefined ? { rxHeaderText: cs.rxHeaderText } : {}),
            ...(cs.rxFooterText !== undefined ? { rxFooterText: cs.rxFooterText } : {}),
          },
        });
      }

      if (parsed.data.doctorSettings) {
        const ds = parsed.data.doctorSettings;
        await tx.doctorProfile.update({
          where: { id: doctorId },
          data: {
            ...(ds.consultationFeePaise !== undefined
              ? { consultationFeePaise: ds.consultationFeePaise }
              : {}),
            ...(ds.defaultSlotBufferMinutes !== undefined
              ? { defaultSlotBufferMinutes: ds.defaultSlotBufferMinutes }
              : {}),
          },
        });
        if (ds.cabinLabel !== undefined) {
          await tx.clinicDoctorAssignment.updateMany({
            where: { clinicId: actor.clinicId, doctorId },
            data: { cabinLabel: ds.cabinLabel },
          });
        }
      }

      if (parsed.data.services) {
        const existingServices = await tx.service.findMany({
          where: { clinicId: actor.clinicId, doctorId },
          select: { id: true },
        });
        const existingIds = new Set(existingServices.map((s) => s.id));
        const incomingIds = new Set(
          parsed.data.services.map((s) => s.id).filter(Boolean) as string[]
        );

        for (const existing of existingServices) {
          if (!incomingIds.has(existing.id)) {
            await tx.service.update({
              where: { id: existing.id },
              data: { isActive: false },
            });
          }
        }

        for (let idx = 0; idx < parsed.data.services.length; idx++) {
          const item = parsed.data.services[idx];
          if (item.id && existingIds.has(item.id)) {
            await tx.service.update({
              where: { id: item.id },
              data: {
                name: item.name,
                description: item.description ?? null,
                durationMinutes: item.durationMinutes,
                bufferAfterMinutes: item.bufferAfterMinutes,
                pricePaise: item.pricePaise,
                colorTag: item.colorTag ?? null,
                isActive: item.isActive,
                sortOrder: idx,
              },
            });
          } else {
            await tx.service.create({
              data: {
                clinicId: actor.clinicId,
                doctorId,
                name: item.name,
                description: item.description ?? null,
                durationMinutes: item.durationMinutes,
                bufferAfterMinutes: item.bufferAfterMinutes,
                pricePaise: item.pricePaise,
                colorTag: item.colorTag ?? "#225BFF",
                isActive: item.isActive,
                sortOrder: idx,
              },
            });
          }
        }
      }

      if (parsed.data.weeklySchedules) {
        await tx.weeklySchedule.deleteMany({
          where: { clinicId: actor.clinicId, doctorId },
        });
        if (parsed.data.weeklySchedules.length > 0) {
          await tx.weeklySchedule.createMany({
            data: parsed.data.weeklySchedules
              .filter((w) => w.endMinute > w.startMinute)
              .map((w) => ({
                clinicId: actor.clinicId,
                doctorId,
                dayOfWeek: w.dayOfWeek,
                startMinute: w.startMinute,
                endMinute: w.endMinute,
                isActive: w.isActive,
              })),
          });
        }
      }

      if (parsed.data.override) {
        const ov = parsed.data.override;
        const overrideDate = new Date(ov.overrideDate);
        await tx.scheduleOverride.upsert({
          where: {
            clinicId_doctorId_overrideDate: {
              clinicId: actor.clinicId,
              doctorId,
              overrideDate,
            },
          },
          update: {
            isDayOff: ov.isDayOff,
            startMinute: ov.isDayOff ? null : ov.startMinute ?? 540,
            endMinute: ov.isDayOff ? null : ov.endMinute ?? 1020,
            reason: ov.reason ?? null,
          },
          create: {
            clinicId: actor.clinicId,
            doctorId,
            overrideDate,
            isDayOff: ov.isDayOff,
            startMinute: ov.isDayOff ? null : ov.startMinute ?? 540,
            endMinute: ov.isDayOff ? null : ov.endMinute ?? 1020,
            reason: ov.reason ?? null,
          },
        });
      }

      if (parsed.data.deleteOverrideId) {
        await tx.scheduleOverride.deleteMany({
          where: {
            id: parsed.data.deleteOverrideId,
            clinicId: actor.clinicId,
            doctorId,
          },
        });
      }
    });

    const [services, weeklySchedules, overrides] = await Promise.all([
      prisma.service.findMany({
        where: { clinicId: actor.clinicId, doctorId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          name: true,
          description: true,
          durationMinutes: true,
          bufferAfterMinutes: true,
          pricePaise: true,
          colorTag: true,
          isActive: true,
        },
      }),
      prisma.weeklySchedule.findMany({
        where: { clinicId: actor.clinicId, doctorId },
        orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
        select: {
          id: true,
          dayOfWeek: true,
          startMinute: true,
          endMinute: true,
          isActive: true,
        },
      }),
      prisma.scheduleOverride.findMany({
        where: { clinicId: actor.clinicId, doctorId },
        orderBy: { overrideDate: "asc" },
        take: 30,
        select: {
          id: true,
          overrideDate: true,
          isDayOff: true,
          startMinute: true,
          endMinute: true,
          reason: true,
        },
      }),
    ]);

    if (parsed.data.clinicSettings?.tvPrivacyMode) {
      void publishClinicTvUpdate(actor.clinicId);
    }

    invalidateDoctorPublicCache();
    publishDoctorSlotUpdate(doctorId, "");

    await recordAuditLog({
      clinicId: actor.clinicId,
      actorUserId: actor.userId,
      action: "DOCTOR_SCHEDULE_UPDATED",
      resourceType: "DoctorSchedule",
      resourceId: doctorId,
    });

    return NextResponse.json({
      ok: true,
      services,
      weeklySchedules,
      overrides: overrides.map((o) => ({
        ...o,
        overrideDate: o.overrideDate.toISOString().slice(0, 10),
      })),
    });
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
      { error: "Unable to save schedule configuration." },
      { status: 500 }
    );
  }
}
