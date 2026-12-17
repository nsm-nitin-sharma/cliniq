import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { OnboardingForm } from "@/components/onboarding/OnboardingForm";

async function OnboardingContent({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[]; cycle?: string | string[] }>;
}) {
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

  const resolved = await searchParams;
  const rawPlan = Array.isArray(resolved.plan) ? resolved.plan[0] : resolved.plan;
  const rawCycle = Array.isArray(resolved.cycle)
    ? resolved.cycle[0]
    : resolved.cycle;

  return (
    <OnboardingForm
      defaultName={principal.name ?? ""}
      email={principal.email}
      selectedPlan={rawPlan === "pro" ? "pro" : "trial"}
      billingCycle={rawCycle === "monthly" ? "monthly" : "yearly"}
    />
  );
}

export default function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[]; cycle?: string | string[] }>;
}) {
  return (
    <main className="min-h-screen bg-ivory flex items-center justify-center px-4 py-12">
      <Suspense
        fallback={
          <div className="w-full max-w-[640px] h-[520px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        }
      >
        <OnboardingContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
