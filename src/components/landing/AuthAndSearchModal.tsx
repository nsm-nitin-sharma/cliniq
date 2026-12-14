"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X, Search, Star, Calendar, ArrowRight, ShieldCheck } from "lucide-react";

interface AuthAndSearchModalProps {
  mode: "google" | "demo" | null;
  onClose: () => void;
}

const SAMPLE_DOCTORS = [
  {
    name: "Dr. Arjun Rao, MD",
    specialty: "Cardiologist",
    clinic: "Aura Heart & Care Clinic, Bengaluru",
    rating: "4.9",
    reviews: 312,
    nextSlot: "Today, 10:30 AM",
    fee: "₹1,200",
  },
  {
    name: "Dr. Meera Iyer, MS",
    specialty: "Orthopedic Surgeon",
    clinic: "Apex Bone & Joint Center, Mumbai",
    rating: "4.8",
    reviews: 248,
    nextSlot: "Today, 11:45 AM",
    fee: "₹900",
  },
  {
    name: "Dr. Kabir Malhotra",
    specialty: "Dermatologist",
    clinic: "Lumina Skin Studio, Delhi",
    rating: "4.9",
    reviews: 419,
    nextSlot: "Tomorrow, 09:30 AM",
    fee: "₹800",
  },
];

export function AuthAndSearchModal({
  mode,
  onClose,
}: AuthAndSearchModalProps) {
  const [query, setQuery] = useState("");
  const [googleStatus, setGoogleStatus] = useState<string | null>(null);

  const filtered = SAMPLE_DOCTORS.filter(
    (d) =>
      d.name.toLowerCase().includes(query.toLowerCase()) ||
      d.specialty.toLowerCase().includes(query.toLowerCase()) ||
      d.clinic.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <AnimatePresence>
      {mode && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: "spring", bounce: 0, duration: 0.32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-slate-200/80 relative"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="absolute top-4 right-4 h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 tactile-press"
            >
              <X className="h-4 w-4" />
            </button>

            {mode === "google" ? (
              <div className="space-y-5 pt-1">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f766e] mb-1">
                    <ShieldCheck className="h-4 w-4" />
                    Clinic &amp; Doctor Onboarding
                  </div>
                  <h3 className="text-2xl font-bold text-[#0f172a]">
                    Sign in to Cliniq
                  </h3>
                  <p className="text-sm text-[#475569] mt-1">
                    Start free in 60 seconds. Installable as a Chrome desktop
                    app right after sign-in.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setGoogleStatus(
                      "Google OAuth (Auth.js) will connect in Phase 2 once Supabase & Google Client ID are configured."
                    )
                  }
                  className="w-full py-3.5 px-4 rounded-2xl border border-slate-300 hover:border-slate-400 bg-white flex items-center justify-center gap-3 font-semibold text-sm text-[#0f172a] shadow-xs tactile-press"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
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
                  Continue with Google
                </button>

                {googleStatus && (
                  <div className="rounded-2xl bg-[#0f766e]/10 border border-[#0f766e]/20 p-3 text-xs text-[#0f172a]">
                    {googleStatus}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 pt-1">
                <div>
                  <h3 className="text-xl font-bold text-[#0f172a]">
                    Find a Doctor on Cliniq
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Search verified doctors, view Google Reviews &amp; 7-day
                    live slots.
                  </p>
                </div>

                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search doctor, specialty, or city..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-100 border border-transparent focus:border-[#0f766e] focus:bg-white outline-none text-sm"
                  />
                </div>

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {filtered.map((doc) => (
                    <div
                      key={doc.name}
                      className="rounded-2xl border border-slate-200 p-3.5 hover:border-[#0f766e]/50 transition-colors flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-sm text-[#0f172a]">
                          {doc.name}
                        </div>
                        <div className="text-xs text-[#475569]">
                          {doc.specialty} · {doc.clinic}
                        </div>
                        <div className="flex items-center gap-3 mt-1.5 text-[11px] font-medium">
                          <span className="inline-flex items-center gap-1 text-amber-600 tabular-nums">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                            {doc.rating} ({doc.reviews})
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#0f766e] tabular-nums">
                            <Calendar className="h-3 w-3" />
                            {doc.nextSlot}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-[#0f172a] tabular-nums mb-1.5">
                          {doc.fee}
                        </div>
                        <a
                          href="#booking-engine"
                          onClick={onClose}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#0f766e] text-white text-[11px] font-semibold tactile-press"
                        >
                          Book <ArrowRight className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
