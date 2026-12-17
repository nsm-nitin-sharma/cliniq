"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Navbar } from "@/components/landing/Navbar";
import { HeroSection, type HeroMood } from "@/components/landing/HeroSection";
import { MeetNikoSection } from "@/components/landing/MeetNikoSection";
import { AstryxBentoSection } from "@/components/landing/AstryxBentoSection";
import { WorkbenchSection } from "@/components/landing/WorkbenchSection";
import { PricingSection } from "@/components/landing/PricingSection";
import { BannerAndFooter } from "@/components/landing/BannerAndFooter";
import { ClinicDialog } from "@/components/landing/ClinicDialog";
import type { AuthRoleIntent } from "@/lib/viewer-types";

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getThemeSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function getServerSnapshot() {
  return false;
}

type DialogMode = "google" | "staff" | "search" | "privacy" | "terms";

export function HomeClient() {
  const [dialog, setDialog] = useState<{
    open: boolean;
    mode: DialogMode;
    authRole: AuthRoleIntent;
  }>({
    open: false,
    mode: "google",
    authRole: "doctor",
  });
  const [heroMood, setHeroMood] = useState<HeroMood>("ivory");
  const darkMode = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerSnapshot
  );

  const openDialog = (
    mode: DialogMode,
    authRole: AuthRoleIntent = "doctor"
  ) => setDialog({ open: true, mode, authRole });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetch("/api/search/doctors?q=").catch(() => {});
    }, 150);
    return () => window.clearTimeout(timer);
  }, []);
  const closeDialog = () => setDialog((prev) => ({ ...prev, open: false }));

  const toggleDarkMode = () => {
    const next = !darkMode;
    const apply = () => {
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem("cliniq-theme", next ? "dark" : "light");
      } catch {
        // ignore storage errors in restricted environments
      }
    };

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => void;
    };

    if (!prefersReduced && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(apply);
    } else {
      apply();
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        onOpenDialog={openDialog}
        heroMood={heroMood}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
      />

      <main className="flex-1">
        <HeroSection
          onOpenDialog={openDialog}
          mood={heroMood}
          onChangeMood={setHeroMood}
          darkMode={darkMode}
        />

        {/* Overlapping white sheet: crisp curved corners peeking at Hero bottom, rising over it on scroll */}
        <div className="relative z-10 -mt-7 sm:-mt-8 rounded-t-[28px] sm:rounded-t-[36px] bg-surface astryx-sheet-shadow overflow-clip transition-colors duration-300">
          <MeetNikoSection />
          <AstryxBentoSection onOpenDialog={openDialog} />
          <WorkbenchSection />
          <PricingSection onOpenDialog={openDialog} />
          <BannerAndFooter onOpenDialog={openDialog} darkMode={darkMode} />
        </div>
      </main>

      <ClinicDialog
        open={dialog.open}
        mode={dialog.mode}
        authRole={dialog.authRole}
        onChangeAuthRole={(nextRole) =>
          setDialog((prev) => ({ ...prev, authRole: nextRole }))
        }
        onClose={closeDialog}
      />
    </div>
  );
}
