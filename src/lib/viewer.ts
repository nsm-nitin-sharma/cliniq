import "server-only";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import type { LandingViewerState } from "@/lib/viewer-types";

/**
 * Resolves a minimal, zero-secret viewer snapshot for the landing page and nav.
 * Never throws or leaks PII/secrets; falls back cleanly to `{ kind: "guest" }`.
 */
export async function getLandingViewer(): Promise<LandingViewerState> {
  const session = await auth().catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return { kind: "guest" };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      image: true,
      tokenVersion: true,
      isSuspended: true,
      deletedAt: true,
      metadata: true,
      clinicMemberships: {
        where: { isActive: true, clinic: { deletedAt: null } },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: {
          role: true,
          clinic: {
            select: {
              name: true,
              subscription: {
                select: { planTier: true, status: true },
              },
            },
          },
        },
      },
      _count: {
        select: {
          bookedAppointments: {
            where: {
              status: { in: ["HELD", "CONFIRMED", "CHECKED_IN"] },
            },
          },
        },
      },
    },
  });

  if (
    !user ||
    user.isSuspended ||
    user.deletedAt !== null ||
    user.tokenVersion !== session.user.tokenVersion
  ) {
    return { kind: "guest" };
  }

  const firstName =
    user.name?.trim().split(/\s+/)[0] || "there";

  const meta =
    user.metadata && typeof user.metadata === "object"
      ? (user.metadata as Record<string, unknown>)
      : {};
  const intent = meta.accountIntent;

  const activeMembership = user.clinicMemberships[0];
  if (intent !== "PATIENT" && activeMembership?.clinic.subscription) {
    return {
      kind: "clinic_member",
      firstName,
      image: user.image,
      role: activeMembership.role,
      clinicName: activeMembership.clinic.name,
      workspacePath:
        activeMembership.role === "RECEPTION_STAFF" ? "/staff" : "/dashboard",
      planTier: activeMembership.clinic.subscription.planTier,
    };
  }

  if (intent === "DOCTOR") {
    if (activeMembership?.clinic.subscription) {
      return {
        kind: "clinic_member",
        firstName,
        image: user.image,
        role: activeMembership.role,
        clinicName: activeMembership.clinic.name,
        workspacePath:
          activeMembership.role === "RECEPTION_STAFF" ? "/staff" : "/dashboard",
        planTier: activeMembership.clinic.subscription.planTier,
      };
    }
    return {
      kind: "doctor_no_plan",
      firstName,
      image: user.image,
    };
  }

  // Default to Patient view if signed in via Patient selector or no clinic intent set.
  return {
    kind: "patient",
    firstName,
    image: user.image,
    upcomingAppointmentsCount: user._count.bookedAppointments,
  };
}
