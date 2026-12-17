# Cliniq — Design System & Visual Invariants (`design.md`)

> **Mandatory Rule:** Every page, dashboard, modal, PDF, and component in Cliniq MUST adhere to these invariants unless explicitly overridden by the user.

---

## 1. Core Brand Palette (Immutable)

Derived from the user-specified reference palette:

| Token | Hex | Role | Usage Rules |
| :--- | :--- | :--- | :--- |
| `--cliniq-ivory` | `#F8F4ED` | **Primary / Canvas** | Default page background, warm editorial paper canvas, light surfaces. |
| `--cliniq-blue` | `#225BFF` | **Primary / Display & Accent** | Giant hero display typography, brand mark/accents, active tab underlines, key telemetry highlights. |
| `--cliniq-black-btn` | `#0F1115` | **Button Fill (Black)** | Primary & CTA button backgrounds with `#F8F4ED` / `#FFFFFF` text (never use generic gradient buttons). |
| `--cliniq-surface` | `#FFFFFF` | **Elevated Surface** | Crisp floating/editorial surfaces sitting above `#F8F4ED`. |
| `--cliniq-recessed` | `#EFECE4` | **Recessed Well** | Subtle borders, inactive pills, secondary containers, table headers. |
| `--cliniq-ink` | `#111318` | **Primary Ink** | High-contrast body copy, headings, clinical values (≥ 4.5:1 contrast on `#F8F4ED`). |
| `--cliniq-ink-muted` | `#525866` | **Secondary Ink** | Metadata, timestamps, secondary labels. |
| `--cliniq-dark-canvas` | `#0C0F16` | **Dark Stage / TV Mode** | Waiting Room TV display (`/tv`), Voice AI hardware console, Pro/evening dark mode. |

### Semantic Clinical Status Colors
*(Never rely on color alone — always pair with an icon or explicit label per WCAG 1.4.1.)*
- **Confirmed / Paid / Normal Vitals**: `#059669` (Emerald)
- **Payment Hold / Pending / Queue Warning**: `#D97706` (Amber)
- **Allergy Alert / Critical / Conflict**: `#DC2626` (Crimson)

---

## 2. Typography & Numerical Precision

