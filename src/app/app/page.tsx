import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, CalendarCheck2, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { hashOpaqueToken } from "@/lib/crypto";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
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

  const membership = await prisma.clinicMembership.findFirst({
    where: {
      userId: principal.userId,
      isActive: true,
      clinic: { deletedAt: null },
    },
    select: { role: true },
  });

  if (membership) {
    redirect(membership.role === "RECEPTION_STAFF" ? "/staff" : "/dashboard");
  }

  let matchedInvite: {
    token: string;
    clinicName: string;
    roleLabel: string;
  } | null = null;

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
      matchedInvite = {
        token: rawInvite,
        clinicName: invite.clinic.name,
        roleLabel:
          invite.role === "DOCTOR" ? "Doctor" : "Front-desk Receptionist",
      };
    }
  }

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName="Choose Workspace"
        roleLabel="Google Verified"
        userEmail={principal.email}
      />

      <main className="flex-1 max-w-[920px] w-full mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-2">
          <h1 className="cliniq-heading-face text-[32px] sm:text-[38px] font-bold text-ink">
            Welcome to Cliniq{principal.name ? `, ${principal.name.split(" ")[0]}` : ""}
          </h1>
          <p className="text-[15px] text-muted">
            Your Google account is connected cleanly. Choose how you want to
            proceed.
          </p>
        </div>

        {matchedInvite && (
          <AcceptInviteCard
            token={matchedInvite.token}
            clinicName={matchedInvite.clinicName}
            roleLabel={matchedInvite.roleLabel}
          />
        )}

        <div className="grid sm:grid-cols-2 gap-6">
          <div className="rounded-[24px] bg-surface border border-rule astryx-float-shadow p-7 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-full bg-ice text-brand flex items-center justify-center">
                <Building2 className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h2 className="text-[20px] font-semibold text-ink">
                Start a clinic workspace
              </h2>
              <p className="text-[14px] text-muted leading-relaxed">
                Launch your 7-day limited trial with shareable booking links,
                slot double-booking protection, and separate doctor &amp; front-desk
                controls.
              </p>
            </div>
            <Link
              href="/onboarding"
              className="h-10 w-full rounded-full bg-pill text-pill-ink text-[13.5px] font-medium hover:opacity-90 inline-flex items-center justify-center cliniq-control"
            >
              Start 7-day clinic trial
            </Link>
          </div>

          <div className="rounded-[24px] bg-workbench border border-rule p-7 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-full bg-surface text-ink flex items-center justify-center border border-rule">
                <CalendarCheck2 className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h2 className="text-[20px] font-semibold text-ink">
                Continue as a patient
              </h2>
              <p className="text-[14px] text-muted leading-relaxed">
                View your upcoming appointments across Cliniq clinics and manage
                family visits with strict per-clinic privacy isolation.
              </p>
            </div>
            <Link
              href="/bookings"
              className="h-10 w-full rounded-full bg-secondary-pill text-ink text-[13.5px] font-medium hover:opacity-85 inline-flex items-center justify-center cliniq-control"
            >
              Open patient bookings
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[12.5px] text-muted">
          <ShieldCheck className="h-4 w-4 text-brand shrink-0" strokeWidth={1.75} />
          <span>
            Clinical charts and prescriptions stay strictly isolated inside each
            clinic you visit.
          </span>
        </div>
      </main>
    </div>
  );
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
          <div className="w-full max-w-[920px] h-[360px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        </div>
      }
    >
      <AppRouterContent searchParams={searchParams} />
    </Suspense>
  );
}
