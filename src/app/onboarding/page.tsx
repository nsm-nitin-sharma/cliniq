import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { OnboardingForm } from "@/components/onboarding/OnboardingForm";

async function OnboardingContent() {
  let principal;
  try {
    principal = await requireAuthenticatedUser();
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect("/signin?callbackUrl=/onboarding");
    }
    throw err;
  }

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

  return (
    <OnboardingForm
      defaultName={principal.name ?? ""}
      email={principal.email}
    />
  );
}

export default function OnboardingPage() {
  return (
    <main className="min-h-screen bg-ivory flex items-center justify-center px-4 py-12">
      <Suspense
        fallback={
          <div className="w-full max-w-[640px] h-[520px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        }
      >
        <OnboardingContent />
      </Suspense>
    </main>
  );
}
