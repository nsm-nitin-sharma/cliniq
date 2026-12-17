---
trigger: always_on
---

# Cliniq Living Docs & Architecture Rule

1. **Design Invariants (`design.md`)**: On every UI/frontend task, strictly follow `design.md` — specifically `#F8F4ED` (Primary Canvas) and `#225BFF` (Primary Brand Accent), platform typography, tabular numerals, Apple Design motion, Modern Web Guidance native primitives, and Unslop/Hallmark craft.
2. **Master Plan (`plan.md`)**: Track every feature, requirement, and phase in `plan.md`.
3. **Instant Sync**: Whenever the user specifies a new design rule, preference, or platform requirement in any prompt, immediately update `design.md`, `plan.md`, and `rule.md` so nothing is ever lost.
4. **Founder Engineering Mandates (`rule.md`)**: Future-proof zero-rework database architecture, strict 1-person-per-slot database lock (zero double-booking under any race condition), hardcore security, never read/view/modify/print `.env.local` secrets or the user's DB password, and an **Optimization-First Engineering Mandate** (always apply latency/load/query/storage-reducing techniques like Bloom filters, sharded caches, Singleflight, and composite indexes before building any feature).
5. **Git Milestone Discipline**: Never push to `main`; commit and push to `ai` after every milestone or significant achievement.
