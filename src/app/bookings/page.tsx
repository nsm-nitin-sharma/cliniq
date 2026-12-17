import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, Search, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { PortalChrome } from "@/components/portal/PortalChrome";

async function BookingsContent() {
  let principal;
  try {
    principal = await requireAuthenticatedUser();
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect("/signin?callbackUrl=/bookings");
    }
    throw err;
  }

  const appointments = await prisma.appointment.findMany({
    where: { bookedByUserId: principal.userId },
    orderBy: { startsAt: "asc" },
    take: 25,
    select: {
      id: true,
      status: true,
      startsAt: true,
      clinic: { select: { name: true, city: true } },
      doctor: { select: { displayName: true, specialty: true } },
      service: { select: { name: true, durationMinutes: true } },
    },
  });

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName="Patient Portal"
        roleLabel="Patient"
        userEmail={principal.email}
      />

      <main className="flex-1 max-w-[920px] w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="cliniq-heading-face text-[30px] font-bold text-ink">
              Your Appointments
            </h1>
            <p className="text-[14px] text-muted">
              Booked across Cliniq with strict per-clinic medical record
              isolation.
            </p>
          </div>
          <Link
            href="/#workbench"
            className="h-9 px-4 rounded-full bg-pill text-pill-ink text-[13px] font-medium inline-flex items-center gap-2 self-start cliniq-control"
          >
            <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Explore Cliniq</span>
          </Link>
        </div>

        {appointments.length === 0 ? (
          <div className="rounded-[24px] bg-surface border border-rule p-8 text-center space-y-3">
            <CalendarDays className="h-8 w-8 text-brand mx-auto" strokeWidth={1.6} />
            <h2 className="text-[18px] font-semibold text-ink">
              No appointments booked yet
            </h2>
            <p className="text-[14px] text-muted max-w-md mx-auto">
              Global doctor search &amp; 7-day slot booking arrive in Phase 3.
              Your verified Google account is ready.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {appointments.map((appt) => (
              <div
                key={appt.id}
                className="rounded-2xl bg-surface border border-rule p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-ink">
                    {appt.doctor.displayName} · {appt.doctor.specialty}
                  </p>
                  <p className="text-[13px] text-muted">
                    {appt.clinic.name}
                    {appt.clinic.city ? `, ${appt.clinic.city}` : ""}
                    {appt.service ? ` · ${appt.service.name} (${appt.service.durationMinutes}m)` : ""}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-ice text-brand text-[12px] font-medium tabular-nums">
                  {appt.status}
                </span>
              </div>
            ))}
          </div>
        )}

        <p className="flex items-center gap-2 text-[12px] text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-brand shrink-0" strokeWidth={1.75} />
          <span>
            Each clinic stores your clinical chart separately so no doctor sees
            visits from another practice.
          </span>
        </p>
      </main>
    </div>
  );
}

export default function BookingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory px-4 py-12 max-w-[920px] mx-auto">
          <div className="h-[320px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        </div>
      }
    >
      <BookingsContent />
    </Suspense>
  );
}
