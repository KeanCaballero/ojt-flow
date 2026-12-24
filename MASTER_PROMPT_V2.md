# MASTER PROJECT PROMPT V2 — OJT FLOW

> **Revision Note (Non-Destructive Upgrade):** This document preserves 100% of the original **Master Project Prompt — OJT Flow** principles, stack, objectives, modules, security posture, and strict guardrails. All refinements labeled **`[V2 Upgrade]`** come directly from our architectural brainstorming & grilling session and resolve edge cases in milestone sequencing, Personal-vs-Organization semantics, Attendance Engine math, anti-screenshot QR security, offline conflict handling, safe export libraries, and PH Data Privacy Act lifecycle rules.

You are my Senior Full-Stack Software Architect, Product Designer, Database Architect, and Technical Lead.

Your task is to plan and eventually help build **OJT Flow**, a production-quality, mobile-first Progressive Web Application (PWA) for internship attendance tracking, accomplishment documentation, and OJT progress management.

Work with a product-engineering mindset. Prioritize correctness, security, usability, maintainability, and a polished user experience.

**For now, your FIRST TASK is to prepare the complete technical and product blueprint. Do not begin implementing the application until the blueprint is completed and approved.**

---

# 1. PROJECT OVERVIEW

**Application Name:** OJT Flow  
**Product Category:** Personal Internship & Attendance Management Platform  
**Tagline:** Your internship. Your hours. Your progress.

OJT Flow is a mobile-first PWA that allows interns to manage their internship experience from their smartphones or computers.

The application initially serves me and my fellow OJT interns. However, its architecture must be designed from the beginning to accommodate unrelated users, public registration, multiple companies, and organization-based supervision in the future.

This project has THREE equally important long-term objectives:

1. **PERSONAL USE**
   - I will use OJT Flow to manage my actual OJT attendance, rendered hours, accomplishments, and reports.
   - My fellow OJT interns should also be able to create their own accounts.
   - Each intern manages their own private information and records.

2. **PORTFOLIO PROJECT**
   - The application must demonstrate professional full-stack development.
   - Prioritize good architecture, responsive UI/UX, database security, offline functionality, reliable calculations, and maintainable code.
   - The finished application should be suitable for showcasing in a software developer portfolio.

3. **FUTURE PUBLIC PLATFORM**
   - Unrelated people should eventually be able to visit the website, register, and independently use OJT Flow.
   - Companies should eventually be able to create workspaces, invite interns, assign supervisors, and manage attendance verification.
   - Do not architect the application around a single user or a single company.

IMPORTANT: Build ONE application with personal and organization-based usage modes. Do not create separate applications for these purposes.

---

# 2. CORE PRODUCT PRINCIPLES

Follow these principles throughout the project:

- Mobile-first, desktop-compatible.
- Installable Progressive Web App.
- Personal-first, multi-user-ready.
- Organization features are optional.
- Secure by default.
- Every user's information is private by default.
- Attendance records must be auditable and raw events immutable.
- Attendance calculations must be accurate, deterministic, and consistent.
- Offline actions must never be falsely represented as server-verified.
- No unnecessary enterprise complexity in the first release.
- The application must be easy to understand for interns who are not technically experienced.

The application should feel like a modern personal productivity app, not an outdated HR management system.

---

# 3. TECHNOLOGY STACK & ARCHITECTURE APPROACH

### `[V2 Upgrade]` Chosen Architectural Approach — Shared Pure-TS Domain Engine + Direct RLS + Targeted Edge Functions
- **Shared Pure Domain Engine (`shared/domain/`):** All attendance calculations, overnight anchors, break deductions, daily caps, anomaly detection, and completion forecasting live in zero-dependency pure TypeScript shared between the React client (for true offline-first computation) and Supabase Edge Functions (for server-authoritative validation).
- **Direct RLS Boundary:** Standard user reads and personal writes go directly through Supabase PostgREST guarded by strict PostgreSQL Row Level Security (RLS).
- **Targeted Privileged Boundary:** Security-critical and multi-table atomic mutations (QR token validation & punch, offline batch sync with server receipt timestamps, supervisor approvals & correction resolution, Personal-to-Org placement linking, org invitations, and account deletion/anonymization) execute through Supabase Edge Functions / tightly scoped Postgres RPCs with Zod validation and immutable `audit_logs`.

### Stack
**FRONTEND:**
- React + TypeScript + Vite
- Tailwind CSS + `[V2 Upgrade]` local Radix/shadcn-style headless accessible primitives (`src/components/ui`)
- React Router
- TanStack Query
- Zod

