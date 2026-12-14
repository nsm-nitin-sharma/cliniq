"use client";

import { ArrowRight, Sparkles } from "lucide-react";

interface FooterCTAProps {
  onOpenAuthModal: (mode: "google" | "demo") => void;
}

export function FooterCTA({ onOpenAuthModal }: FooterCTAProps) {
  return (
    <footer className="bg-[#f8f9fa] border-t border-slate-200/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20">
        <div className="rounded-3xl bg-[#0f766e] text-white p-8 sm:p-12 relative overflow-hidden shadow-xl">
          <div className="absolute -right-20 -bottom-24 w-80 h-80 rounded-full bg-teal-400/20 blur-3xl pointer-events-none" />
          <div className="max-w-2xl space-y-4 relative z-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              Ready in under 3 minutes
            </div>
            <h2 className="heading-type text-3xl sm:text-4xl font-bold">
              Give your clinic the calm, intelligent OS it deserves.
            </h2>
            <p className="text-teal-100 text-sm sm:text-base">
              Start on the free plan today with Google Login. Upgrade to Cliniq
              Pro anytime to unlock Voice AI, Live Waiting Room TV, and full
              patient EHR.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenAuthModal("google")}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-[#0f766e] font-semibold text-sm shadow-md hover:bg-teal-50 tactile-press"
              >
                <span>Start Free with Google</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuthModal("demo")}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/15 hover:bg-white/20 text-white font-semibold text-sm tactile-press"
              >
                Search Verified Doctors
              </button>
            </div>
          </div>
        </div>

        <div className="pt-12 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748b]">
          <div className="flex items-center gap-2">
            <span className="h-6 w-6 rounded-lg bg-[#0f766e] text-white font-bold flex items-center justify-center text-xs">
              Q
            </span>
            <span className="font-semibold text-[#0f172a]">Cliniq</span>
            <span>· Enterprise Clinic Operating System</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#booking-engine" className="hover:text-[#0f172a]">
              Booking Engine
            </a>
            <a href="#voice-ai" className="hover:text-[#0f172a]">
              Voice AI
            </a>
            <a href="#features" className="hover:text-[#0f172a]">
              Queue TV
            </a>
            <a href="#pricing" className="hover:text-[#0f172a]">
              Pricing
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
