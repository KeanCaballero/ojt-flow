# OJT Flow — Project Overview & Architectural Direction

**Application Name:** OJT Flow  
**Tagline:** *Your internship. Your hours. Your progress.*  
**Category:** Mobile-First Personal Internship, Attendance & Accomplishment Management PWA  
**Target Timezone Default:** `Asia/Manila` (IANA, configurable per placement)  
**Blueprint Status:** Approved Design Direction (Pre-M1; Zero Implementation Code)

---

## 1. Executive Summary

**OJT Flow** is a single, unified, mobile-first Progressive Web Application (PWA) built to solve the day-to-day reality of On-the-Job Training (OJT) interns — starting with personal daily use in Philippine internships, engineered to showcase senior-level full-stack craftsmanship in a developer portfolio, and architected from day one to scale cleanly into a public, multi-tenant platform supporting companies and supervisors.

Rather than feeling like a clunky enterprise HR portal, OJT Flow feels like a calm, focused personal productivity tool designed around a **5-Second Daily Loop**: punch in or out with one tap (even offline), optionally jot down daily accomplishments right after clocking out, inspect a tamper-evident audit timeline at any time, and export print-ready Philippine OJT / CSC Form 48-style Daily Time Records (DTRs) and Weekly Accomplishment Reports.

---

## 2. Three Equal Long-Term Objectives

| Objective | Concrete Meaning | Architectural Consequence |
|---|---|---|
| **1. Real Personal OJT Use** | Used daily by the author and fellow interns to track real hours, breaks, daily tasks, and printable DTRs — even when their host company does **not** use OJT Flow. | Personal Mode works 100% standalone (`organization_id IS NULL`), ships first in M1–M6, and exports realistic PH OJT / CSC Form 48 DTRs. |
| **2. Flagship Portfolio Piece** | Demonstrates domain modeling rigor, database security, offline resilience, clean UI craft, and automated testing. | Immutable event-sourced attendance ledger, strict PostgreSQL RLS with negative security tests, shared pure-TS Attendance Engine, HMAC rotating QR security, and audited offline sync. |
| **3. Future Public & Multi-Org Platform** | Unrelated interns can self-register publicly; host companies can create organizations, invite interns/supervisors, display rotating QR codes, and verify hours. | Scoped multi-role identity (`organization_members`), tenant-isolated RLS, multi-placement support, consent-gated Personal-to-Org linking, and PH DPA deletion/anonymization rules built into the schema from M1. |

**Unified Architecture Mandate:** OJT Flow is **one application** with Personal Mode and Organization Mode — never two separate codebases or databases.

---

## 3. Core Product Principles & Anti-Goals

### Principles
1. **Mobile-first, desktop-ready:** Primary actions live above the fold on a 375px phone screen with 44px+ touch targets and safe-area support, expanding gracefully on desktop for DTR review and supervisor workflows.
2. **Personal-first, organization-optional:** Zero waiting on a company admin to start logging hours.
3. **Private by default:** Every profile, placement, attendance log, journal entry, and attachment is private to its owner. Sharing a company name never exposes one intern's data to another.
4. **Immutable truth & transparent auditability:** Raw `attendance_events` are never overwritten or deleted by edits; corrections append immutable `attendance_adjustments`, and supervisor actions append `supervisor_approvals`.
5. **Honest offline semantics:** Offline punches preserve `client_recorded_at`, receive a server-stamped `server_received_at` on sync, and are **never** displayed as server-verified.
6. **Configurable OJT rules:** Never hardcode 400 required hours, 8-hour days, or mandatory explicit break punches.

### Non-Goals & Anti-Goals
- **Not a payroll or employee HRIS:** No salary computation, tax withholding, 2x holiday overtime pay multipliers (OJT hours credit 1:1), or leave-credit accrual.
- **Not surveillance software:** No continuous background GPS tracking, geofence nagging, facial recognition, or keystroke/screen monitoring.
- **Not an enterprise monolith in MVP:** No billing/subscriptions, no platform-admin dashboard, no mandatory AI writing assistant, and no school-portal LMS in MVP.
- **Anti-Goal (Failure Modes):** An app that looks polished but silently miscounts overnight/break hours, drops offline punches on conflict, leaks another intern's row via ID tampering, or fails to produce a usable DTR for real OJT is considered a failure.

---

## 4. Architectural Approaches Evaluated

Before locking the blueprint, three architectural approaches were evaluated against OJT Flow's offline-first PWA, strict RLS, Supabase Free Tier, and portfolio goals:

