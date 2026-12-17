import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CalendarClock, Link2, Shield, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { getClinicEntitlements } from "@/lib/entitlements";
import {
  AuthorizationError,
  requireClinicAccess,
} from "@/lib/rbac";
import { PortalChrome } from "@/components/portal/PortalChrome";
import { PlanEntitlementPanel } from "@/components/portal/PlanEntitlementPanel";
import { TeamInviteForm } from "@/components/portal/TeamInviteForm";

async function DashboardContent() {
  let actor;
  try {
    actor = await requireClinicAccess({ permission: "clinic:read" });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect(err.statusCode === 401 ? "/signin?callbackUrl=/dashboard" : "/app");
    }
    throw err;
  }

  if (actor.role === "RECEPTION_STAFF") {
    redirect("/staff");
  }

  const [clinic, entitlements, activeDoctors, activeStaff, memberships] =
    await Promise.all([
      prisma.clinic.findUniqueOrThrow({
        where: { id: actor.clinicId },
        select: {
          name: true,
          slug: true,
          city: true,
          bookingFeePaise: true,
        },
      }),
      getClinicEntitlements(actor.clinicId),
      prisma.clinicDoctorAssignment.count({
        where: { clinicId: actor.clinicId, isActive: true },
      }),
      prisma.clinicMembership.count({
        where: {
          clinicId: actor.clinicId,
          role: "RECEPTION_STAFF",
          isActive: true,
        },
      }),
      prisma.clinicMembership.findMany({
        where: { clinicId: actor.clinicId, isActive: true },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          user: { select: { name: true, email: true } },
        },
      }),
    ]);

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName={clinic.name}
        roleLabel={actor.role === "CLINIC_ADMIN" ? "Clinic Admin" : "Doctor"}
        userEmail={actor.email}
        entitlements={entitlements}
      />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
              {clinic.city ?? "Clinic Workspace"}
            </p>
            <h1 className="cliniq-heading-face text-[30px] sm:text-[36px] font-bold text-ink">
              {clinic.name}
            </h1>
          </div>

          <div className="rounded-full bg-surface border border-rule px-4 py-2 text-[12.5px] text-ink inline-flex items-center gap-2 self-start">
            <Link2 className="h-3.5 w-3.5 text-brand shrink-0" strokeWidth={1.75} />
            <span className="font-mono text-muted">
              /c/{clinic.slug}
            </span>
          </div>
        </div>

        <PlanEntitlementPanel
          entitlements={entitlements}
          activeDoctors={activeDoctors}
          activeStaff={activeStaff}
        />

        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-[24px] bg-surface border border-rule p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-2.5">
              <Users className="h-4 w-4 text-brand" strokeWidth={1.75} />
              <h2 className="text-[18px] font-semibold text-ink">
                Clinic Team &amp; Role Access
              </h2>
            </div>

            <div className="divide-y divide-rule border border-rule rounded-2xl overflow-hidden bg-workbench">
              {memberships.map((m) => (
                <div
                  key={m.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-[13.5px]"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">
                      {m.user.name ?? "Team member"}
                    </p>
                    <p className="text-[12.5px] text-muted truncate">
                      {m.user.email}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface border border-rule text-[11.5px] font-medium text-ink shrink-0">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>

            {actor.role === "CLINIC_ADMIN" && (
              <div className="pt-2 space-y-2.5">
                <p className="text-[13px] font-medium text-ink">
                  Invite doctor or front-desk receptionist
                </p>
                <TeamInviteForm disabled={entitlements.readOnlyMode} />
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-[24px] bg-ice border border-rule p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-brand text-[12px] font-semibold uppercase tracking-[0.06em]">
                <Shield className="h-4 w-4" strokeWidth={1.75} />
                <span>Next Module · Phase 3</span>
              </div>
              <h2 className="text-[20px] font-semibold text-ink">
                Schedule Manager &amp; Doctor Profile
              </h2>
              <p className="text-[14px] text-muted leading-relaxed">
                Your PostgreSQL 1-person-per-slot lock (`btree_gist`), encrypted
                PHI vault, and Google login are live. Next up: weekly shifts,
                custom service durations, and Razorpay slot checkout.
              </p>
            </div>

            <div className="rounded-2xl bg-surface border border-rule p-4 flex items-center justify-between text-[13px]">
              <span className="flex items-center gap-2 text-ink font-medium">
                <CalendarClock className="h-4 w-4 text-brand" strokeWidth={1.75} />
                Platform booking fee snapshot
              </span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                ₹{(clinic.bookingFeePaise / 100).toFixed(0)}
              </span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory px-4 py-12 max-w-[1200px] mx-auto">
          <div className="h-[460px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