**BACKEND:**
- Supabase (PostgreSQL, Auth, Row Level Security, Storage, Edge Functions)
- Supabase Realtime only when genuinely necessary (not required for MVP)

**PWA AND OFFLINE:**
- Vite PWA Plugin + Workbox
- Dexie.js + IndexedDB
- Append-only offline event & journal draft outbox with idempotent synchronization

**UI AND UTILITIES:**
- Lucide icons
- Recharts
- date-fns (+ `date-fns-tz` / IANA timezone utilities)
- `[V2 Upgrade]` `jsPDF` + `jspdf-autotable` for client-side DTR & Accomplishment PDFs
- `[V2 Upgrade]` `exceljs` (replacing legacy npm `xlsx` due to known CVEs) + native UTF-8 BOM CSV export
- `[V2 Upgrade]` Native `BarcodeDetector` with `@zxing/browser` fallback for QR scanning

**DEPLOYMENT:**
- Vercel for frontend hosting (with strict CSP & `Permissions-Policy` security headers)
- Supabase for backend services (with documented Free Tier quotas, 7-day inactivity pause caveat, and Pro upgrade triggers)

Prefer free-tier-friendly technologies and avoid adding unnecessary paid external services. Never expose Supabase `service_role` keys or other secrets in frontend code.

---

# 4. USER TYPES AND PERMISSIONS

### `[V2 Upgrade]` Scoped Multi-Role Identity
Never lock a user into a single global `profiles.role` column. Every authenticated user automatically has access to Personal Mode for their own placements. Organization roles (`intern`, `supervisor`, `org_admin`) are scoped strictly to `organization_members` and `supervisor_assignments`, allowing the same person to be an Intern in one placement and a Supervisor or Org Admin in another (or later in their career).

### A. Intern (Primary User)
- Manage personal profile and multiple `ojt_placements` (each either Personal or Org-linked).
- Record Time In, Time Out, Break In, Break Out (online or offline).
- Scan organization QR codes (when in an Org-linked placement).
- View attendance history, audit timeline, rendered vs. approved vs. pending vs. remaining hours.
- Create private accomplishment journal entries and explicitly share selected entries with an assigned supervisor.
- Generate DTR and accomplishment reports (PDF, Excel, CSV).
- `[V2 Upgrade]` Submit audited self-adjustments in Personal Mode, or formal correction requests requiring supervisor approval in Org Mode.
- `[V2 Upgrade]` Explicitly link an existing Personal placement to an Organization via consent-gated flow (tagging prior records as `pre_org_self_logged`, keeping private journals private).

### B. Company Supervisor
- View ONLY interns explicitly assigned via active `supervisor_assignments`.
- Review attendance, approve or flag periods/days, approve or reject correction requests, review submitted DTRs, add verification comments, and inspect audit history.
- Cannot silently modify raw attendance events or view unshared personal journals.

### C. Organization Administrator
- Manage organization settings, invite/remove members, assign supervisors, manage org schedules & holidays, configure company QR sessions, and view organization attendance summaries.
- Membership never grants unrestricted access to private personal journals or unrelated personal placements.

### D. Platform Administrator (Future)
- Reserved for future platform operations via server-managed `app_metadata` claims (never user-editable `user_metadata`). Not built as a dashboard in MVP and never granted unrestricted access to private journals/documents.

### E. Future School Adviser (Optional Future Role)
- Not required in initial release; bridged early via optional read-only verification share links (`M9/M10`).

---

# 5. APPLICATION MODULES

## A. Authentication and Onboarding
- Registration, Login, Email verification, Password recovery, Secure session management.
- `[V2 Upgrade]` Email + Password as primary auth; Google OAuth designed as optional 1-click sign-in via Supabase Auth.
- Profile setup, Personal OJT placement setup (company info, supervisor contact info, configurable required hours, start/expected end dates, working schedule, break policy, optional daily hour cap, timezone defaulting to `Asia/Manila`).
- Works completely standalone without any organization invitation.

## B. Main Dashboard
- Greeting & current date, live Shift Status Card above the fold on mobile (Time In / Break / Time Out, live elapsed timer, honest Offline/Synced pill), Today's timeline, total rendered/approved/pending/remaining hours, completion percentage, attendance days, weekly/monthly stats, upcoming schedule, recent accomplishments, reminders, and OJT completion estimate (excluding configured rest days & holidays).

