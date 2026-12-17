import { Suspense } from "react";
import { redirect } from "next/navigation";
import { DoctorDashboardClient } from "@/components/doctor/DoctorDashboardClient";
import { loadDoctorWorkspaceBootstrap } from "@/lib/doctor-bootstrap";
import { getPatientEhrBundle } from "@/lib/doctor-ehr";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";

async function DoctorDashboardContent() {
  let actor;
  try {
    actor = await requireClinicAccess({ permission: "clinic:read" });
  } catch (err) {
    if (err instanceof AuthorizationError && err.statusCode === 401) {
      redirect("/");
    }
    redirect("/onboarding");
  }

  if (actor.role === "RECEPTION_STAFF") {
    redirect("/staff");
  }

  const workspace = await loadDoctorWorkspaceBootstrap(actor);
  const currentInConsult = workspace.queue.find(
    (q) => q.status === "IN_CONSULTATION"
  );
  const initialEhr = currentInConsult
    ? await getPatientEhrBundle(actor.clinicId, currentInConsult.clinicPatientId)
    : null;

  return (
    <DoctorDashboardClient
      initialWorkspace={workspace}
      initialEhr={initialEhr}
    />
  );
}

export default function DoctorDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory flex items-center justify-center">
          <div className="text-[13.5px] text-muted">
            Preparing your consultation room…
          </div>
        </div>
      }
    >
      <DoctorDashboardContent />
    </Suspense>
  );
}
