import "server-only";
import type { ClinicSubscription } from "@prisma/client";
import { prisma } from "@/lib/db";
import type {
  EffectiveSubscriptionStatus,
  EntitlementSnapshot,
  PlanFeatureKey,
} from "@/lib/entitlement-types";

export class EntitlementError extends Error {
  readonly code:
    | "SUBSCRIPTION_NOT_FOUND"
    | "TRIAL_EXPIRED"
    | "UPGRADE_REQUIRED"
    | "BOOKING_QUOTA_REACHED"
    | "SEAT_LIMIT_REACHED";
  readonly statusCode: number;
  readonly feature?: PlanFeatureKey;

  constructor(
    code: EntitlementError["code"],
    message: string,
    feature?: PlanFeatureKey
  ) {
    super(message);
    this.name = "EntitlementError";
    this.code = code;
    this.statusCode = 403;
    this.feature = feature;
  }
}

const PRO_ONLY_FEATURES = new Set<PlanFeatureKey>([
  "VOICE_AI_NIKO",
  "WAITING_ROOM_TV",
  "DIRECT_EMAIL_RX",
  "FULL_DATA_EXPORT",
  "UNLIMITED_BOOKINGS",
  "GOOGLE_REVIEWS_SYNC",
]);

/**
 * Computes live subscription state, enforcing Day 8 read-only grace mode on expired trials.
 */
export function evaluateSubscription(
  sub: ClinicSubscription,
  now: Date = new Date()
): EntitlementSnapshot {
  const isProTier = sub.planTier === "PRO" || sub.planTier === "ENTERPRISE";

  let effectiveStatus: EffectiveSubscriptionStatus = sub.status;
  if (sub.planTier === "TRIAL" && now >= sub.trialEndsAt) {
    effectiveStatus = "EXPIRED_READ_ONLY";
  } else if (
    isProTier &&
    sub.currentPeriodEnd &&
    now > sub.currentPeriodEnd &&
    sub.status === "ACTIVE"
  ) {
    effectiveStatus = "PAST_DUE";
  }

  const writeAllowed =
    effectiveStatus === "ACTIVE" || effectiveStatus === "TRIALING";
  const readOnlyMode = !writeAllowed;
  const hasProActive = isProTier && effectiveStatus === "ACTIVE";
  const msRemaining = Math.max(0, sub.trialEndsAt.getTime() - now.getTime());
  const daysLeftInTrial = Math.ceil(msRemaining / (24 * 60 * 60 * 1000));

  const features: Record<PlanFeatureKey, boolean> = {
    ONLINE_BOOKING: writeAllowed,
    VOICE_AI_NIKO: hasProActive,
    WAITING_ROOM_TV: hasProActive,
    DIRECT_EMAIL_RX: hasProActive,
    FULL_DATA_EXPORT: hasProActive,
    UNLIMITED_BOOKINGS: hasProActive,
    GOOGLE_REVIEWS_SYNC: hasProActive,
  };

  return {
    planTier: sub.planTier,
    status: effectiveStatus,
    writeAllowed,
    readOnlyMode,
    daysLeftInTrial,
    trialEndsAt: sub.trialEndsAt.toISOString(),
    maxDoctors: sub.maxDoctors + sub.extraDoctorSeats,
    maxStaff: sub.maxStaff + sub.extraStaffSeats,
    trialBookingQuota: sub.trialBookingQuota,
    trialBookingsUsed: sub.trialBookingsUsed,
    features,
  };
}

/**
 * Fetches live clinic subscription, marks expired trials EXPIRED_READ_ONLY, and returns snapshot.
 */
export async function getClinicEntitlements(
  clinicId: string
): Promise<EntitlementSnapshot> {
  const sub = await prisma.clinicSubscription.findUnique({
    where: { clinicId },
  });
  if (!sub) {
    throw new EntitlementError(
      "SUBSCRIPTION_NOT_FOUND",
      "No clinic subscription record found."
    );
  }

  const snapshot = evaluateSubscription(sub);
  if (
    sub.status === "TRIALING" &&
    snapshot.status === "EXPIRED_READ_ONLY"
  ) {
    await prisma.clinicSubscription.update({
      where: { id: sub.id },
      data: { status: "EXPIRED_READ_ONLY" },
    });
  }
  return snapshot;
}

/**
 * Server-side guard ensuring clinic has active entitlement for the requested write/feature.
 */
export async function assertClinicEntitlement(
  clinicId: string,
  options: {
    feature?: PlanFeatureKey;
    requireWrite?: boolean;
    checkNewBookingQuota?: boolean;
  } = {}
): Promise<EntitlementSnapshot> {
  const snapshot = await getClinicEntitlements(clinicId);

  // Full data export on expired trials stays readable only for Pro subscriptions,
  // or future legal portability if explicitly permitted by Pro tier.
  if (options.requireWrite !== false && snapshot.readOnlyMode) {
    throw new EntitlementError(
      "TRIAL_EXPIRED",
      "Your 7-day limited trial has ended. Records remain viewable in read-only mode until you upgrade to Cliniq Pro."
    );
  }

  if (options.feature && !snapshot.features[options.feature]) {
    const code = PRO_ONLY_FEATURES.has(options.feature)
      ? "UPGRADE_REQUIRED"
      : "TRIAL_EXPIRED";
    throw new EntitlementError(
      code,
      "This capability requires an active Cliniq Pro plan.",
      options.feature
    );
  }

  if (
    options.checkNewBookingQuota &&
    snapshot.planTier === "TRIAL" &&
    snapshot.trialBookingsUsed >= snapshot.trialBookingQuota
  ) {
    throw new EntitlementError(
      "BOOKING_QUOTA_REACHED",
      "Trial booking quota reached. Upgrade to Cliniq Pro for unlimited appointments.",
      "UNLIMITED_BOOKINGS"
    );
  }

  return snapshot;
}

/**
 * Enforces configured doctor & staff seat limits on Clinic Pro or Trial plans.
 */
export async function assertSeatAvailable(
  clinicId: string,
  seatType: "DOCTOR" | "STAFF"
): Promise<void> {
  const snapshot = await assertClinicEntitlement(clinicId, { requireWrite: true });

  if (seatType === "DOCTOR") {
    const activeDoctors = await prisma.clinicDoctorAssignment.count({
      where: { clinicId, isActive: true },
    });
    if (activeDoctors >= snapshot.maxDoctors) {
      throw new EntitlementError(
        "SEAT_LIMIT_REACHED",
        `Doctor seat limit (${snapshot.maxDoctors}) reached for your current plan.`
      );
    }
    return;
  }

  const activeStaff = await prisma.clinicMembership.count({
    where: { clinicId, role: "RECEPTION_STAFF", isActive: true },
  });
  if (activeStaff >= snapshot.maxStaff) {
    throw new EntitlementError(
      "SEAT_LIMIT_REACHED",
      `Front-desk staff seat limit (${snapshot.maxStaff}) reached for your current plan.`
    );
  }
}
