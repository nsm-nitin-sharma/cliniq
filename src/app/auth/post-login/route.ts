import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const rawIntent = request.nextUrl.searchParams.get("intent");
  const intent = rawIntent === "doctor" ? "DOCTOR" : "PATIENT";

  try {
    const actor = await requireAuthenticatedUser();

    const user = await prisma.user.findUnique({
      where: { id: actor.userId },
      select: {
        name: true,
        email: true,
        metadata: true,
        clinicMemberships: {
          where: { isActive: true, clinic: { deletedAt: null } },
          orderBy: { createdAt: "asc" },
          take: 1,
          select: {
            role: true,
            clinic: {
              select: {
                id: true,
                subscription: { select: { id: true, status: true } },
              },
            },
          },
        },
      },
    });

    const prevMeta =
      user?.metadata && typeof user.metadata === "object"
        ? (user.metadata as Record<string, unknown>)
        : {};

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: actor.userId },
        data: {
          metadata: {
            ...prevMeta,
            accountIntent: intent,
          } as Prisma.InputJsonValue,
        },
      });

      const existingProfile = await tx.patientProfile.findUnique({
        where: { userId: actor.userId },
        select: { id: true },
      });
      if (!existingProfile) {
        await tx.patientProfile.create({
          data: {
            userId: actor.userId,
            fullName: actor.name ?? actor.email.split("@")[0] ?? "Patient",
            email: actor.email,
          },
        });
      }
    }, { timeout: 15000 });

    await recordAuditLog({
      actorUserId: actor.userId,
      action:
        intent === "PATIENT"
          ? "AUTH_POST_LOGIN_PATIENT"
          : "AUTH_POST_LOGIN_DOCTOR",
      resourceType: "User",
      resourceId: actor.userId,
      details: { intent },
    });

    if (intent === "PATIENT") {
      return NextResponse.redirect(new URL("/", origin));
    }

    const activeMembership = user?.clinicMemberships[0];
    if (activeMembership?.clinic.subscription) {
      const dest =
        activeMembership.role === "RECEPTION_STAFF" ? "/staff" : "/dashboard";
      return NextResponse.redirect(new URL(dest, origin));
    }

    // Doctor/Clinic user with no active plan stays on the landing page to pick a plan.
    return NextResponse.redirect(new URL("/#pricing", origin));
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.redirect(new URL("/signin", origin));
    }
    console.error(
      "[post-login] error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.redirect(new URL("/", origin));
  }
}
