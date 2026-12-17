import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { PortalChrome } from "@/components/portal/PortalChrome";

async function StaffShell() {
  let actor;
  try {
    actor = await requireClinicAccess({ permission: "queue:manage" });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect(err.statusCode === 401 ? "/signin?callbackUrl=/staff" : "/app");
    }
    throw err;
  }

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName={actor.clinicName}
        roleLabel="Front Desk"
        userEmail={actor.email}
      />
      <main className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-16">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
          Staff Workspace
        </p>
        <h1 className="cliniq-heading-face text-[28px] sm:text-[34px] font-bold text-ink mt-1">
          {actor.clinicName} Front Desk
        </h1>
        <p className="text-[14px] text-muted mt-2">
          Your staff account is linked to {actor.clinicName}. The staff queue
          console will be designed next.
        </p>
      </main>
    </div>
  );
}

export default function StaffPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ivory" />}>
      <StaffShell />
    </Suspense>
  );
}
