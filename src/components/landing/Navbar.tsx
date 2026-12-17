"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Moon, Search, Sun } from "lucide-react";
import type { HeroMood } from "@/components/landing/HeroSection";
import { useLandingViewer } from "@/components/landing/ViewerProvider";

interface NavbarProps {
  onOpenDialog: (mode: "google" | "search" | "privacy" | "terms") => void;
  heroMood: HeroMood;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const LINKS = [
  { id: "meet-niko", label: "Meet Niko", href: "#meet-niko" },
  { id: "platform", label: "Platform", href: "#platform" },
  { id: "workbench", label: "Inside Cliniq", href: "#workbench" },
  { id: "pricing", label: "Pricing", href: "#pricing" },
];

export function Navbar({
  onOpenDialog,
  heroMood,
  darkMode,
  onToggleDarkMode,
}: NavbarProps) {
  const [activeId, setActiveId] = useState("meet-niko");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [heroCovered, setHeroCovered] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onScroll = () => {
      const sheet = document.getElementById("meet-niko");
      if (sheet) {
        setHeroCovered(sheet.getBoundingClientRect().top <= 52);
      }

      for (let i = LINKS.length - 1; i >= 0; i--) {
        const el = document.getElementById(LINKS[i].id);
        if (el && el.getBoundingClientRect().top <= 180) {
          setActiveId(LINKS[i].id);
          break;
        }
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isDarkHeroSurface = darkMode || (!heroCovered && heroMood === "obsidian");

  const headerSurface = heroCovered
    ? "astryx-nav-glass backdrop-blur-xl text-ink"
    : `bg-transparent ${isDarkHeroSurface ? "text-white" : "text-ink"}`;

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 h-13 transition-colors duration-300 ${headerSurface}`}
    >
      <div className="relative w-full h-full px-4 sm:px-6 flex items-center justify-between">
        {/* Far Left: Logo mark ONLY */}
        <a
          href="#"
          aria-label="Cliniq home"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({
              top: 0,
              behavior: prefersReducedMotion ? "auto" : "smooth",
            });
          }}
          className="inline-flex items-center justify-center shrink-0 cliniq-control"
        >
          <Image
            src="/brand/cliniq-logo.png"
            alt="Cliniq"
            width={26}
            height={26}
            priority
            className="h-6.5 w-6.5 object-contain"
          />
        </a>

        {/* True horizontally centered nav links with Astryx sliding hover pill */}
        <nav
          aria-label="Primary"
          className="hidden md:block md:absolute md:left-1/2 md:-translate-x-1/2"
        >
          <ul
            onMouseLeave={() => setHoveredId(null)}
            className="flex items-center gap-1"
          >
            {LINKS.map((link) => {
              const active = heroCovered && activeId === link.id;
              const isHovered = hoveredId === link.id;

              return (
                <li key={link.id}>
                  <a
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    onMouseEnter={() => setHoveredId(link.id)}
                    onFocus={() => setHoveredId(link.id)}
                    onBlur={() => setHoveredId(null)}
                    onClick={(e) => {
                      e.preventDefault();
                      setActiveId(link.id);
                      document.getElementById(link.id)?.scrollIntoView({
                        behavior: prefersReducedMotion ? "auto" : "smooth",
                        block: "start",
                      });
                    }}
                    className={`relative px-3.5 py-1 rounded-full text-[13px] font-medium inline-flex items-center justify-center transition-colors duration-150 ${
                      isDarkHeroSurface
                        ? isHovered || active
                          ? "text-white"
                          : "text-slate-300 hover:text-white"
                        : isHovered || active
                          ? "text-ink"
                          : "text-muted hover:text-ink"
                    }`}
                  >
                    {isHovered && (
                      <motion.span
                        layoutId="cliniq-nav-pill"
                        aria-hidden="true"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.01 }
                            : {
                                type: "spring",
                                stiffness: 520,
                                damping: 38,
                                mass: 0.55,
                              }
                        }
                        className={`absolute inset-0 rounded-full pointer-events-none ${
                          isDarkHeroSurface
                            ? "nav-pill-hover-dark"
                            : "nav-pill-hover-light"
                        }`}
                      />
                    )}
                    <span className="relative z-10">{link.label}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Right: Search icon + Dark Mode Toggle + Start free pill */}
        <NavbarActions
          onOpenSearch={() => onOpenDialog("search")}
          onOpenAuth={() => onOpenDialog("google")}
          darkMode={darkMode}
          onToggleDarkMode={onToggleDarkMode}
          isDarkHeroSurface={isDarkHeroSurface}
          prefersReducedMotion={Boolean(prefersReducedMotion)}
        />
      </div>
    </header>
  );
}

interface NavbarActionsProps {
  onOpenSearch: () => void;
  onOpenAuth: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  isDarkHeroSurface: boolean;
  prefersReducedMotion: boolean;
}

function NavbarActions({
  onOpenSearch,
  onOpenAuth,
  darkMode,
  onToggleDarkMode,
  isDarkHeroSurface,
  prefersReducedMotion,
}: NavbarActionsProps) {
  const lastClosedAtRef = useRef(0);
  const canInstantOpen = () => Date.now() - lastClosedAtRef.current < 320;
  const markClosed = () => {
    lastClosedAtRef.current = Date.now();
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <IconTooltipButton
        label="Search doctor"
        onClick={onOpenSearch}
        dismissOnClick
        isDarkHeroSurface={isDarkHeroSurface}
        prefersReducedMotion={prefersReducedMotion}
        canInstantOpen={canInstantOpen}
        onTooltipClose={markClosed}
      >
        <Search className="h-4 w-4" strokeWidth={1.85} />
      </IconTooltipButton>

      <IconTooltipButton
        label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
        onClick={onToggleDarkMode}
        ariaPressed={darkMode}
        isDarkHeroSurface={isDarkHeroSurface}
        prefersReducedMotion={prefersReducedMotion}
        canInstantOpen={canInstantOpen}
        onTooltipClose={markClosed}
      >
        {darkMode ? (
          <Sun className="h-4 w-4" strokeWidth={1.85} />
        ) : (
          <Moon className="h-4 w-4" strokeWidth={1.85} />
        )}
      </IconTooltipButton>

      <Suspense
        fallback={
          <button
            type="button"
            onClick={onOpenAuth}
            className={`ml-1 h-[31px] px-4 rounded-full text-[12.5px] font-medium inline-flex items-center justify-center cliniq-control ${
              isDarkHeroSurface
                ? "bg-[var(--cliniq-obsidian-cta)] text-[var(--cliniq-black)] hover:bg-white"
                : "bg-pill text-pill-ink hover:opacity-90"
            }`}
          >
            Start free
          </button>
        }
      >
        <NavbarPrimarySlot
          isDarkHeroSurface={isDarkHeroSurface}
          onOpenAuth={onOpenAuth}
        />
      </Suspense>
    </div>
  );
}

function NavbarPrimarySlot({
  isDarkHeroSurface,
  onOpenAuth,
}: {
  isDarkHeroSurface: boolean;
  onOpenAuth: () => void;
}) {
  const viewer = useLandingViewer();
  const ctaClass = `ml-1 h-[31px] px-4 rounded-full text-[12.5px] font-medium inline-flex items-center justify-center whitespace-nowrap cliniq-control ${
    isDarkHeroSurface
      ? "bg-[var(--cliniq-obsidian-cta)] text-[var(--cliniq-black)] hover:bg-white"
      : "bg-pill text-pill-ink hover:opacity-90"
  }`;

  if (viewer.kind === "patient") {
    return (
      <Link href="/profile" className={ctaClass}>
        Go to profile
      </Link>
    );
  }
  if (viewer.kind === "doctor_no_plan") {
    return (
      <a href="#pricing" className={ctaClass}>
        Choose plan
      </a>
    );
  }
  if (viewer.kind === "clinic_member") {
    return (
      <Link href={viewer.workspacePath} className={ctaClass}>
        Dashboard
      </Link>
    );
  }

  return (
    <button type="button" onClick={onOpenAuth} className={ctaClass}>
      Start free
    </button>
  );
}

interface IconTooltipButtonProps {
  label: string;
  onClick: () => void;
  ariaPressed?: boolean;
  dismissOnClick?: boolean;
  isDarkHeroSurface: boolean;
  prefersReducedMotion: boolean;
  canInstantOpen: () => boolean;
  onTooltipClose: () => void;
  children: ReactNode;
}

function IconTooltipButton({
  label,
  onClick,
  ariaPressed,
  dismissOnClick = false,
  isDarkHeroSurface,
  prefersReducedMotion,
  canInstantOpen,
  onTooltipClose,
  children,
}: IconTooltipButtonProps) {
  const [open, setOpen] = useState(false);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearTimers();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const scheduleOpen = () => {
    clearTimers();
    if (canInstantOpen()) {
      setOpen(true);
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, 90);
  };

  const scheduleClose = () => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      onTooltipClose();
      setOpen(false);
    }, 90);
  };

  return (
    <div
      className="relative inline-flex items-center justify-center"
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") scheduleClose();
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-pressed={ariaPressed}
        onPointerEnter={(e) => {
          if (e.pointerType !== "touch") scheduleOpen();
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) {
            clearTimers();
            setOpen(true);
          }
        }}
        onBlur={() => {
          clearTimers();
          setOpen(false);
        }}
        onClick={() => {
          if (dismissOnClick) {
            clearTimers();
            setOpen(false);
          }
          onClick();
        }}
        className={`h-8 w-8 rounded-full inline-flex items-center justify-center cliniq-control ${
          isDarkHeroSurface
            ? "text-slate-100 hover:bg-white/12"
            : "text-ink hover:bg-black/6"
        }`}
      >
        {children}
      </button>

      <AnimatePresence>
        {open && (
          <motion.span
            aria-hidden="true"
            onPointerEnter={clearTimers}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -3, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -2, scale: 0.97 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.01 : 0.14,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={`absolute top-[calc(100%+7px)] left-1/2 -translate-x-1/2 z-50 origin-top whitespace-nowrap rounded-full px-3 py-[7px] text-[12px] font-medium leading-none tracking-[-0.01em] select-none before:content-[''] before:absolute before:-top-2 before:inset-x-0 before:h-2 ${
              isDarkHeroSurface
                ? "bg-[var(--cliniq-obsidian-cta)] text-[var(--cliniq-black)] shadow-[0_10px_24px_-6px_rgba(0,0,0,0.45)]"
                : "bg-pill text-pill-ink shadow-[0_8px_20px_-6px_rgba(17,19,24,0.28)]"
            }`}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
