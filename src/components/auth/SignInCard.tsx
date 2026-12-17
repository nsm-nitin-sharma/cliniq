"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react";
import type { AuthRoleIntent } from "@/lib/viewer-types";

interface SignInCardProps {
  callbackUrl?: string;
  errorMessage?: string | null;
}

export function SignInCard({ callbackUrl, errorMessage }: SignInCardProps) {
  const [authRole, setAuthRole] = useState<AuthRoleIntent>("doctor");
  const [pending, setPending] = useState(false);
  const [localError, setLocalError] = useState<string | null>(errorMessage ?? null);
  const prefersReducedMotion = useReducedMotion();

  const resolvedRedirect =
    callbackUrl && callbackUrl !== "/app"
      ? callbackUrl
      : `/auth/post-login?intent=${authRole}`;

  return (
    <div className="w-full max-w-[440px] rounded-[24px] bg-surface border border-rule astryx-float-shadow p-7 sm:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Back to Cliniq</span>
        </Link>
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} />
          Encrypted Google Auth
        </span>
      </div>

      <div className="space-y-2">
        <h1 className="text-[24px] font-semibold text-ink flex items-center gap-2 leading-none">
          <span>Sign in to</span>
          <Image
            src="/brand/cliniq-wordmark.png"
            alt="Cliniq"
            width={716}
            height={185}
            priority
            className="h-[23px] w-auto object-contain inline-block translate-y-[2px]"
          />
        </h1>
        <p className="text-[14px] text-muted leading-relaxed">
          {authRole === "doctor"
            ? "Choose a clinic plan or sign in to your doctor and staff workspace."
            : "Search verified doctors, book 7-day slots, and manage your visits."}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Account role"
        className="grid grid-cols-2 p-1 rounded-full bg-recessed border border-rule"
      >
        {(
          [
            { id: "doctor", label: "Doctor / Clinic", Icon: Stethoscope },
            { id: "patient", label: "Patient", Icon: UserRound },
          ] as const
        ).map(({ id, label, Icon }) => {
          const selected = authRole === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setAuthRole(id)}
              className={`relative h-9 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                selected ? "text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {selected && (
                <motion.span
                  layoutId="cliniq-signin-role-pill"
                  aria-hidden="true"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: "spring", stiffness: 520, damping: 36 }
                  }
                  className="absolute inset-0 rounded-full bg-card-elevated shadow-xs pointer-events-none"
                />
              )}
              <Icon
                className="h-3.5 w-3.5 relative z-10 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={async () => {
          try {
            setPending(true);
            setLocalError(null);
            await signIn("google", { redirectTo: resolvedRedirect });
          } catch {
            setPending(false);
            setLocalError(
              "Could not connect to Google sign-in right now. Please try again."
            );
          }
        }}
        className="w-full h-11 px-4 rounded-full bg-pill hover:opacity-90 disabled:opacity-65 flex items-center justify-center gap-3 text-[14px] font-medium text-pill-ink cliniq-control"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
        )}
        <span>
          {pending
            ? "Connecting to Google..."
            : authRole === "doctor"
              ? "Continue with Google as Doctor"
              : "Continue with Google as Patient"}
        </span>
      </button>

      {localError && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-ink"
        >
          {localError}
        </p>
      )}

      <p className="text-[12px] text-muted leading-relaxed">
        Strict Google authentication protects patient appointment holds from
        automated slot locking and enables verified prescription mail delivery.
      </p>
    </div>
  );
}