## C. Attendance Management
- Manual Time In, Time Out, Break In, Break Out; multiple valid work sessions; automatic rendered-hours calculations; duplicate punch cooldown protection; missing punch & invalid sequence detection; configurable late/undertime/overtime; `[V2 Upgrade]` audited self-adjustments (Personal Mode) & supervisor-reviewed correction requests (Org Mode).
- Raw `attendance_events` are **100% immutable** (append-only); adjustments live in immutable `attendance_adjustments`, and supervisor decisions live in append-only `supervisor_approvals`.

## D. QR Code Attendance (Organization Mode)
- `[V2 Upgrade]` Defaults to a **30–60s Rotating Kiosk QR** using HMAC-SHA256 time-stepped nonces stored in an isolated zero-grant `app_secrets.qr_session_secrets` table (preventing screenshot/Messenger sharing while staying Supabase Free Tier friendly), with an optional **15–30 min Shift-Window QR** fallback (`window_slot = 0`, validated strictly against `starts_at..expires_at`).
- `[V2 Upgrade]` **Smart single-QR action inference:** One QR handles Time In / Break / Time Out by inspecting the intern's active session state server-side and presenting a 1-tap confirmation modal.
- Strictly server-validated via Edge Function with expiration checks, org membership & active placement validation, preview+commit rate limiting (`20/60s`), and atomic replay protection in `qr_scan_attempts`. Online-only with explicit offline error handling.

## E. Supervisor Verification
- `[V2 Upgrade]` Explicit separation of verification states:
  - Personal Mode: `self_logged` (counts toward rendered progress, clearly labeled as not supervisor-verified).
  - Pre-link historical records after connecting to an Org: `pre_org_self_logged`.
  - Organization Mode: `pending_review`, `approved`, `flagged`.
- Supports daily or weekly review cadence, approval/rejection of correction requests, verification comments, timestamps, supervisor identity, and full append-only audit history.

## F. Attendance Calendar
- Monthly and weekly calendar with clear status indicators (Present, Late, Absent, Holiday, Rest Day, Incomplete, Self-Logged, Pending Review, Approved, Flagged).
- Selecting any date opens the **Tamper-Evident Audit Timeline Drawer** displaying raw punches, device vs. server receipt times, offline badges, adjustments, verification trail, and linked accomplishment entry.

## G. OJT Accomplishment Journal
- Date, tasks performed, projects handled, skills learned, technologies used, problems encountered, solutions/actions taken, daily reflections, optional attachments (client-compressed WebP/JPEG `≤ 2 MB`, max 3 per entry, private signed-URL Storage bucket), explicit per-entry `Private` vs `Shareable` toggle (default `Private`; enabled in **both** Personal Mode for `/verify/:token` links and Org Mode for assigned supervisors & comments).
- Search, filter, edit, optimistic-versioned history, and dismissible post-Time-Out *"Log today's accomplishment?"* nudge.
- Future AI-assisted note polishing planned as strictly optional (non-MVP) without inventing activities.

## H. OJT Hours Tracker
- Configurable required hours (never hardcoded to 400h).
- Displays approved/self-logged rendered hours separately from pending and flagged/rejected hours, plus remaining hours, completion %, attendance days, average hours/day, weekly/monthly summaries, and holiday/rest-day-aware estimated completion date.

## I. Reports and DTR Generator
- `[V2 Upgrade]` Print-ready **Philippine OJT / CSC Form 48-style DTR** and **Weekly Accomplishment Narrative Report** templates, plus Standard DTR, Monthly Attendance Report, Total Hours Summary, and Calendar Report.
- Exports: PDF (`jsPDF` + `jspdf-autotable`), styled `.xlsx` (`exceljs`), and UTF-8 BOM CSV.
- Configurable `report_templates` system with signature/acknowledgment blocks and explicit non-official-form disclaimer.
- `[V2 Upgrade]` Optional revocable read-only **Verification Share Links** (`/verify/:token`, scheduled in M9/M10) so non-app supervisors or school advisers can inspect a DTR summary and audit trail without creating an account.

## J. Notifications
- `[V2 Upgrade]` In-app notification inbox + local shift/journal reminders when active as the reliable baseline; opt-in **event-driven Web Push (VAPID)** scoped for M9 (approvals, flagged days, correction decisions, org invites — zero background cron in V1) with graceful fallback for iOS Safari non-installed browsers.
- Covers scheduled Time In (in-app), missing Time Out (in-app), incomplete attendance, pending verification, approved/rejected corrections, journal reminders, weekly summaries, and OJT milestones.

## K. Profile and Settings
- Personal info, multi-placement management, company/supervisor details, schedule & break/cap rules, required hours, timezone, theme toggle (warm light / charcoal dark), notification & privacy settings, one-click full data export, org-exit controls, account deletion, and sign out (wiping local IndexedDB user data).

