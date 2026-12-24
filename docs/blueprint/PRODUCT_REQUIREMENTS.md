# OJT Flow — Product Requirements Specification

## 1. Release Phasing Strategy

To ensure OJT Flow is genuinely usable for real daily OJT as early as possible without overengineering the first release, scope is split into four explicit tiers:

| Phase | Milestones | Purpose | Target Audience |
|---|---|---|---|
| **Tier 1: Personal-First MVP** | M1 – M6 | Complete daily-driver OJT app usable offline with accurate hours, journaling, and printable DTR exports. | Author + fellow interns (Personal Mode) |
| **Tier 2: Organization & Verification Layer (V2)** | M7 – M8 | Multi-tenant company workspaces, rotating anti-screenshot QR attendance, supervisor assignments, approvals & correction workflows. | Host companies, supervisors & assigned interns |
| **Tier 3: Insights, Non-App Verification & Public Launch** | M9 – M10 | Advanced completion forecasting, revocable `/verify/:token` links, opt-in Web Push, account deletion/anonymization, full security hardening & public beta. | General public interns & portfolio reviewers |
| **Tier 4: Explicitly Deferred (Post-V1)** | Future | School Adviser portal, optional AI journal polishing (strictly user-notes-only), optional disclosed geolocation check, organization subscription billing, platform admin ops console. | Future scale |

---

## 2. Feature Matrix by Release Tier

| Module | Tier 1: Personal MVP (M1–M6) | Tier 2: Org Mode (M7–M8) | Tier 3: Polish & Public (M9–M10) | Tier 4: Future |
|---|---|---|---|---|
| **A. Auth & Onboarding** | Email/Password + email verification + password reset; optional Google OAuth; profile & Personal OJT placement setup (multi-placement ready). | Org creation wizard; copyable single-use `/invite/:token` links (optional email hint); Personal-to-Org placement linking. | Account deletion (export-first + PII anonymization); Leave Organization flow; optional auto-emailed invites; Privacy/Terms consent capture. | SSO / SAML for enterprises. |
| **B. Main Dashboard** | Above-the-fold live Shift Card (Time In / Break / Time Out), live timer, offline/sync pill, today's timeline, rendered/remaining hours, %, attendance days, weekly stats, basic ETA. | Org mode badge, pending vs. approved hours split, supervisor status banner. | Holiday-aware what-if completion estimator, streak & punctuality insights. | Cross-placement executive widgets. |
| **C. Attendance Engine** | Manual Time In/Out, Break In/Out, multi-session, overnight anchor, `auto_deduct_fallback` / `explicit_only` / `fixed_always` breaks, grace period, opt-in OT, daily hour cap, Personal audited self-adjustments. | Formal Correction Requests routed to assigned supervisor; Org schedule defaults. | Bulk anomaly inspector & attendance audit export. | Optional disclosed geolocation proof. |
| **D. QR Attendance** | Schema tables prepared in M1; UI hidden until user joins an Org placement. | Rotating Kiosk QR (30–60s HMAC) + Shift-Window fallback; smart single-QR action inference + 1-tap confirmation; server replay & rate-limit protection. | Kiosk display themes & multi-location QR labels. | Offline signed cryptographic hardware badges. |
| **E. Supervisor Verification** | Personal records labeled `self_logged` (counts toward personal progress). | Supervisor Dashboard, assigned intern roster, daily/weekly approve/flag, correction review, verification comments, append-only approval log. | Batch weekly approval & summary digest notifications. | Multi-tier approval chains. |
| **F. Attendance Calendar** | Monthly & weekly views, status badges, click-to-open Tamper-Evident Audit Timeline Drawer, personal/PH holiday markers. | Org holidays & verified/flagged calendar indicators. | Printable calendar report PDF. | External `.ics` calendar sync. |
| **G. Accomplishment Journal** | Daily structured entry (tasks, projects, skills, tech, problems, solutions, reflections), post-Time-Out nudge, search/filter, compressed signed-URL attachments (`≤ 2 MB`, max 3), per-entry `Private` vs `Shareable` toggle (default `Private`). | Assigned supervisors view & comment on `Shareable` entries only. | Weekly accomplishment compiler & tag autocomplete insights; `Shareable` entries optionally included on `/verify/:token`. | Optional AI grammar/clarity polishing of user notes (never inventing tasks). |
| **H. Hours Tracker** | Configurable required hours, rendered vs. remaining, completion %, days, avg hrs/day, weekly/monthly breakdowns. | Strict split: Approved Hours vs. Pending Review vs. Flagged/Rejected vs. Pre-Org Self-Logged. | Scenario simulator ("+Saturday shifts" ETA). | Multi-term university transcript rollup. |
| **I. Reports & DTR** | Print-ready PH OJT / CSC Form 48-style DTR PDF, Standard DTR PDF, Weekly Accomplishment PDF (`jsPDF` + `jspdf-autotable`), `exceljs` `.xlsx`, UTF-8 CSV, template customization, non-official disclaimer. | Supervisor verification column & org header metadata on DTRs; supervisor DTR review queue. | Revocable read-only `/verify/:token` share links for non-app supervisors/advisers. | Direct school portal API submission. |
| **J. Notifications** | In-app notification center + local client-side shift/journal reminders when active. | Supervisor pending-review alerts & correction decision notifications. | Opt-in **event-driven** Web Push (VAPID: approvals, flags, corrections, invites) for installed PWAs. | Cron-scheduled background clock-reminder pushes & email/SMS escalation alerts. |
| **K. Profile & Settings** | Profile, placements, schedules, break/cap config, timezone, light/dark theme, notification prefs, JSON/CSV data export, sign out (local data wipe). | Org memberships view, org settings (Org Admin), supervisor management. | Privacy center, self-service account deletion, leave-org workflow. | Billing & plan management. |

