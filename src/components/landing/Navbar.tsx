"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Search, Sparkles, MonitorSmartphone, ArrowRight } from "lucide-react";

interface NavbarProps {
  onOpenAuthModal: (mode: "google" | "demo") => void;
}

export function Navbar({ onOpenAuthModal }: NavbarProps) {
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  const navItems = [
    { label: "Booking Engine", href: "#booking-engine" },
    { label: "Voice AI", href: "#voice-ai" },
    { label: "Live Queue TV", href: "#features" },
    { label: "Pricing", href: "#pricing" },
  ];

  return (
    <header className="fixed top-4 inset-x-0 z-50 px-4 sm:px-6 flex justify-center pointer-events-none">
      <motion.nav
        initial={{ y: -24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", bounce: 0, duration: 0.45 }}
        className="pointer-events-auto glass-nav w-full max-w-6xl rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-4"
      >
        {/* Brand */}
        <a
          href="#"
          className="flex items-center gap-2.5 group tactile-press shrink-0"
        >
          <div className="h-9 w-9 rounded-xl bg-[#0f766e] flex items-center justify-center shadow-sm shadow-teal-900/20 relative overflow-hidden">
            <span className="text-white font-bold text-lg tracking-tight">
              Q
            </span>
            <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#5eead4] animate-pulse" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-semibold text-[15px] tracking-tight text-[#0f172a]">
              Cliniq
            </span>
            <span className="text-[10px] font-medium text-[#0f766e] tracking-wide uppercase">
              Clinic OS
            </span>
          </div>
        </a>

        {/* Center Nav Links */}
        <div
          className="hidden md:flex items-center gap-1"
          onMouseLeave={() => setHoveredNav(null)}
        >
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onMouseEnter={() => setHoveredNav(item.href)}
              className="relative px-3.5 py-1.5 text-sm font-medium text-[#475569] hover:text-[#0f172a] transition-colors rounded-xl"
            >
              {hoveredNav === item.href && (
                <motion.span
                  layoutId="nav-pill"
                  transition={{ type: "spring", bounce: 0.15, duration: 0.32 }}
                  className="absolute inset-0 bg-slate-900/[0.05] rounded-xl -z-10"
                />
              )}
              {item.label}
            </a>
          ))}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenAuthModal("demo")}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[#475569] hover:text-[#0f172a] hover:bg-slate-900/[0.04] transition-colors tactile-press"
          >
            <Search className="h-3.5 w-3.5 text-[#0f766e]" />
            Find Doctor
          </button>

          <button
            type="button"
            onClick={() => onOpenAuthModal("google")}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium text-[#0f172a] bg-white border border-slate-200/80 hover:border-slate-300 shadow-xs tactile-press"
          >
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
            <span className="hidden sm:inline">Google Login</span>
          </button>

          <a
            href="#pricing"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-[#0f766e] hover:bg-[#115e59] shadow-sm shadow-teal-900/20 tactile-press"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Start Free</span>
            <ArrowRight className="h-3.5 w-3.5 hidden sm:inline" />
          </a>
        </div>
      </motion.nav>
    </header>
  );
}
