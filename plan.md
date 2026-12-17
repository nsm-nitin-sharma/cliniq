# Cliniq — Master Product & Engineering Plan (`plan.md`)

> **Single Source of Truth:** Every feature, architectural decision, security invariant, and implementation phase for **Cliniq** ("Clinic with a Q") is tracked here.

---

## 1. Product Vision & Multi-Tenant Business Model

- **Enterprise B2B Clinic SaaS & Multi-Clinic Architecture**: Sold to thousands of clinics and independent doctors (`Organization` → `Clinic` branches + `DoctorProfile` + `ClinicMembership`, supporting future multi-branch clinics and visiting doctors without schema rewrites). Each clinic gets an isolated tenant workspace, shareable booking links (`cliniq.app/c/<clinic-slug>`, `cliniq.app/d/<doctor-slug>`), and waiting-room QR codes.
- **Patient Identity vs. Strict Clinic EHR Isolation**: One global `PatientProfile` account (with optional `guardianProfileId` family dependents) gives patients unified booking history across Cliniq, while all clinical charts (`ClinicPatient`, visits, vitals, diagnoses, prescriptions) remain **100% isolated per clinic** (`clinicId`). Online self-service bookings **strictly require Google Login** before a slot can be held or booked (stopping anonymous hold spam and guaranteeing verified emails for Rx delivery).
- **SaaS Subscription Tiers (Free Trial vs. Paid Pro)**:
  - **Free Plan (7-Day Limited-Feature Trial)**: 7-day limited access starting at clinic onboarding (no card upfront, capped doctors/staff/trial slots; shareable links, Google login, desktop PWA). **Excludes** `Voice Agentic AI copilot: Niko`, Live Waiting Room TV, direct email Rx delivery, and full data export/control. On Day 8 without upgrading, clinic enters **Read-Only Grace Mode** (doctors/staff can safely view/export existing records while new bookings and clinical edits pause behind a Pro upgrade prompt).
  - **Paid Plan (Cliniq Pro)**: **₹2,499/month** (billed monthly) or **₹1,999/month** (billed yearly), including **up to 3 doctors and 1 staff** (plus pre-built `maxDoctors`, `extraDoctorSeats`, `maxStaff`, `extraStaffSeats` scaling fields on `ClinicSubscription`) — unlocks unlimited bookings & durations, **Voice Agentic AI copilot: Niko**, **Live Waiting Room TV Display**, **Full Patient EHR & Branded Rx PDFs**, **Send prescription directly to patients by mail** (automated/1-click emailed Rx PDF), **Separate controls for doctors & front desk** (RBAC), **Google Reviews sync**, and **Full control over data** (full clinic data export in CSV/JSON/PDF, retention & deletion controls).
  - **Sponsored Clinic Search Placements (Ad Slots)**: Clinics can pay to appear as featured promoted listings inside the Global Search command palette (`Search...`), replacing the empty `"Type to search"` placeholder state at the top of the modal. When no active paid placements exist, the default state remains `"Type to search"`.
  - Enforced via backend `EntitlementGuard` (returning `403 UPGRADE_REQUIRED` when Free/expired trials hit Pro-only features like Niko Voice AI, email Rx dispatch, TV stream, or bulk data export) + frontend `usePlanFeature()`.

---

## 2. 100% Free-Tier Tech Stack & Hosting Portability

Every tool, service, and library uses open-source or generous free-tier infrastructure:

- **Frontend & PWA**: Next.js (App Router, TypeScript), Tailwind CSS, Motion, Three.js, Astryx + 21st.dev components. Doctor & Staff dashboards are **Chrome-installable PWAs** (`manifest.webmanifest` + Service Worker).
- **Auth**: Auth.js (NextAuth v5) with **Continue with Google** (with **Doctor / Clinic vs. Patient role selector** in the login modal & `/signin`, smart role-based post-login routing skipping any intermediate chooser, adaptive landing-page CTAs recognizing logged-in Patient / Doctor-no-plan / Active-clinic state, `/profile` full Patient Dashboard, plus Email/OTP) & RBAC (`SUPER_ADMIN`, `CLINIC_ADMIN`, `DOCTOR`, `RECEPTION_STAFF`, `PATIENT`).
- **Database**: **Supabase (PostgreSQL)** using PgBouncer transaction pooler (`DATABASE_URL`) for high concurrency + direct URL (`DIRECT_URL`) for Prisma migrations, with Row-Level Security (RLS) and `btree_gist`.
- **Realtime & Background Jobs**: Server-Sent Events (SSE) for live Waiting Room TV & queue updates; PostgreSQL/Upstash free-tier job scheduling for 7-minute payment hold expiry & reminders.
- **Payments**: **Razorpay Direct** collecting a **fixed platform booking fee (e.g., ₹49–₹99, configured by platform owner)** into one central account at booking time (consultation balance settled at clinic), with `clinic_payout_accounts` and `payment_transfers` tables pre-built for **future Razorpay Route** split payouts.
- **Voice & Agentic AI**: Free browser **Web Speech API** (`SpeechRecognition`) + **Gemini API Free Tier** function calling with local deterministic fallback.
- **Storage & PDFs**: Cloudflare R2 / Supabase Storage free tier for lab reports/imaging; `@react-pdf/renderer` for branded Rx & invoice PDFs.
- **Split-Deploy → Seamless VPS Migration**: Frontend and backend API/SSE URLs are decoupled via `NEXT_PUBLIC_API_URL` so Cliniq can run split (e.g., **Hostinger shared hosting + Render free tier**) today and move onto a single **VPS** in the future with zero code rewrites.