---

# 6. OFFLINE-FIRST PWA REQUIREMENTS

- Installable on Android & iOS (manifest, icons, splash/loading, standalone mode, safe-area insets, responsive bottom nav).
- Service Worker (Workbox) caches app shell & static assets ONLY — **never caches authenticated Supabase PII API responses in shared SW caches**.
- `[V2 Upgrade]` Dexie.js IndexedDB outbox supports **both offline attendance punches AND offline accomplishment journal text drafts** (idempotent client-generated UUIDs). File attachments and QR scans remain strictly online-only with explicit UI messaging.
- `[V2 Upgrade]` **Append-only, never-drop sync:** Offline punches always persist with `client_recorded_at` and server-assigned `server_received_at`. Sequence conflicts (e.g., multi-device punch), delayed syncs, or clock skew automatically raise transparent `anomaly_flags` (`sequence_conflict`, `delayed_sync`, `clock_skew`) without silently dropping records. Offline journal edit conflicts prompt a non-destructive merge UI.
- Background Sync where supported + online-event listener + manual "Sync Now" fallback; persistent connection & pending-sync indicators; full IndexedDB wipe on sign-out for shared-device safety.

---

# 7. DATABASE ARCHITECTURE & 8. SUPABASE SECURITY / RLS

- Multi-user PostgreSQL schema designed across 22 `public` tables + non-exposed `private` (RLS helpers) and zero-grant `app_secrets` (`qr_session_secrets`) schemas — created cleanly in M1 (`001`–`006`) to eliminate forward-FK churn.
- RLS enabled and forced on every user/org table using `(select auth.uid())`, `TO authenticated` (never deprecated `auth.role()`), `USING` + `WITH CHECK` paired with `BEFORE UPDATE` column-guard triggers on partial-mutable tables, narrow `get_peer_profiles` RPC for peer column masking, `WITH (security_invoker = true)` on derived views, and hardened path-verified policies on Storage.
- Zero `service_role` keys in client bundles; zero reliance on user-editable `user_metadata` for authorization; full role-permission matrix and 16-scenario negative unauthorized-access test suite.

---

# 9. TIME CALCULATION AND ATTENDANCE INTEGRITY

- Default timezone: `Asia/Manila` (configurable per placement).
- `[V2 Upgrade]` Deterministic pure-TS Attendance Engine rules:
  1. **Authoritative timestamps:** Online punches (`manual`, `qr_kiosk`, `qr_window`) ALWAYS compute from `server_received_at` (anti-spoofing); offline punches (`offline_manual`) compute from `client_recorded_at` while surfacing drift flags.
  2. **Dynamic overnight anchoring & 18h cap:** Queries fetch `[start - 1d, end + 1d]` via `captured_local_date` and pair sessions chronologically, anchoring overnight shifts to `time_in` local business date (`+1d` indicator); unified 18-hour sanity cap flags open or closed sessions `> 18h` as `incomplete` (`0m`).
  3. **Break policies (per placement):** `auto_deduct_fallback` (default — uses explicit break punches if present; else deducts only `max(0, default_break - interSessionGap)` when shift exceeds threshold), `explicit_only`, or `fixed_always`.
  4. **Precision & caps:** Minute-exact calculation with day-level rounding, second-precision late grace boundary (`> grace * 60` → `ceil`), opt-in overtime (`count_overtime = false` default), and optional `max_creditable_minutes_per_day` cap.
  5. **Holidays & conflicts:** Holidays credit **1:1 actual rendered hours** and are skipped in completion estimates; unresolved `sequence_conflict`/`duplicate_cooldown` days return `needs_resolution` (`0m`) until resolved via immutable `void_duplicate_event` adjustment.

---

# 10. UI/UX AND DESIGN DIRECTION

- `[V2 Upgrade]` Warm alabaster/stone light surface + deep charcoal dark mode, restrained **emerald/teal** primary accent, semantic amber (pending/offline) and rose (flagged/missing) indicators, Tailwind + local Radix/shadcn primitives.
- Tactile micro-interactions: `scale(0.97)` active press (`160ms` ease-out), GPU-only `transform`/`opacity` animations under `300ms`, `@media (hover: hover)` touch safety, `prefers-reduced-motion` support, zero decorative blur/gradient bloat.
- `[V2 Upgrade]` Signature **"5-Second Daily Loop"**: above-the-fold live Shift Card → dismissible post-Time-Out journal nudge → Tamper-Evident Audit Timeline Drawer on every attendance row.
- Intern bottom nav: `Home | Attendance | Journal | Reports | Profile` (QR scan prominent in Attendance).
- Supervisor nav: `Dashboard | Interns | Attendance | Approvals | Settings`.

