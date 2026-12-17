export type PlanFeatureKey =
  | "ONLINE_BOOKING"
  | "VOICE_AI_NIKO"
  | "WAITING_ROOM_TV"
  | "DIRECT_EMAIL_RX"
  | "FULL_DATA_EXPORT"
  | "UNLIMITED_BOOKINGS"
  | "GOOGLE_REVIEWS_SYNC";

export type EffectiveSubscriptionStatus =
  | "TRIALING"
  | "ACTIVE"
  | "PAST_DUE"
  | "EXPIRED_READ_ONLY"
  | "CANCELLED";

export interface EntitlementSnapshot {
  planTier: "TRIAL" | "PRO" | "ENTERPRISE";
  status: EffectiveSubscriptionStatus;
  writeAllowed: boolean;
  readOnlyMode: boolean;
  daysLeftInTrial: number;
  trialEndsAt: string;
  maxDoctors: number;
  maxStaff: number;
  trialBookingQuota: number;
  trialBookingsUsed: number;
  features: Record<PlanFeatureKey, boolean>;
}

export const FEATURE_LABELS: Record<PlanFeatureKey, string> = {
  ONLINE_BOOKING: "Online appointments & booking links",
  VOICE_AI_NIKO: "Voice Agentic AI copilot: Niko",
  WAITING_ROOM_TV: "Live waiting room TV display",
  DIRECT_EMAIL_RX: "Send prescription directly to patients by mail",
  FULL_DATA_EXPORT: "Full control over data",
  UNLIMITED_BOOKINGS: "Unlimited bookings & durations",
  GOOGLE_REVIEWS_SYNC: "Google Reviews profile sync",
};