---

## 3. Core Platform Features (Exhaustive)

### A. Concurrency-Safe Appointment & Slot Engine
- Doctors configure **Services** with custom durations (e.g., 15m, 25m, 50m) and fees.
- Doctors manage **Weekly Working Hours** (open/close/split shifts), **Buffer Times**, **Date Overrides / Leaves / Emergency Blocks**, and **7-day+ Advance Windows**.
- **Global Doctor & Clinic Discovery**: Patients can search across Cliniq by doctor name, specialty, clinic name, or city/locality to view doctor profiles, **Google Reviews**, services, contact information, and live **7-day availability**, and book directly after Google Sign-In.
- **Strict 1-Person-Per-Slot Lock & Booking Sources**: PostgreSQL `tstzrange` + `EXCLUDE USING gist (doctor_id WITH =, time_range WITH &&) WHERE (status IN ('HELD', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'))`. Supports `bookingSource`: `ONLINE_PAID` (Google Login + 7-min Razorpay hold), `WALK_IN` (either patient **Scan-QR self-checkout** paying the fixed platform fee directly OR **1-tap Staff Desk Walk-In** atomically deducting the fixed fee from the clinic's **Prepaid Booking Wallet** — zero per-patient OTP checkout friction while guaranteeing 100% fee collection!), and `FOLLOW_UP`, plus pre-built cancellation/refund columns.
- **Two-Phase Payment Hold**: Clicking Pay atomically creates a `HELD` lock for 7 minutes with a live countdown; verified Razorpay webhook transitions `HELD` → `CONFIRMED`. Expired holds auto-release.

### B. Live Queue & Waiting Room Display
- **Waiting Room TV Screen (`/tv/<clinic-slug>`)**: High-contrast dark display updated in real time via SSE showing *Now Serving* (Token #, Cabin #, privacy toggle), *Up Next*, dynamic *Estimated Wait Time*, and *Doctor Status*.
- **Patient Mobile Live Tracker**: Real-time queue position link for booked patients.
- **Staff Queue Console**: Check-in, Call Next, **Drag-and-Drop Queue Reordering** (persisted atomically via `queueOrder` + `AuditLog`), Priority/Emergency Insert, No-Show, Reassign Room, and the **3-Path Walk-In Booking Model** (*Path 1*: 1-tap Prepaid Clinic Desk Wallet debit; *Path 2*: Patient Desk QR self-checkout `/walkin`; *Path 3*: Zero-balance fallback patient-pays QR hold).
  - *UI Handoff Note for Future Staff Dashboard Build*: When designing `/staff` UI from scratch, connect: (a) Prepaid Wallet Credit Pill + 1-click Pack Top-Up drawer (`GET /api/clinic/wallet`, `POST /api/clinic/wallet/topup-intent`), (b) 1-Tap Walk-In Form (`POST /api/staff/queue`) falling back cleanly to the Patient-Pays QR sheet (`POST /api/staff/queue/qr-hold`) on `402 INSUFFICIENT_WALLET_CREDITS`, and (c) Smooth Drag-and-Drop Queue list wired to `useQueueReorder` + `PATCH /api/staff/queue/reorder`.

### C. Doctor Clinical Workspace & Full Patient EHR
- **Patient Header**: Name, DOB/Age, Sex, Blood Group, Phone, Address, Emergency Contact, **Allergy Alert Banner**, Chronic Conditions, Past Surgeries.
- **Vitals & Trends**: BP, Pulse, SpO2, Temp, Weight, Height, BMI, Blood Sugar with historical trend sparklines.
- **Active Medications & Prescription History**: Ongoing meds, dosage (`500mg` → `200mg`), frequency (`1-0-1`), timing, duration, 1-click repeat/modify, and **Dosage Change Audit Trail**.
- **SOAP Consultation Notes, Lab Orders & Document Vault**: ICD-10 diagnosis tags, lab test orders, PDF/imaging upload & preview, 1-click branded **Digital Rx & Invoice PDF**, **direct email delivery of prescriptions to patients** (Pro), and **full clinic data ownership/export** (JSON/CSV/PDF bundle + deletion/audit controls, Pro).

### D. Context-Aware + Global Voice Agentic AI ("Cliniq Copilot")
- Activated via `Space` push-to-talk, mic toggle, or floating Dynamic-Island orb.
- **Patient-Scoped**: When Rahul's chart is open, *"Decrease Metformin from 500 to 200"* mutates **only** Rahul's active encounter/Rx.
- **Global Scope**: *"Call next patient"*, *"Open Priya's profile"*, *"Block tomorrow after 4 PM"*, *"Show today's revenue"* operate globally.
- **Clinical Safety Guardrails**: Allergy cross-checks + **Staged Action Confirmation Cards** (voice *"Confirm"* / *"Cancel"* or `Enter`/`Esc`) + instant **Undo** + immutable **Audit Log**.

### E. Non-Negotiable Founder Mandates (Security, DB Longevity & Performance)
- **Zero-Rework Extensible Database**: Schema engineered upfront so future business growth (multi-branch clinics, Razorpay Route split payouts, sponsored search placements, patient family members, emailed Rx tracking, voice AI audit trails, lab attachments, and custom per-clinic settings via `metadata` JSONB) never forces destructive schema rewrites.
- **Strict 1-Person-Per-Slot Lock**: PostgreSQL `tstzrange` + `btree_gist` `EXCLUDE USING gist` + atomic `HELD` lock + Razorpay idempotency guarantees it is physically impossible for 2 or more people to ever book the same or overlapping slot.
- **Hardcore Security**: Zero secrets in `NEXT_PUBLIC_*` or git (`.env.local` gitignored and never inspected/printed/modified after user password entry); fail-closed auth, strict server-side `clinicId` tenant scoping + RLS, encrypted PHI columns at rest, HttpOnly + `Secure` + `SameSite=Lax` cookies, strict Zod validation, rate limiting, CSRF/CSP/HSTS headers, and immutable `AuditLog` on every sensitive read/write/payment/slot-lock.
- **Lightning-Fast Buttery Performance**: Supabase PgBouncer transaction pooling, composite indexes across every hot query path (`clinicId`, `doctorId`, `timeRange`, `status`), global reusable **Bloom Filter + 32-Shard LRU Cache + Singleflight Coalescing + Negative Caching** (`src/lib/fast-lookup/`) for sub-millisecond search and uniqueness checks, edge/static asset caching, minimal round-trips, and smooth GPU-composited UI transitions under heavy parallel load.

---

## 4. Phased Implementation Roadmap

- [x] **Phase 1: Bespoke Landing Page, Transparent Logo/PWA & Mascot ("Niko")** *(Implemented with `#F8F4ED` & `#225BFF` invariants, transparent [cliniq-logo.png](public/brand/cliniq-logo.png), Chrome PWA manifest & SW, Niko poses, and verified with Hallmark `sloplint`, ESLint, and Next.js build)*
- [x] **Phase 2: Supabase Schema (`btree_gist`), Google Auth, RBAC, PWA & Limited-Trial / Pro Entitlements** *(Implemented zero-rework Prisma schema + SQL migration `0001_init_cliniq_core` with `btree_gist` 1-person-per-slot exclusion constraint, immutable `audit_logs` trigger, RLS across all 33 tables, AES-256-GCM PHI encryption + blind HMAC indexes, Auth.js v5 Google OAuth + Next 16 `proxy.ts`, RBAC DAL + `EntitlementGuard` + `/signin`, `/app`, `/onboarding`, `/dashboard`, `/staff`, `/bookings`, and verified live DB constraints)*
- [x] **Phase 3: Razorpay Direct/Route Patient Checkout & Public Doctor Profile / Booking Flow** *(Implemented `/d/[slug]` and `/c/[slug]` public doctor profile & 7-day slot engine backed by `ShardedLRUCache` + real-time SSE slot sync `/api/doctors/[slug]/slots/stream`, PostgreSQL `btree_gist` 7-min atomic slot holds, Google Sign-In booking gate preserving selected slot, Razorpay Direct Orders + constant-time HMAC signature/webhook verification + pre-wired Razorpay Route transfer support, and direct search-result navigation)*
- [x] **Phase 4: Live Waiting Room TV (`/tv/[slug]`), SSE Queue Engine & Staff Controls** *(Real-time `tv-pubsub` Sharded LRU bus streaming `/api/tv/[slug]/stream`, patient-name privacy formatting, Doctor Start/Next/Previous/Complete & Staff Wallet/QR queue transitions)*
- [x] **Phase 5: Doctor Clinical Workspace, Full EHR, Vitals, Dosage History, Rx PDFs, Direct Patient Email Rx & Data Export Controls** *(Collapsible Astryx/Apple rail `/dashboard`, encrypted SOAP charting, Bloom-filter fast patient search, dosage delta tracking, Print Rx pad, Pro Direct Email Rx dispatch & JSON Archive Export)*
- [x] **Phase 6: Voice Agentic AI ("Cliniq Copilot") with Dual-Scope & Allergy Guardrails** *(Sculptural fluid Acoustic `VoiceOrb` with idle/listening/thinking/working/confirmed/canceled states, Spacebar/Escape/`Hello Niko` activation, Patient vs Clinic dual scope, allergy cross-check & Undo audit logs)*
- [ ] **Phase 7: Concurrency Stress Testing, Security Audit & Split-Deploy / VPS Packaging**
