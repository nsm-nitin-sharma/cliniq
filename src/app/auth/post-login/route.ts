import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertSeatAvailable, EntitlementError } from "@/lib/entitlements";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/security";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const rawIntent = request.nextUrl.searchParams.get("intent");
  const rawNext = request.nextUrl.searchParams.get("next");
  const safeNext =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : null;
  const intent =
    rawIntent === "staff"
      ? "STAFF"
      : rawIntent === "doctor"
        ? "DOCTOR"
        : "PATIENT";

  try {
    const actor = await requireAuthenticatedUser();
    const normalizedEmail = actor.email.toLowerCase();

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

    // Staff Google login: auto-detect clinic from active membership or pending clinic invitation.
    if (intent === "STAFF") {
      const existingMembership = user?.clinicMemberships[0];
      if (existingMembership) {
        await recordAuditLog({
          clinicId: existingMembership.clinic.id,
          actorUserId: actor.userId,
          action: "AUTH_POST_LOGIN_STAFF",
          resourceType: "ClinicMembership",
          details: { role: existingMembership.role },
        });
        const dest =
          existingMembership.role === "RECEPTION_STAFF"
            ? "/staff"
            : "/dashboard";
        return NextResponse.redirect(new URL(dest, origin));
      }

      const invite = await prisma.clinicInvitation.findFirst({
        where: {
          email: normalizedEmail,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
          clinic: { deletedAt: null },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!invite) {
        return NextResponse.redirect(
          new URL("/signin?error=StaffNotAuthorized", origin)
        );
      }

      try {
        await assertSeatAvailable(
          invite.clinicId,
          invite.role === "DOCTOR" ? "DOCTOR" : "STAFF"
        );
      } catch (err) {
        if (err instanceof EntitlementError) {
          return NextResponse.redirect(
            new URL("/signin?error=StaffSeatLimit", origin)
          );
        }
        throw err;
      }

      await prisma.$transaction(
        async (tx) => {
          await tx.user.update({
            where: { id: actor.userId },
            data: {
              metadata: {
                ...prevMeta,
                accountIntent: "STAFF",
              } as Prisma.InputJsonValue,
            },
          });

          await tx.clinicMembership.upsert({
            where: {
              clinicId_userId: {
                clinicId: invite.clinicId,
                userId: actor.userId,
              },
            },
            update: { role: invite.role, isActive: true },
            create: {
              clinicId: invite.clinicId,
              userId: actor.userId,
              role: invite.role,
              isActive: true,
            },
          });

          if (invite.role === "DOCTOR") {
            let doc = await tx.doctorProfile.findUnique({
              where: { userId: actor.userId },
              select: { id: true },
            });
            if (!doc) {
              const slugBase =
                (actor.name ?? actor.email.split("@")[0])
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-+|-+$/g, "") || "doctor";
              doc = await tx.doctorProfile.create({
                data: {
                  userId: actor.userId,
                  slug: `${slugBase}-${Math.random().toString(36).slice(2, 6)}`,
                  displayName: actor.name ?? "Doctor",
                  specialty: "General Medicine",
                  avatarUrl: actor.image,
                },
                select: { id: true },
              });
            }
            await tx.clinicDoctorAssignment.upsert({
              where: {
                clinicId_doctorId: {
                  clinicId: invite.clinicId,
                  doctorId: doc.id,
                },
              },
              update: { isActive: true },
              create: {
                clinicId: invite.clinicId,
                doctorId: doc.id,
                cabinLabel: "Room 2",
                isPrimaryClinic: false,
                isActive: true,
              },
            });
          }

          await tx.clinicInvitation.update({
            where: { id: invite.id },
            data: { acceptedAt: new Date() },
          });
        },
        { timeout: 15000 }
      );

      await recordAuditLog({
        clinicId: invite.clinicId,
        actorUserId: actor.userId,
        action: "STAFF_AUTO_ONBOARDED",
        resourceType: "ClinicInvitation",
        resourceId: invite.id,
        details: { role: invite.role },
      });

      const dest =
        invite.role === "RECEPTION_STAFF" ? "/staff" : "/dashboard";
      return NextResponse.redirect(new URL(dest, origin));
    }

    await prisma.$transaction(
      async (tx) => {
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
      },
      { timeout: 15000 }
    );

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
      return NextResponse.redirect(new URL(safeNext ?? "/", origin));
    }

    const activeMembership = user?.clinicMemberships[0];
    if (activeMembership?.clinic.subscription) {
      const dest =
        activeMembership.role === "RECEPTION_STAFF" ? "/staff" : "/dashboard";
      return NextResponse.redirect(new URL(dest, origin));
    }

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
