import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { PortalChrome } from "@/components/portal/PortalChrome";

async function ProfileShell() {
  let principal;
  try {
    principal = await requireAuthenticatedUser();
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect("/signin?callbackUrl=/profile");
    }
    throw err;
  }

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName="Patient Profile"
        roleLabel="Patient"
        userEmail={principal.email}
      />
      <main className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-16">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand">
          Patient Account
        </p>
        <h1 className="cliniq-heading-face text-[28px] sm:text-[34px] font-bold text-ink mt-1">
          {principal.name ?? principal.email}
        </h1>
        <p className="text-[14px] text-muted mt-2">
          Your patient account is connected. We will design the Patient
          Dashboard from scratch on your command.
        </p>
      </main>
    </div>
  );
}

export default function PatientProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ivory" />}>
      <ProfileShell />
    </Suspense>
  );
}