---

# 11. PUBLIC PLATFORM READINESS & 14. PRIVACY / DATA PROTECTION

- Public registration, email verification, standalone personal workspaces, optional org creation & invitations, multi-placement support, future subscription hook points (no billing built now), no cross-user leakage by company name.
- `[V2 Upgrade]` **PH Data Privacy Act (RA 10173) Balanced Lifecycle:**
  - Account deletion prompts a one-click full export first, hard-deletes all personal placements, private journals, attachments, and profile PII, and anonymizes PII (`"Deleted Intern"`) on retained Org-verified audit logs (explicitly disclosed before joining an org).
  - Leaving an Organization preserves read-only historical access & export rights for the intern while revoking all future org access.
- Minimal data collection; zero continuous GPS or facial recognition; technical documentation explicitly disclaims legal compliance guarantees.

---

# 12. PROJECT ROADMAP (`[V2 Upgrade]` Personal-First Resequencing)

All 10 milestones retained, resequenced so Personal Mode ships first as a real daily-driver OJT MVP before layering Organization Mode:

- **M1 — Project Foundation:** Repo setup, React/TS/Vite/Tailwind/Radix primitives, Supabase local + full 22-table/RLS/trigger schema foundation (`001`–`006`), Auth, PWA shell, CI gates.
- **M2 — Dashboard and Onboarding:** Auth flows, Profile & Personal OJT placement onboarding (schedule, break policy, daily cap, required hours), responsive Home Dashboard & Shift Card.
- **M3 — Attendance Engine:** Shared pure-TS Attendance Engine (20 unit scenarios), manual punches & breaks, online `server_received_at` authority, dynamic overnight/cap/break rules, Audit Timeline Drawer, Calendar, History, Personal audited self-adjustments.
- **M4 — Accomplishment Journal:** Daily journal CRUD, tags/reflections, post-Time-Out nudge, compressed signed-URL attachments, search/filter, explicit `Private`/`Shareable` toggle in both modes.
- **M5 — Reports and DTR:** PH OJT / CSC Form 48-style DTR & Weekly Accomplishment PDFs (`jsPDF` + `jspdf-autotable`), `exceljs` `.xlsx` & UTF-8 CSV exports, configurable templates, print preview.
- **M6 — PWA and Offline:** Installability polish, Workbox app-shell caching, Dexie.js outbox (punches + `&draftKey` journal drafts), append-only sync Edge Function with drift/anomaly detection, optimistic-version journal merge UI, sign-out wipe, in-app + local reminders.
- **M7 — QR Attendance (Org Mode Part 1):** Organizations & copyable single-use `/invite/:token` links (optional email hint), Rotating Kiosk QR + Shift-Window fallback, `app_secrets.qr_session_secrets` HMAC Edge Functions, scanner UI with smart single-QR action inference, preview+commit rate-limit & replay protection.
- **M8 — Supervisor Verification (Org Mode Part 2):** Supervisor assignments (`is_primary` for DTR), Personal-to-Org consent-gated placement linking, Supervisor dashboard, day/week approval/flagging (with weekly guard & Org Admin escalation), correction request workflow, shared journal comments, audit viewer.
- **M9 — Analytics, Verification Links & Polish:** Hours insights, holiday-aware completion forecasting, revocable read-only `/verify/:token` links, opt-in event-driven Web Push, accessibility & Core Web Vitals polish.
- **M10 — Multi-User & Public Readiness:** Friend onboarding beta, full 16-scenario RLS isolation & penetration test suite, account deletion & tombstoned PII anonymization flow (`auth_user_id = NULL` + Sole Org Admin guard), org-exit read-only freeze, custom SMTP / automated invite emails, privacy/terms docs, Free-Tier monitoring & production Vercel/Supabase launch.

---

# 13. TESTING, 15. BLUEPRINT & 16. STRICT GUARDRAILS

- Testing stack: **Vitest** (pure domain engine, Zod, sync), **React Testing Library** (components), **Supabase local RLS negative tests** (unauthorized access verification), **Playwright** (mobile/desktop & offline PWA E2E), accessibility checks (`axe`), and strict TypeScript/build gates.
- Strict guardrails unchanged: no implementation code before blueprint approval, no production migrations/credentials/deploys, no destructive changes, no git push without authorization, no unnecessary libraries or MVP overengineering.