---

## 3. Detailed Functional Requirements by Module

### Module A — Authentication & Onboarding
- **FR-A1:** Users register with email + password (min 8 chars, zxcvbn/strength guidance) and verify their email before accessing authenticated routes; password reset uses Supabase Auth recovery tokens.
- **FR-A2:** Google OAuth is supported as an optional 1-click sign-in method creating the same `profiles` record via auth trigger.
- **FR-A3:** First-time users complete a 3-step onboarding flow (< 90 seconds): (1) Basic Profile & Timezone (`Asia/Manila` default), (2) First Personal OJT Placement (Company Name, Role/Title, Required Hours, Start Date, Expected End Date, Optional Supervisor Contact), (3) Work Schedule (Work Days, Start/End Time, Break Policy, Optional Daily Hour Cap).
- **FR-A4:** Users can create and switch between multiple `ojt_placements` (one active `is_primary` default).

### Module B — Main Dashboard
- **FR-B1:** On mobile (375×812), the **Shift Status Card** (current state, primary punch CTA, secondary break/QR CTA, live shift timer, connection/sync status badge) MUST appear completely above the fold.
- **FR-B2:** Displays today's recorded events, rendered hours today, total credited hours, pending hours (when > 0), remaining hours, completion percentage, total attendance days, estimated completion date, weekly chart (Recharts), recent accomplishments, and active reminders/anomalies.

### Module C — Attendance Management
- **FR-C1:** Supports `time_in`, `break_in`, `break_out`, and `time_out` events; multiple valid sessions in one business day are supported when the prior session is closed.
- **FR-C2:** Enforces duplicate punch cooldown (configurable default: 120 seconds for identical `event_type`), detects missing punches (e.g., open `time_in` past shift window + buffer), and flags invalid sequences without losing data.
- **FR-C3:** Raw `attendance_events` are strictly append-only. In Personal Mode, interns fix errors by appending an audited `attendance_adjustment` with a mandatory reason (`min 10 chars`). In Org Mode, interns submit a `correction_request` that generates an `attendance_adjustment` only upon supervisor approval.

### Module D — QR Code Attendance (Org Mode)
- **FR-D1:** Org Admins and assigned Supervisors can start a `rotating_kiosk` QR session (30–60s HMAC rotation) or `shift_window` session (15–30 min validity).
- **FR-D2:** Interns scan using in-app camera scanner (`BarcodeDetector` + `@zxing/browser` fallback). A single QR infers the next valid action (`time_in`, `break_in`, `break_out`, `time_out`) from the intern's active placement state and shows a 1-tap confirmation sheet before submitting.
- **FR-D3:** Server Edge Function validates HMAC signature, window expiry, active org membership, active placement, cooldown/replay uniqueness, and rate limits before writing the `attendance_event` and `qr_scan_attempts` row.
- **FR-D4:** Attempting to scan while offline displays a clear, non-destructive notice explaining that QR validation requires live server verification, with a quick button to log an offline manual punch instead (tagged `offline_manual`).

### Module E — Supervisor Verification (Org Mode)
- **FR-E1:** Supervisors see ONLY interns explicitly assigned to them via active `supervisor_assignments`.
- **FR-E2:** Supports daily or weekly review cycles (configurable per organization). Supervisors can `approve` or `flag` a day/week with mandatory comment on flag/rejection.
- **FR-E3:** Every verification action writes an append-only row to `supervisor_approvals` and `audit_logs`. Supervisors can never edit raw `attendance_events`.

