"use client";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useLandingViewer } from "@/components/landing/ViewerProvider";
import type { AuthRoleIntent } from "@/lib/viewer-types";

interface BannerAndFooterProps {
  onOpenDialog: (
    mode: "google" | "staff" | "search" | "privacy" | "terms",
    authRole?: AuthRoleIntent
  ) => void;
  darkMode: boolean;
}

const scrollToSection = (id: string) => {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
};

export function BannerAndFooter({
  onOpenDialog,
  darkMode,
}: BannerAndFooterProps) {
  return (
    <div className="bg-surface transition-colors duration-300">
      {/* Astryx Rounded Closing Banner */}
      <section className="px-6 pb-16 pt-4">
        <div className="max-w-[1200px] mx-auto rounded-[28px] bg-banner border border-rule relative overflow-hidden py-16 sm:py-20 px-6 transition-colors duration-300">
          {/* Corner floating UI peeks */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute -top-6 -left-6 w-48 rounded-2xl bg-card-elevated border border-rule p-3.5 astryx-float-shadow -rotate-6"
          >
            <div className="text-[11px] font-semibold text-ink">
              10:30 AM · Locked
            </div>
            <div className="text-[10px] text-muted mt-0.5">
              50 min consultation
            </div>
          </div>

          <div
            aria-hidden="true"
            className="hidden lg:block absolute -bottom-6 -right-4 w-52 rounded-2xl bg-ice border border-rule p-3.5 astryx-float-shadow rotate-3"
          >
            <div className="text-[11px] font-semibold text-brand">
              Up next: Ananya Sharma
            </div>
            <div className="text-[10px] text-muted mt-0.5">
              Room 1 · Waiting queue synced
            </div>
          </div>

          {/* Transparent Niko peeking cleanly on bottom left */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute bottom-0 left-10 h-36 w-28"
          >
            <Image
              src="/mascot/niko/niko-wave-transparent.png"
              alt=""
              fill
              sizes="112px"
              className="object-contain object-bottom"
            />
          </div>

          <div className="relative z-10 max-w-[540px] mx-auto flex flex-col items-center text-center space-y-5">
            <h2 className="cliniq-heading-face text-[2rem] sm:text-[2.75rem] font-bold text-ink flex flex-wrap items-center justify-center gap-3">
              <span>Run your clinic on</span>
              <Image
                src="/brand/cliniq-wordmark.png"
                alt="Cliniq"
                width={175}
                height={46}
                className="h-9 sm:h-11 w-auto object-contain inline-block translate-y-[3px]"
              />
            </h2>

            <p className="cliniq-body text-[15px] text-muted max-w-[44ch]">
              Zero-double-booking appointments, live waiting room displays,
              patient records, and voice charting ready in minutes.
            </p>

            <Suspense
              fallback={
                <div className="w-full max-w-[300px] sm:max-w-none mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenDialog("google", "doctor")}
                    className="h-10 sm:h-[38px] w-full sm:w-auto sm:min-w-[164px] px-6 rounded-full bg-pill hover:opacity-90 text-pill-ink text-[13px] font-medium inline-flex items-center justify-center cliniq-control"
                  >
                    Start 7-day trial
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDialog("search")}
                    className="h-10 sm:h-[38px] w-full sm:w-auto sm:min-w-[164px] px-6 rounded-full bg-secondary-pill hover:opacity-90 text-ink text-[13px] font-medium inline-flex items-center justify-center cliniq-control"
                  >
                    Find a doctor
                  </button>
                </div>
              }
            >
              <BannerActionArea onOpenDialog={onOpenDialog} />
            </Suspense>
          </div>
        </div>
      </section>

      {/* Clean Astryx 2-Row Working Enterprise Footer */}
      <footer className="border-t border-rule bg-surface transition-colors duration-300">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <a
            href="#"
            aria-label="Scroll back to top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center cliniq-control"
          >
            <Image
              src={
                darkMode
                  ? "/brand/cliniq-wordmark-white.png"
                  : "/brand/cliniq-wordmark.png"
              }
              alt="Cliniq"
              width={110}
              height={28}
              className="h-6 w-auto object-contain opacity-90"
            />
          </a>

          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center justify-center gap-6 text-[13px] text-muted"
          >
            <a
              href="#meet-niko"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("meet-niko");
              }}
              className="hover:text-ink transition-colors"
            >
              Meet Niko
            </a>
            <a
              href="#platform"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("platform");
              }}
              className="hover:text-ink transition-colors"
            >
              Platform
            </a>
            <a
              href="#workbench"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("workbench");
              }}
              className="hover:text-ink transition-colors"
            >
              Inside Cliniq
            </a>
            <a
              href="#pricing"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("pricing");
              }}
              className="hover:text-ink transition-colors"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onOpenDialog("search")}
              className="hover:text-ink transition-colors cliniq-control"
            >
              Find a doctor
            </button>
            <Suspense
              fallback={
                <button
                  type="button"
                  onClick={() => onOpenDialog("google", "doctor")}
                  className="hover:text-ink transition-colors cliniq-control"
                >
                  Google Login
                </button>
              }
            >
              <FooterAuthSlot onOpenDialog={onOpenDialog} />
            </Suspense>
            <button
              type="button"
              onClick={() => onOpenDialog("staff")}
              className="hover:text-ink transition-colors cliniq-control"
            >
              Staff login
            </button>
          </nav>

          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="text-[12px] text-muted hover:text-ink transition-colors cliniq-control"
          >
            Back to top ↑
          </button>
        </div>

        <div className="border-t border-rule">
          <div className="max-w-[1200px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-muted">
            <span>Cliniq · Enterprise Clinic OS</span>
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => onOpenDialog("terms")}
                className="hover:text-ink transition-colors cliniq-control"
              >
                Terms of service
              </button>
              <button
                type="button"
                onClick={() => onOpenDialog("privacy")}
                className="hover:text-ink transition-colors cliniq-control"
              >
                Privacy &amp; security
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function BannerActionArea({
  onOpenDialog,
}: {
  onOpenDialog: (
    mode: "google" | "staff" | "search" | "privacy" | "terms",
    authRole?: AuthRoleIntent
  ) => void;
}) {
  const viewer = useLandingViewer();
  const primaryClass =
    "h-10 sm:h-[38px] w-full sm:w-auto sm:min-w-[164px] px-6 rounded-full bg-pill hover:opacity-90 text-pill-ink text-[13px] font-medium inline-flex items-center justify-center cliniq-control";
  const secondaryClass =
    "h-10 sm:h-[38px] w-full sm:w-auto sm:min-w-[164px] px-6 rounded-full bg-secondary-pill hover:opacity-90 text-ink text-[13px] font-medium inline-flex items-center justify-center cliniq-control";

  if (viewer.kind === "patient") {
    return (
      <div className="w-full max-w-[300px] sm:max-w-none mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => onOpenDialog("search")}
          className={primaryClass}
        >
          Search doctor
        </button>
        <Link href="/profile" className={secondaryClass}>
          Go to profile
        </Link>
      </div>
    );
  }

  if (viewer.kind === "doctor_no_plan") {
    return (
      <div className="w-full max-w-[300px] sm:max-w-none mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
        <a href="#pricing" className={primaryClass}>
          Choose a plan
        </a>
        <button
          type="button"
          onClick={() => onOpenDialog("search")}
          className={secondaryClass}
        >
          Find a doctor
        </button>
      </div>
    );
  }

  if (viewer.kind === "clinic_member") {
    return (
      <div className="w-full max-w-[300px] sm:max-w-none mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
        <Link href={viewer.workspacePath} className={primaryClass}>
          Open dashboard
        </Link>
        <button
          type="button"
          onClick={() => onOpenDialog("search")}
          className={secondaryClass}
        >
          Find a doctor
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[300px] sm:max-w-none mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
      <button
        type="button"
        onClick={() => onOpenDialog("google", "doctor")}
        className={primaryClass}
      >
        Start 7-day trial
      </button>
      <button
        type="button"
        onClick={() => onOpenDialog("search")}
        className={secondaryClass}
      >
        Find a doctor
      </button>
    </div>
  );
}

function FooterAuthSlot({
  onOpenDialog,
}: {
  onOpenDialog: (
    mode: "google" | "staff" | "search" | "privacy" | "terms",
    authRole?: AuthRoleIntent
  ) => void;
}) {
  const viewer = useLandingViewer();

  if (viewer.kind === "patient") {
    return (
      <>
        <Link href="/profile" className="hover:text-ink transition-colors">
          Patient profile
        </Link>
        <button
          type="button"
          onClick={() => signOut({ redirectTo: "/" })}
          className="hover:text-ink transition-colors cliniq-control"
        >
          Sign out
        </button>
      </>
    );
  }

  if (viewer.kind === "doctor_no_plan") {
    return (
      <>
        <a href="#pricing" className="hover:text-ink transition-colors">
          Choose plan
        </a>
        <button
          type="button"
          onClick={() => signOut({ redirectTo: "/" })}
          className="hover:text-ink transition-colors cliniq-control"
        >
          Sign out
        </button>
      </>
    );
  }

  if (viewer.kind === "clinic_member") {
    return (
      <>
        <Link
          href={viewer.workspacePath}
          className="hover:text-ink transition-colors"
        >
          Dashboard
        </Link>
        <button
          type="button"
          onClick={() => signOut({ redirectTo: "/" })}
          className="hover:text-ink transition-colors cliniq-control"
        >
          Sign out
        </button>
      </>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenDialog("google", "doctor")}
      className="hover:text-ink transition-colors cliniq-control"
    >
      Google Login
    </button>
  );
}
