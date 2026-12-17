"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { signIn } from "next-auth/react";
import { motion, useReducedMotion } from "motion/react";
import {
  X,
  Search,
  Stethoscope,
  CornerDownLeft,
  Loader2,
  UserRound,
} from "lucide-react";
import type { AuthRoleIntent } from "@/lib/viewer-types";

interface ClinicDialogProps {
  open: boolean;
  mode: "google" | "staff" | "search" | "privacy" | "terms";
  authRole: AuthRoleIntent;
  onChangeAuthRole: (role: AuthRoleIntent) => void;
  onClose: () => void;
}

export interface SearchDoctorResult {
  id: string;
  name: string;
  specialty: string;
  clinic: string;
  clinicSlug: string | null;
  doctorSlug: string | null;
  badge: string | null;
}

export function ClinicDialog({
  open,
  mode,
  authRole,
  onChangeAuthRole,
  onClose,
}: ClinicDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchDoctorResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [authPending, setAuthPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const queryCacheRef = useRef<Map<string, SearchDoctorResult[]>>(new Map());
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open || mode !== "search") return;
    const normalized = query.trim().toLowerCase();
    const cached = queryCacheRef.current.get(normalized);
    if (cached) {
      const raf = window.requestAnimationFrame(() => {
        setResults(cached);
        setSearching(false);
      });
      return () => window.cancelAnimationFrame(raf);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/search/doctors?q=${encodeURIComponent(normalized)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const json = await res.json();
          const hits = Array.isArray(json.results) ? json.results : [];
          if (queryCacheRef.current.size >= 100) {
            const oldest = queryCacheRef.current.keys().next().value;
            if (oldest !== undefined) queryCacheRef.current.delete(oldest);
          }
          queryCacheRef.current.set(normalized, hits);
          setResults(hits);
        }
      } catch {
        // ignore abort errors during rapid typing
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, normalized ? 45 : 0);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, mode, query]);

  const closeAnimated = async () => {
    const dlg = dialogRef.current;
    if (!dlg || !dlg.open) return;

    const supportsExit =
      typeof CSS !== "undefined" &&
      CSS.supports("overlay", "auto") &&
      CSS.supports("transition-behavior", "allow-discrete");

    if (!supportsExit) {
      dlg.setAttribute("data-closing", "");
      const anims = dlg.getAnimations({ subtree: true });
      if (anims.length > 0) {
        await Promise.race([
          Promise.allSettled(anims.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 240)),
        ]);
      }
      dlg.removeAttribute("data-closing");
    }

    dlg.close();
    onClose();
  };

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setStatusMessage(null);
      setQuery("");
      setSelectedIdx(0);
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open, mode]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (
        !("closedBy" in HTMLDialogElement.prototype) &&
        pressedOutside &&
        isOutside(e)
      ) {
        closeAnimated();
      }
    };
    const onCancel = (e: Event) => {
      e.preventDefault();
      closeAnimated();
    };
    const onNativeClose = () => {
      dlg.returnValue = "";
      onClose();
    };

    dlg.addEventListener("pointerdown", onDown);
    dlg.addEventListener("pointerup", onUp);
    dlg.addEventListener("cancel", onCancel);
    dlg.addEventListener("close", onNativeClose);
    return () => {
      dlg.removeEventListener("pointerdown", onDown);
      dlg.removeEventListener("pointerup", onUp);
      dlg.removeEventListener("cancel", onCancel);
      dlg.removeEventListener("close", onNativeClose);
    };
  });

  const trimmed = query.trim();
  const activeItems = results;

  const selectAndGoToBooking = (chosen?: SearchDoctorResult) => {
    const targetDoc = chosen ?? activeItems[selectedIdx];
    void closeAnimated();
    if (targetDoc?.doctorSlug) {
      router.push(`/d/${encodeURIComponent(targetDoc.doctorSlug)}`);
      return;
    }
    if (targetDoc?.clinicSlug) {
      router.push(`/c/${encodeURIComponent(targetDoc.clinicSlug)}`);
      return;
    }
    const target = document.getElementById("workbench");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="cliniq-modal-heading"
      className="cliniq-modal"
    >
      {mode === "search" ? (
        <div className="flex flex-col">
          {/* Astryx Command Bar Input Header */}
          <div className="px-4 h-12 border-b border-rule flex items-center gap-3">
            <Search
              className="h-4 w-4 text-muted shrink-0"
              strokeWidth={1.6}
            />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIdx(0);
              }}
              onKeyDown={(e) => {
                if (activeItems.length === 0) return;
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSelectedIdx((i) => (i + 1) % activeItems.length);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSelectedIdx(
                    (i) => (i - 1 + activeItems.length) % activeItems.length
                  );
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  selectAndGoToBooking();
                }
              }}
              aria-label="Search doctors or clinics"
              placeholder="Search..."
              className="cliniq-search-input flex-1 h-full bg-transparent text-[14px] text-ink placeholder:text-muted"
            />
          </div>

          {/* Middle Panel: Empty ("Type to search" or Paid Sponsored Ads) / Live Postgres Results */}
          {!trimmed ? (
            activeItems.length > 0 ? (
              <div className="max-h-[340px] overflow-y-auto p-2 space-y-0.5">
                {activeItems.map((ad, idx) => {
                  const active = selectedIdx === idx;
                  return (
                    <button
                      key={ad.id}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => selectAndGoToBooking(ad)}
                      className={`w-full rounded-xl px-3 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                        active ? "bg-recessed" : "hover:bg-recessed/60"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Stethoscope
                          className="h-4 w-4 text-muted shrink-0"
                          strokeWidth={1.6}
                        />
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-ink truncate">
                            {ad.name}
                          </div>
                          <div className="text-[12px] text-muted truncate">
                            {ad.specialty} · {ad.clinic}
                          </div>
                        </div>
                      </div>
                      {ad.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-bento-pill text-brand text-[10.5px] font-medium shrink-0">
                          {ad.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="h-[118px] flex items-center justify-center px-6">
                <p id="cliniq-modal-heading" className="text-[13px] text-muted">
                  Type to search
                </p>
              </div>
            )
          ) : searching && activeItems.length === 0 ? (
            <div className="h-[118px] flex items-center justify-center px-6">
              <p className="text-[13px] text-muted">Searching...</p>
            </div>
          ) : activeItems.length === 0 ? (
            <div className="h-[118px] flex items-center justify-center px-6">
              <p className="text-[13px] text-muted">
                No matching doctors or clinics found
              </p>
            </div>
          ) : (
            <div className="max-h-[340px] overflow-y-auto p-2 space-y-0.5">
              {activeItems.map((doc, idx) => {
                const active = selectedIdx === idx;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={() => selectAndGoToBooking(doc)}
                    className={`w-full rounded-xl px-3 py-2.5 text-left flex items-center justify-between gap-3.5 transition-colors ${
                      active ? "bg-recessed" : "hover:bg-recessed/60"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Stethoscope
                        className="h-4 w-4 text-muted shrink-0"
                        strokeWidth={1.6}
                      />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium text-ink truncate">
                          {doc.name}
                        </div>
                        <div className="text-[12px] text-muted truncate">
                          {doc.specialty} · {doc.clinic}
                        </div>
                      </div>
                    </div>
                    {doc.badge && (
                      <span className="text-[11.5px] font-medium text-muted shrink-0 tabular-nums">
                        {doc.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Astryx Bottom Keyboard Hint Bar */}
          <div className="border-t border-rule px-4 py-2.5 flex items-center gap-4 text-[11.5px] text-muted">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-recessed border border-rule text-[10.5px] text-ink font-sans">
                ↑
              </kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-recessed border border-rule text-[10.5px] text-ink font-sans">
                ↓
              </kbd>
              <span className="ml-0.5">Navigate</span>
            </span>

            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-recessed border border-rule text-[10.5px] text-ink font-sans inline-flex items-center">
                <CornerDownLeft className="h-2.5 w-2.5" strokeWidth={1.75} />
              </kbd>
              <span>Select</span>
            </span>

            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-recessed border border-rule text-[10.5px] text-ink font-sans">
                Esc
              </kbd>
              <span>Close</span>
            </span>
          </div>
        </div>
      ) : (
        <div className="p-6 sm:p-7 space-y-5 relative">
          <button
            type="button"
            onClick={closeAnimated}
            aria-label="Close dialog"
            className="absolute top-5 right-5 h-8 w-8 rounded-full bg-recessed flex items-center justify-center text-ink cliniq-control"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>

          {mode === "google" ? (
            <>
              <div className="space-y-2.5 pr-8">
                <h1
                  id="cliniq-modal-heading"
                  className="text-[22px] font-semibold text-ink flex items-center gap-2 leading-none"
                >
                  <span>Sign in to</span>
                  <Image
                    src="/brand/cliniq-wordmark.png"
                    alt="Cliniq"
                    width={716}
                    height={185}
                    className="h-[22px] w-auto object-contain inline-block translate-y-[2.5px]"
                  />
                </h1>
                <p className="text-[14px] text-muted">
                  {authRole === "doctor"
                    ? "Sign in with Google to choose a clinic plan or enter your doctor & staff workspace."
                    : "Sign in with Google to search verified doctors, book slots, and manage your visits."}
                </p>
              </div>

              {/* Role Selector Pill Switch (Doctor / Clinic vs Patient) */}
              <div
                role="radiogroup"
                aria-label="Account role"
                className="grid grid-cols-2 p-1 rounded-full bg-recessed border border-rule"
              >
                {(
                  [
                    {
                      id: "doctor",
                      label: "Doctor / Clinic",
                      Icon: Stethoscope,
                    },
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
                      onClick={() => onChangeAuthRole(id)}
                      className={`relative h-9 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                        selected ? "text-ink" : "text-muted hover:text-ink"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="cliniq-dialog-role-pill"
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
                autoFocus
                disabled={authPending}
                aria-busy={authPending}
                onClick={async () => {
                  try {
                    setAuthPending(true);
                    setStatusMessage(null);
                    await signIn("google", {
                      redirectTo: `/auth/post-login?intent=${authRole}`,
                    });
                  } catch {
                    setAuthPending(false);
                    setStatusMessage(
                      "Unable to reach Google sign-in right now. Please try again."
                    );
                  }
                }}
                className="w-full h-11 px-4 rounded-full bg-pill hover:opacity-90 disabled:opacity-65 flex items-center justify-center gap-3 text-[14px] font-medium text-pill-ink cliniq-control"
              >
                {authPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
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
                  {authPending
                    ? "Connecting to Google..."
                    : authRole === "doctor"
                      ? "Continue with Google as Doctor"
                      : "Continue with Google as Patient"}
                </span>
              </button>

              {statusMessage && (
                <p className="rounded-xl bg-recessed p-3 text-[13px] text-ink">
                  {statusMessage}
                </p>
              )}
            </>
          ) : mode === "staff" ? (
            <>
              <div className="space-y-2.5 pr-8">
                <h1
                  id="cliniq-modal-heading"
                  className="text-[22px] font-semibold text-ink flex items-center gap-2 leading-none"
                >
                  <span>Staff sign in to</span>
                  <Image
                    src="/brand/cliniq-wordmark.png"
                    alt="Cliniq"
                    width={716}
                    height={185}
                    className="h-[22px] w-auto object-contain inline-block translate-y-[2.5px]"
                  />
                </h1>
                <p className="text-[14px] text-muted">
                  Sign in with the Google email added by your doctor or clinic
                  admin. Your clinic workspace will open automatically.
                </p>
              </div>

              <button
                type="button"
                autoFocus
                disabled={authPending}
                aria-busy={authPending}
                onClick={async () => {
                  try {
                    setAuthPending(true);
                    setStatusMessage(null);
                    await signIn("google", {
                      redirectTo: "/auth/post-login?intent=staff",
                    });
                  } catch {
                    setAuthPending(false);
                    setStatusMessage(
                      "Unable to reach Google sign-in right now. Please try again."
                    );
                  }
                }}
                className="w-full h-11 px-4 rounded-full bg-pill hover:opacity-90 disabled:opacity-65 flex items-center justify-center gap-3 text-[14px] font-medium text-pill-ink cliniq-control"
              >
                {authPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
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
                  {authPending
                    ? "Connecting to Google..."
                    : "Continue with Google as Staff"}
                </span>
              </button>

              {statusMessage && (
                <p className="rounded-xl bg-recessed p-3 text-[13px] text-ink">
                  {statusMessage}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="space-y-2.5 pr-8">
                <Image
                  src="/brand/cliniq-wordmark.png"
                  alt="Cliniq"
                  width={716}
                  height={185}
                  className="h-6 w-auto object-contain"
                />
                <h1
                  id="cliniq-modal-heading"
                  className="text-[20px] font-semibold text-ink"
                >
                  {mode === "privacy"
                    ? "Privacy & clinic security"
                    : "Terms of service"}
                </h1>
                <p className="text-[14px] text-muted leading-relaxed">
                  {mode === "privacy"
                    ? "Patient charts, prescriptions, and contact details stay scoped strictly to each clinic with encrypted storage and automatic waiting-room privacy options."
                    : "Every clinic begins with a 7-day full-feature trial. Paid subscriptions cover up to 3 doctors and 1 staff member, and patient slot booking fees process securely via Razorpay."}
                </p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={closeAnimated}
                className="w-full h-10 rounded-full bg-pill hover:opacity-90 text-pill-ink text-[13.5px] font-medium cliniq-control"
              >
                Done
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
