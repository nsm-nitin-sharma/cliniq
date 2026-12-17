import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ClipboardList, Lock } from "lucide-react";
import { getClinicEntitlements } from "@/lib/entitlements";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { PortalChrome } from "@/components/portal/PortalChrome";

async function StaffContent() {
  let actor;
  try {
    actor = await requireClinicAccess({ permission: "queue:manage" });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect(err.statusCode === 401 ? "/signin?callbackUrl=/staff" : "/app");
    }
    throw err;
  }

  const entitlements = await getClinicEntitlements(actor.clinicId);

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName={actor.clinicName}
        roleLabel="Front Desk"
        userEmail={actor.email}
        entitlements={entitlements}
      />

      <main className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="space-y-1.5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
            Reception Queue Console
          </p>
          <h1 className="cliniq-heading-face text-[30px] font-bold text-ink">
            {actor.clinicName} Front Desk
          </h1>
          <p className="text-[14px] text-muted">
            Scoped exclusively to check-ins, walk-in booking slots, and waiting
            room flow. Clinical charts and Rx mail dispatch remain locked to
            doctors.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-5">
          <div className="rounded-[24px] bg-surface border border-rule p-6 space-y-2">
            <ClipboardList className="h-5 w-5 text-brand" strokeWidth={1.75} />
            <h2 className="text-[17px] font-semibold text-ink">
              Walk-in &amp; Check-in Ready
            </h2>
            <p className="text-[13.5px] text-muted">
              Queue operations connect cleanly here in Phase 4 under the strict
              1-person-per-slot database lock.
            </p>
          </div>

          <div className="rounded-[24px] bg-workbench border border-rule p-6 space-y-2">
            <Lock className="h-5 w-5 text-muted" strokeWidth={1.75} />
            <h2 className="text-[17px] font-semibold text-ink">
              Clinical EHR Boundary Active
            </h2>
            <p className="text-[13.5px] text-muted">
              Front-desk credentials do not permit viewing diagnoses, SOAP
              notes, or exporting full clinic data.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function StaffPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory px-4 py-12 max-w-[960px] mx-auto">
          <div className="h-[340px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        </div>
      }
    >
      <StaffContent />
    </Suspense>
  );
}
