import "server-only";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  availabilityCache,
  doctorPublicCache,
  publishDoctorSlotUpdate,
  type DayAvailabilitySnapshot,
} from "@/lib/booking-pubsub";
import { encryptPhi, hashPhone } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { assertClinicEntitlement, EntitlementError } from "@/lib/entitlements";
import { invalidateClinicPatientIndex } from "@/lib/fast-lookup/patient-search";
import {
  allowBookingSandboxFallback,
  createPlatformBookingOrder,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";
import { recordAuditLog } from "@/lib/security";
import { publishClinicTvUpdate } from "@/lib/tv-pubsub";

export class BookingEngineError extends Error {
  readonly code:
    | "DOCTOR_NOT_FOUND"
    | "CLINIC_UNAVAILABLE"
    | "INVALID_SLOT"
    | "OUTSIDE_SCHEDULE"
    | "TOO_MANY_HOLDS"
    | "SLOT_CONFLICT"
    | "HOLD_EXPIRED"
    | "PAYMENT_VERIFICATION_FAILED"
    | "UNAUTHORIZED_HOLD";
  readonly statusCode: number;

  constructor(
    code: BookingEngineError["code"],
    message: string,
    statusCode: number
  ) {
    super(message);
    this.name = "BookingEngineError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface DoctorPublicServiceDTO {
  id: string | null;
  name: string;
  description: string | null;
  durationMinutes: number;
  bufferAfterMinutes: number;
  pricePaise: number;
}

export interface DoctorGoogleReviewDTO {
  author: string;
  rating: number;
  relativeTime: string;
  text: string;
}

export interface DoctorPublicProfileDTO {
  doctor: {
    id: string;
    slug: string;
    displayName: string;
    qualifications: string | null;
    specialty: string;
    registrationNumber: string | null;
    bio: string | null;
    avatarUrl: string | null;
    consultationFeePaise: number;
    defaultSlotBufferMinutes: number;
    advanceBookingDays: number;
    isAcceptingBookings: boolean;
    googleRating: number | null;
    googleReviewCount: number;
    googleReviews: DoctorGoogleReviewDTO[];
  };
  clinic: {
    id: string;
    slug: string;
    name: string;
    tagline: string | null;
    phone: string | null;
    email: string | null;
    websiteUrl: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    timezone: string;
    bookingFeePaise: number;
    cancellationCutoffHours: number;
    googleRating: number | null;
    googleReviewCount: number;
    cabinLabel: string | null;
    acceptingOnlineBookings: boolean;
  };
  services: DoctorPublicServiceDTO[];
  weeklySchedules: Array<{
    dayOfWeek: number;
    startMinute: number;
    endMinute: number;
    isActive: boolean;
  }>;
}

export interface HoldOnlineSlotResult {
  appointmentId: string;
  paymentId: string;
  razorpayOrderId: string;
  razorpayKeyId: string | null;
  checkoutMode: "RAZORPAY_LIVE" | "TEST_SANDBOX";
  amountPaise: number;
  currency: string;
  holdExpiresAt: string;
  startsAt: string;
  endsAt: string;
  doctorName: string;
  clinicName: string;
  serviceName: string;
}

export interface ConfirmedBookingTicketDTO {
  appointmentId: string;
  tokenLabel: string;
  startsAt: string;
  endsAt: string;
  status: string;
  doctorName: string;
  clinicName: string;
  clinicSlug: string;
  clinicAddress: string | null;
  clinicPhone: string | null;
  serviceName: string;
  bookingFeePaise: number;
  serviceFeePaise: number;
  patientName: string;
}

const DEFAULT_FALLBACK_HOURS = new Map<
  number,
  Array<{ startMinute: number; endMinute: number }>
>([
  [1, [{ startMinute: 9 * 60, endMinute: 18 * 60 }]],
  [2, [{ startMinute: 9 * 60, endMinute: 18 * 60 }]],
  [3, [{ startMinute: 9 * 60, endMinute: 18 * 60 }]],
  [4, [{ startMinute: 9 * 60, endMinute: 18 * 60 }]],
  [5, [{ startMinute: 9 * 60, endMinute: 18 * 60 }]],
  [6, [{ startMinute: 9 * 60, endMinute: 14 * 60 }]],
]);

/**
 * Formats an instant into YYYY-MM-DD in a clinic's IANA timezone cleanly.
 */
export function toClinicDateIso(instant: Date, timezone = "Asia/Kolkata"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

/**
 * Computes UTC offset in milliseconds at a given instant for any IANA timezone.
 */
function getTimezoneOffsetMs(instant: Date, timezone: string): number {
  if (timezone === "Asia/Kolkata") return 330 * 60 * 1000;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(instant);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  const asUtc = Date.UTC(
    map.year,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    map.hour === 24 ? 0 : map.hour ?? 0,
    map.minute ?? 0,
    map.second ?? 0
  );
  return asUtc - instant.getTime();
}

/**
 * Converts clinic local `YYYY-MM-DD` + `minutesFromMidnight` into exact UTC Date.
 */
export function clinicLocalMinutesToUtc(
  dateIso: string,
  minutesFromMidnight: number,
  timezone = "Asia/Kolkata"
): Date {
  const [y, m, d] = dateIso.split("-").map(Number);
  const h = Math.floor(minutesFromMidnight / 60);
  const min = minutesFromMidnight % 60;
  const approxUtc = new Date(Date.UTC(y, m - 1, d, h, min, 0, 0));
  const offsetMs = getTimezoneOffsetMs(approxUtc, timezone);
  return new Date(approxUtc.getTime() - offsetMs);
}

export function addDaysToDateIso(dateIso: string, days: number): string {
  const dt = new Date(`${dateIso}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function getDayOfWeekFromIso(dateIso: string): number {
  return new Date(`${dateIso}T00:00:00.000Z`).getUTCDay();
}

function minutesToSlotLabel(mins: number): string {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function classifyPeriod(mins: number): "morning" | "afternoon" | "evening" {
  if (mins < 12 * 60) return "morning";
  if (mins < 17 * 60) return "afternoon";
  return "evening";
}

function extractStoredGoogleReviews(
  meta: unknown
): DoctorGoogleReviewDTO[] {
  if (!meta || typeof meta !== "object") return [];
  const raw = (meta as Record<string, unknown>).googleReviews;
  if (!Array.isArray(raw)) return [];
  const clean: DoctorGoogleReviewDTO[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.text !== "string" || !obj.text.trim()) continue;
    clean.push({
      author: typeof obj.author === "string" ? obj.author : "Verified patient",
      rating: typeof obj.rating === "number" ? Math.min(5, Math.max(1, obj.rating)) : 5,
      relativeTime:
        typeof obj.relativeTime === "string" ? obj.relativeTime : "Recent review",
      text: obj.text.trim(),
    });
  }
  return clean;
}

export async function getPrimaryDoctorSlugByClinicSlug(
  clinicSlug: string
): Promise<string | null> {
  const key = `clinic-primary:${clinicSlug.toLowerCase()}`;
  const hit = doctorPublicCache.get(key);
  if (hit.found) {
    return (hit.value as string | null) ?? null;
  }

  const clinic = await prisma.clinic.findFirst({
    where: {
      slug: clinicSlug,
      deletedAt: null,
      isPubliclyListed: true,
    },
    select: {
      doctorAssignments: {
        where: { isActive: true, doctor: { deletedAt: null } },
        orderBy: [{ isPrimaryClinic: "desc" }, { createdAt: "asc" }],
        take: 1,
        select: { doctor: { select: { slug: true } } },
      },
    },
  });

  const slug = clinic?.doctorAssignments[0]?.doctor.slug ?? null;
  doctorPublicCache.set(key, slug, 5 * 60 * 1000);
  return slug;
}

/**
 * Fetches public doctor profile, clinic contact details, Google rating metadata,
 * offered service durations, and 7-day sitting hours via ShardedLRUCache + Singleflight.
 */
export async function getDoctorPublicProfileBySlug(
  slug: string
): Promise<DoctorPublicProfileDTO | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  const result = await doctorPublicCache.getOrLoad(
    `slug:${cleanSlug}`,
    async () => {
      const doc = await prisma.doctorProfile.findFirst({
        where: { slug: cleanSlug, deletedAt: null },
        select: {
          id: true,
          slug: true,
          displayName: true,
          qualifications: true,
          specialty: true,
          registrationNumber: true,
          bio: true,
          avatarUrl: true,
          consultationFeePaise: true,
          defaultSlotBufferMinutes: true,
          advanceBookingDays: true,
          isAcceptingBookings: true,
          googleRating: true,
          googleReviewCount: true,
          metadata: true,
          clinicAssignments: {
            where: {
              isActive: true,
              clinic: { deletedAt: null, isPubliclyListed: true },
            },
            orderBy: [{ isPrimaryClinic: "desc" }, { createdAt: "asc" }],
            take: 1,
            select: {
              cabinLabel: true,
              clinic: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  tagline: true,
                  phone: true,
                  email: true,
                  websiteUrl: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: true,
                  state: true,
                  postalCode: true,
                  timezone: true,
                  bookingFeePaise: true,
                  cancellationCutoffHours: true,
                  googleRating: true,
                  googleReviewCount: true,
                  metadata: true,
                  subscription: {
                    select: { planTier: true, status: true, trialEndsAt: true },
                  },
                },
              },
            },
          },
        },
      });

      const assignment = doc?.clinicAssignments[0];
      if (!doc || !assignment) return null;
      const clinic = assignment.clinic;

      const [serviceRows, scheduleRows] = await Promise.all([
        prisma.service.findMany({
          where: { clinicId: clinic.id, doctorId: doc.id, isActive: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            name: true,
            description: true,
            durationMinutes: true,
            bufferAfterMinutes: true,
            pricePaise: true,
          },
        }),
        prisma.weeklySchedule.findMany({
          where: { clinicId: clinic.id, doctorId: doc.id, isActive: true },
          orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
          select: {
            dayOfWeek: true,
            startMinute: true,
            endMinute: true,
            isActive: true,
          },
        }),
      ]);

      const sub = clinic.subscription;
      const subOpen = Boolean(
        sub &&
          (sub.status === "ACTIVE" ||
            (sub.status === "TRIALING" && sub.trialEndsAt > new Date()))
      );

      const services: DoctorPublicServiceDTO[] =
        serviceRows.length > 0
          ? serviceRows
          : [
              {
                id: null,
                name: "Standard Consultation",
                description: "In-person clinical evaluation & prescription",
                durationMinutes: 15,
                bufferAfterMinutes: doc.defaultSlotBufferMinutes,
                pricePaise: doc.consultationFeePaise,
              },
            ];

      const docReviews = extractStoredGoogleReviews(doc.metadata);
      const clinicReviews =
        docReviews.length > 0
          ? docReviews
          : extractStoredGoogleReviews(clinic.metadata);

      const dto: DoctorPublicProfileDTO = {
        doctor: {
          id: doc.id,
          slug: doc.slug,
          displayName: doc.displayName,
          qualifications: doc.qualifications,
          specialty: doc.specialty,
          registrationNumber: doc.registrationNumber,
          bio: doc.bio,
          avatarUrl: doc.avatarUrl,
          consultationFeePaise: doc.consultationFeePaise,
          defaultSlotBufferMinutes: doc.defaultSlotBufferMinutes,
          advanceBookingDays: doc.advanceBookingDays,
          isAcceptingBookings: doc.isAcceptingBookings,
          googleRating: doc.googleRating ?? clinic.googleRating,
          googleReviewCount: doc.googleReviewCount || clinic.googleReviewCount,
          googleReviews: clinicReviews,
        },
        clinic: {
          id: clinic.id,
          slug: clinic.slug,
          name: clinic.name,
          tagline: clinic.tagline,
          phone: clinic.phone,
          email: clinic.email,
          websiteUrl: clinic.websiteUrl,
          addressLine1: clinic.addressLine1,
          addressLine2: clinic.addressLine2,
          city: clinic.city,
          state: clinic.state,
          postalCode: clinic.postalCode,
          timezone: clinic.timezone || "Asia/Kolkata",
          bookingFeePaise: clinic.bookingFeePaise,
          cancellationCutoffHours: clinic.cancellationCutoffHours,
          googleRating: clinic.googleRating,
          googleReviewCount: clinic.googleReviewCount,
          cabinLabel: assignment.cabinLabel,
          acceptingOnlineBookings: doc.isAcceptingBookings && subOpen,
        },
        services,
        weeklySchedules: scheduleRows,
      };

      return dto;
    },
    5 * 60 * 1000
  );

  return (result as DoctorPublicProfileDTO | null) ?? null;
}

/**
 * Computes continuous non-overlapping 7-day availability for a specific service duration
 * using ONE batch SQL read + ShardedLRUCache + Singleflight coalescing.
 */
export async function getDoctorSevenDayAvailability(params: {
  doctorId: string;
  clinicId: string;
  timezone: string;
  durationMinutes: number;
  bufferMinutes: number;
  weeklySchedules: DoctorPublicProfileDTO["weeklySchedules"];
  startDateIso?: string;
}): Promise<DayAvailabilitySnapshot[]> {
  const startDateIso =
    params.startDateIso ?? toClinicDateIso(new Date(), params.timezone);
  const cacheKey = `avail:${params.doctorId}:${startDateIso}:${params.durationMinutes}:${params.bufferMinutes}`;

  return availabilityCache.getOrLoad(
    cacheKey,
    async () => {
      const endDateIso = addDaysToDateIso(startDateIso, 7);
      const windowStartUtc = clinicLocalMinutesToUtc(
        startDateIso,
        0,
        params.timezone
      );
      const windowEndUtc = clinicLocalMinutesToUtc(
        endDateIso,
        0,
        params.timezone
      );
      const now = new Date();
      // Give a small 10-minute grace lead for same-day bookings.
      const earliestBookableMs = now.getTime() + 10 * 60 * 1000;

      const [overrides, blocks, busyRows] = await Promise.all([
        prisma.scheduleOverride.findMany({
          where: {
            clinicId: params.clinicId,
            doctorId: params.doctorId,
            overrideDate: {
              gte: new Date(`${startDateIso}T00:00:00.000Z`),
              lt: new Date(`${endDateIso}T00:00:00.000Z`),
            },
          },
          select: {
            overrideDate: true,
            isDayOff: true,
            startMinute: true,
            endMinute: true,
            reason: true,
          },
        }),
        prisma.calendarBlock.findMany({
          where: {
            clinicId: params.clinicId,
            doctorId: params.doctorId,
            endsAt: { gt: windowStartUtc },
            startsAt: { lt: windowEndUtc },
          },
          select: { startsAt: true, endsAt: true },
        }),
        prisma.appointment.findMany({
          where: {
            doctorId: params.doctorId,
            endsAt: { gt: windowStartUtc },
            startsAt: { lt: windowEndUtc },
            OR: [
              { status: { in: ["CONFIRMED", "CHECKED_IN", "IN_CONSULTATION"] } },
              { status: "HELD", holdExpiresAt: { gt: now } },
            ],
          },
          select: { startsAt: true, endsAt: true },
        }),
      ]);

      const overrideMap = new Map<string, (typeof overrides)[number]>();
      for (const ov of overrides) {
        overrideMap.set(ov.overrideDate.toISOString().slice(0, 10), ov);
      }

      const busyIntervals: Array<[number, number]> = [
        ...busyRows.map((b) => [b.startsAt.getTime(), b.endsAt.getTime()] as [number, number]),
        ...blocks.map((b) => [b.startsAt.getTime(), b.endsAt.getTime()] as [number, number]),
      ];

      const stepMinutes = Math.max(5, params.durationMinutes + params.bufferMinutes);
      const durationMs = params.durationMinutes * 60 * 1000;
      const hasConfiguredSchedules = params.weeklySchedules.length > 0;

      const days: DayAvailabilitySnapshot[] = [];

      for (let dOffset = 0; dOffset < 7; dOffset++) {
        const dateIso = addDaysToDateIso(startDateIso, dOffset);
        const dow = getDayOfWeekFromIso(dateIso);
        const override = overrideMap.get(dateIso);

        if (override?.isDayOff) {
          days.push({
            dateIso,
            dayOfWeek: dow,
            isOpen: false,
            reasonClosed: override.reason ?? "Doctor unavailable",
            windowLabel: null,
            slots: [],
          });
          continue;
        }

        let windows: Array<{ startMinute: number; endMinute: number }>;
        if (
          override &&
          override.startMinute !== null &&
          override.endMinute !== null &&
          override.endMinute > override.startMinute
        ) {
          windows = [
            { startMinute: override.startMinute, endMinute: override.endMinute },
          ];
        } else if (hasConfiguredSchedules) {
          windows = params.weeklySchedules
            .filter((w) => w.dayOfWeek === dow && w.isActive)
            .map((w) => ({
              startMinute: w.startMinute,
              endMinute: w.endMinute,
            }));
        } else {
          windows = DEFAULT_FALLBACK_HOURS.get(dow) ?? [];
        }

        if (windows.length === 0) {
          days.push({
            dateIso,
            dayOfWeek: dow,
            isOpen: false,
            reasonClosed: "Closed",
            windowLabel: null,
            slots: [],
          });
          continue;
        }

        const windowLabel = windows
          .map(
            (w) =>
              `${minutesToSlotLabel(w.startMinute)}–${minutesToSlotLabel(w.endMinute)}`
          )
          .join(" · ");

        const daySlots: DayAvailabilitySnapshot["slots"] = [];
        for (const win of windows) {
          for (
            let min = win.startMinute;
            min + params.durationMinutes <= win.endMinute;
            min += stepMinutes
          ) {
            const slotStart = clinicLocalMinutesToUtc(
              dateIso,
              min,
              params.timezone
            );
            const startMs = slotStart.getTime();
            if (startMs < earliestBookableMs) continue;

            const endMs = startMs + durationMs;
            const overlaps = busyIntervals.some(
              ([bStart, bEnd]) => bStart < endMs && bEnd > startMs
            );
            if (!overlaps) {
              daySlots.push({
                startsAt: new Date(startMs).toISOString(),
                endsAt: new Date(endMs).toISOString(),
                label: minutesToSlotLabel(min),
                period: classifyPeriod(min),
              });
            }
          }
        }

        days.push({
          dateIso,
          dayOfWeek: dow,
          isOpen: true,
          reasonClosed: null,
          windowLabel,
          slots: daySlots,
        });
      }

      return days;
    },
    30_000
  );
}

/**
 * Acquires an atomic 7-minute HELD slot under PostgreSQL `btree_gist` exclusion
 * and initializes the Razorpay Direct / Route payment order.
 */
export async function holdOnlineAppointmentSlot(params: {
  actorUserId: string;
  actorEmail: string;
  actorName: string | null;
  doctorSlug: string;
  serviceId?: string | null;
  dependentProfileId?: string | null;
  startsAtIso: string;
  notes?: string;
  patientPhone?: string;
}): Promise<HoldOnlineSlotResult> {
  const profile = await getDoctorPublicProfileBySlug(params.doctorSlug);
  if (!profile) {
    throw new BookingEngineError(
      "DOCTOR_NOT_FOUND",
      "Doctor profile could not be found.",
      404
    );
  }
  if (!profile.clinic.acceptingOnlineBookings) {
    throw new BookingEngineError(
      "CLINIC_UNAVAILABLE",
      "This doctor is not accepting online bookings right now.",
      403
    );
  }

  await assertClinicEntitlement(profile.clinic.id, {
    feature: "ONLINE_BOOKING",
    requireWrite: true,
    checkNewBookingQuota: true,
  });

  const chosenService =
    (params.serviceId
      ? profile.services.find((s) => s.id === params.serviceId)
      : profile.services[0]) ?? profile.services[0];

  const startsAt = new Date(params.startsAtIso);
  if (Number.isNaN(startsAt.getTime())) {
    throw new BookingEngineError("INVALID_SLOT", "Invalid slot timestamp.", 400);
  }

  const now = new Date();
  if (startsAt.getTime() < now.getTime() - 2 * 60 * 1000) {
    throw new BookingEngineError(
      "INVALID_SLOT",
      "Selected appointment slot is in the past.",
      400
    );
  }

  const endsAt = new Date(
    startsAt.getTime() + chosenService.durationMinutes * 60 * 1000
  );
  const localDateIso = toClinicDateIso(startsAt, profile.clinic.timezone);

  // Validate against doctor's published 7-day sitting hours before holding.
  const availability = await getDoctorSevenDayAvailability({
    doctorId: profile.doctor.id,
    clinicId: profile.clinic.id,
    timezone: profile.clinic.timezone,
    durationMinutes: chosenService.durationMinutes,
    bufferMinutes:
      chosenService.bufferAfterMinutes || profile.doctor.defaultSlotBufferMinutes,
    weeklySchedules: profile.weeklySchedules,
    startDateIso: localDateIso,
  });

  const dayBucket = availability.find((d) => d.dateIso === localDateIso);
  const validMatch = dayBucket?.slots.some(
    (s) => Math.abs(new Date(s.startsAt).getTime() - startsAt.getTime()) < 1000
  );
  if (!validMatch) {
    throw new BookingEngineError(
      "SLOT_CONFLICT",
      "This slot is no longer open. Choose another available time.",
      409
    );
  }

  // Prevent spam hold flooding: cap 2 active HELD locks per patient account.
  const activeUserHolds = await prisma.appointment.count({
    where: {
      bookedByUserId: params.actorUserId,
      status: "HELD",
      holdExpiresAt: { gt: now },
    },
  });
  if (activeUserHolds >= 2) {
    throw new BookingEngineError(
      "TOO_MANY_HOLDS",
      "You already have active slot holds in progress. Complete or release one first.",
      429
    );
  }

  const holdExpiresAt = new Date(now.getTime() + 7 * 60 * 1000);
  const queueDate = new Date(`${localDateIso}T00:00:00.000Z`);
  const bookingFeePaise = Math.max(100, profile.clinic.bookingFeePaise);

  let createdAppointmentId = "";
  let resolvedPatientName = params.actorName ?? params.actorEmail.split("@")[0] ?? "Patient";

  try {
    createdAppointmentId = await prisma.$transaction(
      async (tx) => {
        // Lazy cleanup of expired HELD rows so btree_gist excludes only live active holds.
        await tx.$executeRaw`
          UPDATE "appointments"
          SET "status" = 'EXPIRED', "updatedAt" = now()
          WHERE "doctorId" = ${profile.doctor.id}
            AND "status" = 'HELD'
            AND "holdExpiresAt" IS NOT NULL
            AND "holdExpiresAt" <= now()
        `;

        // Resolve or create global PatientProfile (+ optional dependent verification).
        let selfProfile = await tx.patientProfile.findUnique({
          where: { userId: params.actorUserId },
          select: {
            id: true,
            fullName: true,
            email: true,
            phoneHash: true,
            phoneEncrypted: true,
            dateOfBirth: true,
            sex: true,
            bloodGroup: true,
          },
        });

        if (!selfProfile) {
          selfProfile = await tx.patientProfile.create({
            data: {
              userId: params.actorUserId,
              fullName: resolvedPatientName,
              email: params.actorEmail,
            },
            select: {
              id: true,
              fullName: true,
              email: true,
              phoneHash: true,
              phoneEncrypted: true,
              dateOfBirth: true,
              sex: true,
              bloodGroup: true,
            },
          });
        }

        let targetProfile = selfProfile;
        if (params.dependentProfileId) {
          const dep = await tx.patientProfile.findFirst({
            where: {
              id: params.dependentProfileId,
              guardianProfileId: selfProfile.id,
              deletedAt: null,
            },
            select: {
              id: true,
              fullName: true,
              email: true,
              phoneHash: true,
              phoneEncrypted: true,
              dateOfBirth: true,
              sex: true,
              bloodGroup: true,
            },
          });
          if (dep) targetProfile = dep;
        }
        resolvedPatientName = targetProfile.fullName;

        let clinicPatient = await tx.clinicPatient.findUnique({
          where: {
            clinicId_patientProfileId: {
              clinicId: profile.clinic.id,
              patientProfileId: targetProfile.id,
            },
          },
          select: { id: true },
        });

        if (!clinicPatient) {
          const phoneClean = params.patientPhone?.trim();
          clinicPatient = await tx.clinicPatient.create({
            data: {
              clinicId: profile.clinic.id,
              patientProfileId: targetProfile.id,
              fullName: targetProfile.fullName,
              email: targetProfile.email ?? params.actorEmail,
              phoneHash: phoneClean ? hashPhone(phoneClean) : targetProfile.phoneHash,
              phoneEncrypted: phoneClean
                ? encryptPhi(phoneClean)
                : targetProfile.phoneEncrypted,
              dateOfBirth: targetProfile.dateOfBirth,
              sex: targetProfile.sex,
              bloodGroup: targetProfile.bloodGroup,
            },
            select: { id: true },
          });
        }

        const appt = await tx.appointment.create({
          data: {
            clinicId: profile.clinic.id,
            doctorId: profile.doctor.id,
            serviceId: chosenService.id,
            clinicPatientId: clinicPatient.id,
            bookedByUserId: params.actorUserId,
            bookingSource: "ONLINE_PAID",
            feeSettlementMethod: "RAZORPAY_ONLINE",
            status: "HELD",
            startsAt,
            endsAt,
            holdExpiresAt,
            idempotencyKey: `hold_${crypto.randomUUID()}`,
            queueDate,
            cabinLabel: profile.clinic.cabinLabel,
            bookingFeePaise,
            serviceFeePaise: chosenService.pricePaise,
            notes: params.notes?.trim() || null,
          },
          select: { id: true },
        });

        return appt.id;
      },
      { timeout: 15000 }
    );
  } catch (err) {
    if (err instanceof EntitlementError || err instanceof BookingEngineError) {
      throw err;
    }
    if (
      err instanceof Prisma.PrismaClientKnownRequestError ||
      (err instanceof Error &&
        /23P01|appointments_single_person_slot_excl|exclusion constraint/i.test(
          err.message
        ))
    ) {
      throw new BookingEngineError(
        "SLOT_CONFLICT",
        "Another patient just locked this exact slot. Pick another open time.",
        409
      );
    }
    throw err;
  }

  // Create Razorpay order outside DB transaction cleanly (rolling back HELD if gateway init fails).
  try {
    const payout = await prisma.clinicPayoutAccount.findUnique({
      where: { clinicId: profile.clinic.id },
      select: { linkedAccountId: true, payoutEnabled: true },
    });

    const gatewayOrder = await createPlatformBookingOrder({
      amountPaise: bookingFeePaise,
      receipt: `cliniq_${createdAppointmentId}`,
      notes: {
        appointmentId: createdAppointmentId,
        clinicId: profile.clinic.id,
        doctorId: profile.doctor.id,
        patientName: resolvedPatientName,
      },
      routeAccountId: payout?.payoutEnabled ? payout.linkedAccountId : null,
      clinicTransferPaise: 0,
    });

    const payment = await prisma.payment.create({
      data: {
        clinicId: profile.clinic.id,
        appointmentId: createdAppointmentId,
        payerUserId: params.actorUserId,
        kind: "BOOKING_FEE",
        status: "CREATED",
        amountPaise: bookingFeePaise,
        currency: gatewayOrder.currency,
        razorpayOrderId: gatewayOrder.orderId,
        metadata: {
          checkoutMode: gatewayOrder.checkoutMode,
        },
      },
      select: { id: true },
    });

    await recordAuditLog({
      clinicId: profile.clinic.id,
      actorUserId: params.actorUserId,
      action: "ONLINE_SLOT_HELD",
      resourceType: "Appointment",
      resourceId: createdAppointmentId,
      details: {
        doctorId: profile.doctor.id,
        startsAt: startsAt.toISOString(),
        bookingFeePaise,
        checkoutMode: gatewayOrder.checkoutMode,
      },
    });

    publishDoctorSlotUpdate(profile.doctor.id, localDateIso);

    return {
      appointmentId: createdAppointmentId,
      paymentId: payment.id,
      razorpayOrderId: gatewayOrder.orderId,
      razorpayKeyId: gatewayOrder.keyId,
      checkoutMode: gatewayOrder.checkoutMode,
      amountPaise: bookingFeePaise,
      currency: gatewayOrder.currency,
      holdExpiresAt: holdExpiresAt.toISOString(),
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      doctorName: profile.doctor.displayName,
      clinicName: profile.clinic.name,
      serviceName: chosenService.name,
    };
  } catch (gatewayErr) {
    // Release orphan HELD slot immediately if Razorpay order creation failed.
    await prisma.appointment
      .update({
        where: { id: createdAppointmentId },
        data: { status: "EXPIRED" },
      })
      .catch(() => {});
    publishDoctorSlotUpdate(profile.doctor.id, localDateIso);
    throw gatewayErr;
  }
}

/**
 * Transitions a HELD slot + Payment into CONFIRMED atomically after verifying Razorpay
 * HMAC-SHA256 signature (or explicit sandbox verification in local dev).
 */
export async function confirmOnlineBookingPayment(params: {
  appointmentId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  actorUserId?: string;
  viaWebhook?: boolean;
}): Promise<ConfirmedBookingTicketDTO> {
  const payment = await prisma.payment.findFirst({
    where: {
      appointmentId: params.appointmentId,
      razorpayOrderId: params.razorpayOrderId,
    },
    include: {
      appointment: {
        include: {
          clinic: true,
          doctor: { select: { id: true, displayName: true } },
          service: { select: { name: true } },
          clinicPatient: { select: { fullName: true } },
        },
      },
    },
  });

  if (!payment || !payment.appointment) {
    throw new BookingEngineError(
      "UNAUTHORIZED_HOLD",
      "Payment order does not match this slot reservation.",
      404
    );
  }

  const appt = payment.appointment;
  if (
    !params.viaWebhook &&
    params.actorUserId &&
    appt.bookedByUserId !== params.actorUserId
  ) {
    throw new BookingEngineError(
      "UNAUTHORIZED_HOLD",
      "You cannot confirm another patient's slot hold.",
      403
    );
  }

  const meta =
    payment.metadata && typeof payment.metadata === "object"
      ? (payment.metadata as Record<string, unknown>)
      : {};
  const isTestSandboxOrder =
    allowBookingSandboxFallback() && meta.checkoutMode === "TEST_SANDBOX";

  if (!params.viaWebhook && !isTestSandboxOrder) {
    const valid = verifyRazorpayPaymentSignature({
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
      razorpaySignature: params.razorpaySignature ?? "",
    });
    if (!valid) {
      throw new BookingEngineError(
        "PAYMENT_VERIFICATION_FAILED",
        "Payment signature verification failed.",
        400
      );
    }
  }

  if (appt.status === "CONFIRMED" || appt.status === "CHECKED_IN" || appt.status === "IN_CONSULTATION") {
    return {
      appointmentId: appt.id,
      tokenLabel: appt.tokenLabel ?? "A-01",
      startsAt: appt.startsAt.toISOString(),
      endsAt: appt.endsAt.toISOString(),
      status: appt.status,
      doctorName: appt.doctor.displayName,
      clinicName: appt.clinic.name,
      clinicSlug: appt.clinic.slug,
      clinicAddress: [appt.clinic.addressLine1, appt.clinic.city].filter(Boolean).join(", ") || null,
      clinicPhone: appt.clinic.phone,
      serviceName: appt.service?.name ?? "Consultation",
      bookingFeePaise: appt.bookingFeePaise,
      serviceFeePaise: appt.serviceFeePaise,
      patientName: appt.clinicPatient.fullName,
    };
  }

  if (appt.status !== "HELD") {
    throw new BookingEngineError(
      "HOLD_EXPIRED",
      "This reservation hold has already expired or been released.",
      409
    );
  }

  const confirmed = await prisma.$transaction(
    async (tx) => {
      const queueAgg = await tx.appointment.aggregate({
        where: { clinicId: appt.clinicId, queueDate: appt.queueDate },
        _max: { tokenNumber: true, queueOrder: true },
      });
      const nextToken = (queueAgg._max.tokenNumber ?? 0) + 1;
      const nextOrder = (queueAgg._max.queueOrder ?? 0) + 1;
      const tokenLabel = `A-${String(nextToken).padStart(2, "0")}`;

      const claimRes = await tx.appointment.updateMany({
        where: { id: appt.id, status: "HELD" },
        data: {
          status: "CONFIRMED",
          holdExpiresAt: null,
          tokenNumber: nextToken,
          tokenLabel,
          queueOrder: nextOrder,
        },
      });
      if (claimRes.count !== 1) {
        throw new BookingEngineError(
          "HOLD_EXPIRED",
          "This reservation hold has already expired or been updated.",
          409
        );
      }

      const updatedAppt = await tx.appointment.findUniqueOrThrow({
        where: { id: appt.id },
        select: {
          id: true,
          tokenLabel: true,
          startsAt: true,
          endsAt: true,
          status: true,
        },
      });

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "CAPTURED",
          razorpayPaymentId: params.razorpayPaymentId,
          razorpaySignature: params.razorpaySignature ?? null,
          paidAt: new Date(),
        },
      });

      await tx.clinicSubscription.updateMany({
        where: { clinicId: appt.clinicId, planTier: "TRIAL" },
        data: { trialBookingsUsed: { increment: 1 } },
      });

      return updatedAppt;
    },
    { timeout: 15000 }
  );

  await recordAuditLog({
    clinicId: appt.clinicId,
    actorUserId: params.actorUserId ?? appt.bookedByUserId ?? undefined,
    action: "ONLINE_BOOKING_CONFIRMED",
    resourceType: "Appointment",
    resourceId: appt.id,
    details: {
      tokenLabel: confirmed.tokenLabel,
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
      bookingFeePaise: appt.bookingFeePaise,
    },
  });

  const dateIso = appt.queueDate.toISOString().slice(0, 10);
  invalidateClinicPatientIndex(appt.clinicId);
  publishDoctorSlotUpdate(appt.doctorId, dateIso);
  void publishClinicTvUpdate(appt.clinicId, appt.queueDate);

  return {
    appointmentId: confirmed.id,
    tokenLabel: confirmed.tokenLabel ?? "A-01",
    startsAt: confirmed.startsAt.toISOString(),
    endsAt: confirmed.endsAt.toISOString(),
    status: confirmed.status,
    doctorName: appt.doctor.displayName,
    clinicName: appt.clinic.name,
    clinicSlug: appt.clinic.slug,
    clinicAddress:
      [appt.clinic.addressLine1, appt.clinic.city].filter(Boolean).join(", ") ||
      null,
    clinicPhone: appt.clinic.phone,
    serviceName: appt.service?.name ?? "Consultation",
    bookingFeePaise: appt.bookingFeePaise,
    serviceFeePaise: appt.serviceFeePaise,
    patientName: appt.clinicPatient.fullName,
  };
}

/**
 * Releases a patient's active HELD slot cleanly when checkout is cancelled.
 */
export async function releaseOnlineBookingHold(params: {
  appointmentId: string;
  actorUserId: string;
}): Promise<{ released: boolean }> {
  const appt = await prisma.appointment.findUnique({
    where: { id: params.appointmentId },
    select: {
      id: true,
      doctorId: true,
      clinicId: true,
      bookedByUserId: true,
      status: true,
      queueDate: true,
    },
  });

  if (!appt || appt.bookedByUserId !== params.actorUserId) {
    throw new BookingEngineError(
      "UNAUTHORIZED_HOLD",
      "Hold record not found for your account.",
      404
    );
  }

  if (appt.status !== "HELD") {
    return { released: false };
  }

  await prisma.$transaction([
    prisma.appointment.update({
      where: { id: appt.id },
      data: { status: "EXPIRED" },
    }),
    prisma.payment.updateMany({
      where: { appointmentId: appt.id, status: "CREATED" },
      data: { status: "FAILED" },
    }),
  ]);

  publishDoctorSlotUpdate(appt.doctorId, appt.queueDate.toISOString().slice(0, 10));

  return { released: true };
}
