"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles, X } from "lucide-react";
import { Quincy3D } from "./Quincy3D";

const SCROLL_TIPS = [
  {
    threshold: 0.14,
    text: "Zero double-bookings — even if 1,000 patients click the same slot!",
  },
  {
    threshold: 0.36,
    text: "Doctors just press Space and speak: 'Decrease Metformin to 200mg'.",
  },
  {
    threshold: 0.58,
    text: "Your waiting room TV updates live with zero manual refresh.",
  },
  {
    threshold: 0.78,
    text: "Install Cliniq as a Chrome App — works right on your clinic desk!",
  },
];

export function QuincyFloatingCompanion() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [showBubble, setShowBubble] = useState(true);
  const [clicks, setClicks] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll <= 0) return;
      const progress = window.scrollY / maxScroll;

      // Appear after scrolling past the hero
      setVisible(progress > 0.12);

      // Pick contextual surprise tip based on scroll depth
      let matched = 0;
      for (let i = 0; i < SCROLL_TIPS.length; i++) {
        if (progress >= SCROLL_TIPS[i].threshold) {
          matched = i;
        }
      }
      setTipIndex(matched);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (dismissed) return null;

  const activeTip =
    clicks > 0 && clicks % 3 === 0
      ? "Hehe! Ready to transform your clinic? Start free anytime!"
      : SCROLL_TIPS[tipIndex]?.text;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 40, scale: 0.85 }}
          transition={{ type: "spring", bounce: 0.25, duration: 0.45 }}
          className="fixed bottom-5 right-5 z-40 flex items-end gap-2.5 pointer-events-none"
        >
          <AnimatePresence mode="wait">
            {showBubble && (
              <motion.div
                key={activeTip}
                initial={{ opacity: 0, x: 12, scale: 0.94 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 8, scale: 0.95 }}
                transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                className="pointer-events-auto glass-card max-w-[235px] rounded-2xl px-3.5 py-2.5 text-xs font-medium text-[#0f172a] shadow-lg relative"
              >
                <button
                  type="button"
                  onClick={() => setShowBubble(false)}
                  aria-label="Hide Quincy tip"
                  className="absolute -top-2 -left-2 h-5 w-5 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 shadow-sm tactile-press"
                >
                  <X className="h-3 w-3" />
                </button>
                <div className="flex items-start gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#0f766e] shrink-0 mt-0.5" />
                  <span className="leading-snug">{activeTip}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="pointer-events-auto relative group">
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Dismiss Quincy companion"
              className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-1 right-0 z-10 h-5 w-5 rounded-full bg-white/90 border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 shadow-sm"
            >
              <X className="h-3 w-3" />
            </button>
            <div
              className="h-24 w-24 rounded-full glass-card flex items-center justify-center overflow-hidden shadow-xl border border-teal-500/20"
              title="Click Quincy!"
            >
              <Quincy3D
                size="mini"
                className="h-24 w-24"
                onInteract={() => {
                  setClicks((c) => c + 1);
                  setShowBubble(true);
                }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
