import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashOpaqueToken } from "@/lib/crypto";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { getLandingViewer } from "@/lib/viewer";
import { PortalChrome } from "@/components/portal/PortalChrome";
import { AcceptInviteCard } from "@/components/portal/AcceptInviteCard";

async function AppRouterContent({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  let principal;
  try {
    principal = await requireAuthenticatedUser();
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect("/signin?callbackUrl=/app");
    }
    throw err;
  }

  const resolved = await searchParams;
  const rawInvite = Array.isArray(resolved.invite)
    ? resolved.invite[0]
    : resolved.invite;

  if (rawInvite) {
    const invite = await prisma.clinicInvitation.findUnique({
      where: { tokenHash: hashOpaqueToken(rawInvite) },
      include: { clinic: { select: { name: true } } },
    });
    if (
      invite &&
      invite.acceptedAt === null &&
      invite.expiresAt > new Date() &&
      invite.email.toLowerCase() === principal.email.toLowerCase()
    ) {
      return (
        <div className="min-h-screen bg-ivory flex flex-col">
          <PortalChrome
            clinicName={invite.clinic.name}
            roleLabel="Invitation"
            userEmail={principal.email}
          />
          <main className="flex-1 max-w-[640px] w-full mx-auto px-4 py-12">
            <AcceptInviteCard
              token={rawInvite}
              clinicName={invite.clinic.name}
              roleLabel={
                invite.role === "DOCTOR" ? "Doctor" : "Front-desk Receptionist"
              }
            />
          </main>
        </div>
      );
    }
  }

  const viewer = await getLandingViewer();
  if (viewer.kind === "clinic_member") {
    redirect(viewer.workspacePath);
  }
  if (viewer.kind === "doctor_no_plan") {
    redirect("/#pricing");
  }
  redirect("/profile");
}

export default function AppEntryPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory flex items-center justify-center px-4">
          <div className="w-full max-w-[640px] h-[240px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        </div>
      }
    >
      <AppRouterContent searchParams={searchParams} />
    </Suspense>
  );
}