| Approach | Summary | Pros | Cons | Decision |
|---|---|---|---|---|
| **Approach A: Shared Pure-TS Domain Engine + Direct RLS + Targeted Edge Functions** | Zero-dependency pure TypeScript domain engine (`shared/domain/`) shared by React client & Supabase Edge Functions. Standard reads/personal writes use PostgREST + strict RLS; privileged/atomic ops (QR, offline sync, approvals, linking, deletion) use Edge Functions/RPCs. | Instant offline calculations; fast Vitest unit tests; showcases real Postgres RLS *and* server authority; minimal Edge Function invocations (Free Tier safe). | Requires keeping `shared/domain/` Deno- & Vite-compatible (enforced via CI import/parity tests). | **SELECTED** |
| **Approach B: Database-First PL/pgSQL Engine** | All attendance pairing, break logic, daily caps, and forecasting live inside Postgres PL/pgSQL functions/triggers. | Single server computational layer while online. | Breaks offline-first UX (forces duplicating logic in TS anyway for offline UI); slower to unit-test and harder to maintain. | Rejected |
| **Approach C: Full Edge-Function BFF** | Disable client PostgREST; proxy every CRUD call through custom Supabase Edge Functions. | Traditional REST API boundary. | Burns Free Tier Edge Function quota & adds cold-start latency on mobile; under-utilizes Postgres RLS. | Rejected |

---

## 5. Philippine OJT Operational Context

OJT Flow is globally usable (any IANA timezone, any required hours), while deliberately solving real Philippine OJT realities out of the box:
- **Default timezone:** `Asia/Manila` (`UTC+08:00`, no DST).
- **Flexible required hours:** Supports 200h, 300h, 486h, 500h, 600h, or any custom school requirement.
- **Daily creditable hour caps:** Optional `max_creditable_minutes_per_day` (e.g., 480 min / 8h) for schools/companies that cap daily OJT credit unless overtime is explicitly enabled.
- **Lunch break reality:** Default `auto_deduct_fallback` deducts configured unpaid lunch (e.g., 60 min for shifts > 5h) if an intern only punches Time In and Time Out, while honoring explicit Break In/Out punches whenever recorded.
- **Non-app supervisor bridge:** Print-ready CSC Form 48-style DTR & Weekly Accomplishment PDFs with wet/e-signature lines in M5, plus optional revocable `/verify/:token` read-only links in M9/M10.
- **Privacy posture:** Aligned with Philippine Data Privacy Act (RA 10173) principles (data minimization, consent, exportability, erasure/anonymization), explicitly noting that technical controls support — but do not guarantee — legal compliance.

---

## 6. Blueprint Documentation Map

All blueprint documents live under `docs/blueprint/`:
- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) — Vision, objectives, principles, chosen approach
- [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) — Phased scope (MVP vs V2 vs Future) & module requirements
- [USER_ROLES_AND_PERMISSIONS.md](USER_ROLES_AND_PERMISSIONS.md) — Scoped multi-role model & permission matrix
- [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) — System topology, module layout, data flows
- [DATABASE_ERD.md](DATABASE_ERD.md) — Complete Mermaid ERD & relationship map
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) — Table-by-table specs, constraints, indexes, immutability
- [SUPABASE_SECURITY_RLS.md](SUPABASE_SECURITY_RLS.md) — RLS policies, Storage policies, CSP, threat tests
- [ATTENDANCE_ENGINE.md](ATTENDANCE_ENGINE.md) — Deterministic event state machine, math rules & test cases
- [QR_ATTENDANCE.md](QR_ATTENDANCE.md) — Anti-screenshot Rotating Kiosk QR & Edge Function validation
- [PWA_AND_OFFLINE.md](PWA_AND_OFFLINE.md) — Manifest, Workbox, Dexie outbox, sync & conflict resolution
- [UI_UX_SPECIFICATION.md](UI_UX_SPECIFICATION.md) — Design system, interaction craft, sitemap & 28 screen specs
- [REPORTING_AND_EXPORTS.md](REPORTING_AND_EXPORTS.md) — PH DTR/Accomplishment PDFs, Excel/CSV, verify links
- [TESTING_STRATEGY.md](TESTING_STRATEGY.md) — Unit, component, RLS security, offline & E2E verification
- [DEPLOYMENT_PLAN.md](DEPLOYMENT_PLAN.md) — Vercel + Supabase setup, Free Tier limits, PH DPA checklist
- [ROADMAP.md](ROADMAP.md) — Resequenced 10-milestone implementation plan & DoD
- [DECISIONS_AND_OPEN_QUESTIONS.md](DECISIONS_AND_OPEN_QUESTIONS.md) — Settled ADR log & deferred decisions