### Module F — Attendance Calendar
- **FR-F1:** Monthly and weekly calendar views displaying color + icon + text-accessible indicators (never color-only) for Present, Late, Absent, Holiday, Rest Day, Incomplete, Self-Logged, Pending Review, Approved, and Flagged.
- **FR-F2:** Selecting any date opens the **Audit Timeline Drawer** with complete chronological punches, device vs. server receipt timestamps, break deductions, credited vs. excess minutes, adjustments, verification history, and a link to that day's journal entry.

### Module G — Accomplishment Journal
- **FR-G1:** One structured journal entry per `(placement_id, entry_date)` supporting tasks performed, projects handled (chips), skills learned (chips), technologies used (chips), problems encountered, solutions taken, daily reflections, and up to 3 attachments.
- **FR-G2:** Immediately after a `time_out` event, display a dismissible inline banner/sheet: *"Shift wrapped — log today's accomplishment?"* linking straight to today's editor.
- **FR-G3:** Attachments are compressed client-side (`max 1600px`, `≤ 2 MB`, WebP/JPEG/PDF allowed) and uploaded online-only to a private Supabase Storage bucket accessed via short-lived signed URLs.
- **FR-G4:** Entries default to `visibility = 'private'`. Interns in **both** Personal Mode and Org Mode may explicitly toggle individual entries to `shareable` (with confirmation) — in Personal Mode this opts the entry into `/verify/:token` links when `include_shared_journal` is enabled; in Org Mode it also unlocks read & comment access for assigned supervisors only.

### Module H — OJT Hours Tracker
- **FR-H1:** Separately displays: Required Hours, Credited Hours (`self_logged` in Personal Mode; `approved` in Org Mode, with configurable option to include `pre_org_self_logged`), Pending Review Hours, Flagged/Uncounted Hours, Remaining Hours, Completion %, Days Attended, Average Hours/Day, and Estimated Completion Date.

### Module I — Reports & DTR Generator
- **FR-I1:** Supports DTR (PH CSC Form 48-style & Standard), Weekly Attendance, Monthly Attendance, Total Hours Summary, Attendance Calendar, and Accomplishment Narrative reports.
- **FR-I2:** Exports to PDF (`jsPDF` + `jspdf-autotable`), multi-sheet styled `.xlsx` (`exceljs`), and UTF-8 BOM CSV. Every export clearly labels `self_logged` vs `approved` vs `pending` vs `offline-captured` records and prints a non-official-form disclaimer footer.
- **FR-I3 (M9/M10):** Interns can mint revocable, expiring read-only verification links (`/verify/:token`) scoped to a placement and date range (default: attendance summary only; optional toggle for already-shared journal summaries).

### Module J — Notifications
- **FR-J1:** In-app notification feed persisted in `notifications` table (unread count badge, mark read, mark all read) plus local client-side reminders for shift start, missing Time Out (e.g., 1h past scheduled end), and end-of-day journaling.
- **FR-J2 (M9):** Opt-in **event-driven** Web Push via VAPID keys stored in `push_subscriptions` (triggered on approvals, flagged days, correction decisions, and org invites — zero background cron infrastructure in V1), automatically detecting browser capability and prompting iOS users to install to Home Screen first.

### Module K — Profile & Settings
- **FR-K1:** Full CRUD for profile, placements, work schedules, holiday overrides, theme (light/dark/system), and notification preferences.
- **FR-K2:** One-click full personal data export (JSON archive + CSVs), Leave Organization flow, Account Deletion flow, and Sign Out (which clears local IndexedDB user tables and TanStack Query caches).

---

## 4. Non-Functional Requirements

| Category | Requirement |
|---|---|
| **Performance** | LCP `< 2.5s` on 4G mobile; initial JS bundle `< 220 KB` gzipped (lazy-load `jsPDF`, `exceljs`, `recharts`, and `@zxing/browser` on demand!). |
| **Offline Resilience** | Punching in/out and drafting journals must succeed in `< 150ms` offline with zero data loss across app restarts. |
| **Security** | Zero cross-tenant or cross-user read/write paths; 100% RLS coverage; strict CSP headers; zero exposed service keys. |
| **Accessibility** | WCAG 2.1 AA contrast (`≥ 4.5:1` text), full keyboard navigation, `44×44px` minimum mobile touch targets, `prefers-reduced-motion` support, semantic ARIA landmarks. |
| **Determinism** | Attendance Engine produces identical outputs on client and server for the same event/schedule inputs across all timezones and dates. |
| **Free-Tier Viability** | Designed to run comfortably on Vercel Hobby + Supabase Free Tier (`≤ 500 MB` DB, `≤ 1 GB` Storage, minimal Edge Function invocations) for personal + classmate + portfolio usage. |
