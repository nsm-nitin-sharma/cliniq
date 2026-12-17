import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";
import { PortalChrome } from "@/components/portal/PortalChrome";

async function DashboardShell() {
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

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName={actor.clinicName}
        roleLabel={actor.role === "CLINIC_ADMIN" ? "Clinic Admin" : "Doctor"}
        userEmail={actor.email}
      />
      <main className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-16">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
          Doctor Workspace
        </p>
        <h1 className="cliniq-heading-face text-[28px] sm:text-[34px] font-bold text-ink mt-1">
          {actor.clinicName}
        </h1>
        <p className="text-[14px] text-muted mt-2">
          Your clinic workspace is connected. We will design the Doctor
          Dashboard from scratch on your command.
        </p>
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ivory" />}>
      <DashboardShell />
    </Suspense>
  );
}
