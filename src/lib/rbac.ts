import "server-only";
import type { ClinicRole, PlatformRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

export type ClinicPermission =
  | "clinic:read"
  | "clinic:write"
  | "team:manage"
  | "billing:manage"
  | "data:export"
  | "schedule:read"
  | "schedule:write"
  | "schedule:write_self"
  | "queue:manage"
  | "appointment:write"
  | "patient:read"
  | "patient:write"
  | "ehr:read"
  | "ehr:write"
  | "rx:email"
  | "voice:use";

const ROLE_CAPABILITIES: Record<ClinicRole, ReadonlySet<ClinicPermission>> = {
  CLINIC_ADMIN: new Set<ClinicPermission>([
    "clinic:read",
    "clinic:write",
    "team:manage",
    "billing:manage",
    "data:export",
    "schedule:read",
    "schedule:write",
    "schedule:write_self",
    "queue:manage",
    "appointment:write",
    "patient:read",
    "patient:write",
    "ehr:read",
    "ehr:write",
    "rx:email",
    "voice:use",
  ]),
  DOCTOR: new Set<ClinicPermission>([
    "clinic:read",
    "schedule:read",
    "schedule:write_self",
    "queue:manage",
    "appointment:write",
    "patient:read",
    "patient:write",
    "ehr:read",
    "ehr:write",
    "rx:email",
    "voice:use",
  ]),
  RECEPTION_STAFF: new Set<ClinicPermission>([
    "clinic:read",
    "schedule:read",
    "queue:manage",
    "appointment:write",
    "patient:read",
    "patient:write",
  ]),
};

export class AuthorizationError extends Error {
  readonly statusCode: 401 | 403;

  constructor(statusCode: 401 | 403, message: string) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
}

export interface AuthenticatedPrincipal {
  userId: string;
  email: string;
  name: string | null;
  image: string | null;
  globalRole: PlatformRole;
}

export interface ClinicActorContext extends AuthenticatedPrincipal {
  clinicId: string;
  clinicSlug: string;
  clinicName: string;
  role: ClinicRole;
  doctorId: string | null;
}

/**
 * Verifies session JWT against live database state (suspension, deletion, tokenVersion).
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedPrincipal> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new AuthorizationError(401, "Google sign-in is required.");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      globalRole: true,
      tokenVersion: true,
      isSuspended: true,
      deletedAt: true,
    },
  });

  if (
    !user ||
    user.isSuspended ||
    user.deletedAt !== null ||
    user.tokenVersion !== session.user.tokenVersion
  ) {
    throw new AuthorizationError(401, "Session is invalid or revoked.");
  }

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    globalRole: user.globalRole,
  };
}

export function hasClinicPermission(
  role: ClinicRole,
  permission: ClinicPermission,
  customPermissions?: unknown
): boolean {
  const override = customPermissions as
    | { allow?: string[]; deny?: string[] }
    | null
    | undefined;
  if (override?.deny?.includes(permission)) return false;
  if (override?.allow?.includes(permission)) return true;
  return ROLE_CAPABILITIES[role].has(permission);
}

/**
 * Fail-closed tenant & capability check across all clinic endpoints and Server Actions.
 */
export async function requireClinicAccess(options: {
  clinicId?: string;
  permission?: ClinicPermission;
}): Promise<ClinicActorContext> {
  const principal = await requireAuthenticatedUser();

  const membership = await prisma.clinicMembership.findFirst({
    where: {
      userId: principal.userId,
      isActive: true,
      ...(options.clinicId ? { clinicId: options.clinicId } : {}),
      clinic: { deletedAt: null },
    },
    orderBy: { createdAt: "asc" },
    include: {
      clinic: {
        select: { id: true, slug: true, name: true },
      },
      user: {
        select: {
          doctorProfile: {
            select: { id: true, deletedAt: true },
          },
        },
      },
    },
  });

  if (!membership) {
    throw new AuthorizationError(
      403,
      "Active clinic workspace membership required."
    );
  }

  if (
    options.permission &&
    !hasClinicPermission(membership.role, options.permission, membership.permissions)
  ) {
    throw new AuthorizationError(
      403,
      `Role ${membership.role} lacks permission: ${options.permission}.`
    );
  }

  const doctorProfile = membership.user.doctorProfile;
  return {
    ...principal,
    clinicId: membership.clinic.id,
    clinicSlug: membership.clinic.slug,
    clinicName: membership.clinic.name,
    role: membership.role,
    doctorId:
      doctorProfile && doctorProfile.deletedAt === null ? doctorProfile.id : null,
  };
}
