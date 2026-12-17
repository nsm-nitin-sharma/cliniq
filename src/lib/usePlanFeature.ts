"use client";

import type {
  EntitlementSnapshot,
  PlanFeatureKey,
} from "@/lib/entitlement-types";
import { FEATURE_LABELS } from "@/lib/entitlement-types";

export function usePlanFeature(entitlements: EntitlementSnapshot) {
  return {
    planTier: entitlements.planTier,
    status: entitlements.status,
    writeAllowed: entitlements.writeAllowed,
    readOnlyMode: entitlements.readOnlyMode,
    daysLeftInTrial: entitlements.daysLeftInTrial,
    maxDoctors: entitlements.maxDoctors,
    maxStaff: entitlements.maxStaff,
    trialBookingQuota: entitlements.trialBookingQuota,
    trialBookingsUsed: entitlements.trialBookingsUsed,
    canUse: (feature: PlanFeatureKey) => Boolean(entitlements.features[feature]),
    featureLabel: (feature: PlanFeatureKey) => FEATURE_LABELS[feature],
  };
}
