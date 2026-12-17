import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SignInCard } from "@/components/auth/SignInCard";

function sanitizeCallbackUrl(raw?: string | string[]): string {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val || !val.startsWith("/") || val.startsWith("//")) {
    return "/app";
  }
  return val;
}

function mapAuthError(raw?: string | string[]): string | null {
  const code = Array.isArray(raw) ? raw[0] : raw;
  if (!code) return null;
  if (code === "StaffNotAuthorized") {
    return "Your Google email has not been added to any clinic staff yet. Ask your doctor or clinic admin to add your email first.";
  }
  if (code === "StaffSeatLimit") {
    return "This clinic has reached its staff seat limit. Ask your clinic admin to upgrade or free a seat.";
  }
  if (code === "AccessDenied") {
    return "Access denied. Check that your Google account is approved for this workspace.";
  }
  if (code === "OAuthAccountNotLinked") {
    return "This email is linked to another sign-in method.";
  }
  return "Sign-in did not complete cleanly. Please try again with Google.";
}

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; error?: string | string[] }>;
}) {
  const resolved = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(resolved.callbackUrl);
  const errorMessage = mapAuthError(resolved.error);

  const session = await auth();
  if (session?.user?.id) {
    redirect(callbackUrl);
  }

  return <SignInCard callbackUrl={callbackUrl} errorMessage={errorMessage} />;
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; error?: string | string[] }>;
}) {
  return (
    <main className="min-h-screen bg-ivory flex items-center justify-center px-4 py-12">
      <Suspense
        fallback={
          <div className="w-full max-w-[440px] h-[340px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        }
      >
        <SignInContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