- **Font Stack**: Native platform system font (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif`) for instant load, native optical sizing, and offline-resilient builds.
- **Monospace Stack**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` for token numbers, timestamps, dosages, and diagnostic codes.
- **Optical Tracking & Leading**:
  - Large display headlines: negative tracking (`-0.03em` to `-0.04em`), tight leading (`0.95`–`1.05`).
  - Body text: comfortable leading (`1.48`–`1.55`), tracking near `0`.
  - Small labels: slightly positive tracking (`+0.04em`).
- **Tabular Numerals (`font-variant-numeric: tabular-nums`)**: Mandatory on all appointment slot times, countdown timers, queue token numbers, medication dosages, vitals, and prices.

---

## 3. Interaction, Motion & Modern Web Standards

1. **Apple Design Motion Physics**:
   - **Zero Latency**: Highlight & scale (`scale(0.97)`) on `pointerdown`, never wait for `click` release.
   - **Interruptible Springs**: Default critically damped (`bounce: 0, duration: 0.3–0.4s`); use slight bounce (`bounce: 0.2`) only for momentum-driven flicks/drags.
   - **Spatial Consistency**: Enter and exit along the same axis; anchor popovers/menus to their trigger (`transform-origin`).
   - **Translucent Materials**: Floating bars & overlays use `backdrop-filter: blur(20px) saturate(180%)` with subtle top-edge light catch.
2. **Modern Web Guidance Standards**:
   - Use native `<dialog>` (`showModal()`, `closedby="any"`, `overscroll-behavior: contain`, `@starting-style`, `transition-behavior: allow-discrete`, `overlay`) instead of custom modal divs.
   - Use CSS Scroll-Driven Animations (`scroll()`, `view()`) with `@supports` and `IntersectionObserver` fallbacks.
   - Use CSS Anchor Positioning (`anchor-name`, `position-anchor`) and View Transitions (`document.startViewTransition`) where appropriate.
   - Honor `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`, and `forced-colors: active`.
3. **Unslop & Hallmark Craft Gates**:
   - Zero generic "AI slop" (no purple-pink gradients, no emoji-stuffed labels, no meaningless filler cards, no arbitrary uneven spacing).
   - Every element must earn its place and maintain strict visual hierarchy across all pages.

---

## 4. Shared Components & Mascot Continuity

- **Brand Logo & Favicon**:
  - **Navbar, Favicon & PWA Icon Mark**: `public/brand/cliniq-logo.png` (transparent geometric cobalt `Q` mark). Render **alone** in the navbar without text beside it, and use for favicons (`src/app/icon.png`, `public/favicon.ico`) and PWA icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`).
  - **Full Wordmark**: Light mode variants `public/brand/cliniq-wordmark.png` (cobalt `#225BFF`), `cliniq-wordmark-sage.png` (olive `#485425`), `cliniq-wordmark-white.png` (white `#EDF1F5`), `cliniq-wordmark-espresso.png` (espresso `#271D17`), plus dark mode variants `cliniq-wordmark-dark-sage.png` (`#C3D4AC`), `cliniq-wordmark-dark-warm.png` (`#F3E285`) matched across light/dark hero mood slides, footer, modals, and dashboards.
- **Brand Mascot**: **Niko** — MUST always use the user's transparent assets (`niko-idle-transparent.png`, `niko-wave-transparent.png`, `niko-listening-transparent.png`, zero visible rectangular card/backdrop edge) with smooth opacity/scale crossfade on hover.
- **Future Requested Niko Poses** (to request from user as upcoming phases are built):
  - `niko-celebrate-transparent.png` — cheerful thumbs-up / celebration pose for Razorpay booking confirmation & 7-day trial onboarding success.
  - `niko-chart-transparent.png` — holding a miniature tablet/clipboard for empty-state / Doctor EHR dashboard guidance.
  - `niko-waiting-transparent.png` — calm seated / hourglass pose for the Waiting Room TV & live token status empty states.
- **Landing Page Direction**: Visually matches `astryx.atmeta.com` in both **Light & Dark Mode** (`Moon`/`Sun` toggle in top-right nav, persisted in `localStorage`): slim `h-13` (`52px`) fixed navbar with horizontally centered pills, extreme-right utility icon buttons (`Search doctor` and `Switch to dark mode` / `Switch to light mode` with `strokeWidth={1.85}` and Astryx capsule tooltips anchored below), transparent surface over hero until Section 2 reaches `y <= 52`, borderless frosted translucent navbar once scrolled into Section 2, oversized `CLINIQ` wordmark + `"Patients wait less and doctors focus more with AI doing busywork"` + flanking cards (no mascot inside Hero) cycling across 5 mood slides every 8s. Overlapping rounded sheet transitions cleanly onto consistent `bg-surface` (`#FFFFFF` light / `#191B20` dark) across **Section 2 (`Meet Niko` with pixel-registered hover crossfade)**, **Section 3 (Bento Grid)**, **Section 4 (`Inside Cliniq` spatial interactive gallery showing real patient names on Waiting Room TV)**, **Section 5 (Pricing)**, closing banner, and footer — free of backend/technical jargon on public surfaces.
- **Reference Assets**: Turnaround and expression sheets stored in `public/mascot/niko/` (`niko-idle.jpg`, `niko-wave.jpg`, `niko-turnaround.jpg`) alongside the user's transparent PNGs (`niko-idle-transparent.png`, `niko-wave-transparent.png`, `niko-listening-transparent.png`). Every generated pose, 3D model, or animation of Niko MUST stay 100% consistent with these sheets.
- **Landing Page Placement & Copy Decisions**:
  - Hero: Oversized `CLINIQ` wordmark (`w-[475px] h-[120px]`), asymmetric Plus Jakarta Sans tagline (`"Patients wait less and doctors focus"` regular 400 / `"more with AI doing busywork"` bold 700), full-width extreme-edge navbar (`Q` extreme left, utility controls + CTA extreme right), taller Astryx-proportioned Hero flanking cards, `h-[38px] min-w-[164px]` capsule CTAs, 5-dot switcher with solid active capsule (`width: 24px`) and `1.75px`-stroked hollow inactive rings (`width: 10px`), 12s manual slide hold → 8s auto switcher, and subtle curved sheet top peek (`-mt-7 sm:-mt-8 rounded-t-[28px] sm:rounded-t-[36px] overflow-clip`).
  - Content Sections (`Meet Niko`, `Platform`, `Inside Cliniq`, `Pricing`): Consistently left-aligned section headers along a single `max-w-[1200px]` grid axis on `bg-surface` white/dark-slate background, with spring `layoutId` pill switches across navigation, tabs, voice scope, booking durations, and billing cycle.
  - Section 2 (`Meet Niko`): Spatial 3-zone orbit (`#meet-niko`) with pixel-locked `idle`/`wave` smooth hover crossfade at center, spoken doctor voice triggers on left, and split live Patient Chart + Waiting Room outcome cards on right.
  - Section 3 (`Platform`): Asymmetric `#EBF1FE` / `#17223B` Bento grid.
  - Section 4 (`Inside Cliniq`): Spatial tabbed showcase (`Doctor voice AI`, `Smart booking`, `Waiting room TV` showing real patient names, `Patient record`).
  - Section 5 (`Pricing`) & Footer: 7-day trial vs Pro, rounded closing banner with `h-[38px] min-w-[164px]` capsule CTAs and subtle Niko wave peek, and clean non-technical footer.
  - Search Command Palette: Astryx-identical floating command bar (`Search...`, keyboard hints `↑ ↓ Navigate`, `↵ Select`, `Esc Close`, and custom transparent black/white scrollbar), showing paid **Sponsored** clinic ads when empty if active, defaulting strictly to `"Type to search"` when none exist.
- **Consistency Across Pages**: Landing page, Doctor Discovery, Booking Flow, Doctor EHR Dashboard, Staff Queue Console, and Waiting Room TV all share `#F8F4ED` / `#225BFF` (or `#0C0F16` / `#225BFF` for TV/dark surfaces) and the exact typography scale above.
