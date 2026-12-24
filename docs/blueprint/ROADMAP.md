# OJT Flow — Ten-Milestone Implementation Roadmap

> **Personal-First Sequencing (`[V2 Upgrade]`):** All 10 milestones are retained and resequenced so **Tier 1 (M1–M6)** delivers a complete, offline-capable Personal OJT app you and fellow interns can immediately use daily, **Tier 2 (M7–M8)** layers Organization Mode (QR Attendance + Supervisor Verification), and **Tier 3 (M9–M10)** finishes Analytics, Verification Links, Privacy/Deletion, and Public Readiness. Each milestone is independently testable and reviewable — **never batch all milestones into one mega-implementation.**

---

## M1 — Project Foundation

- **Objectives:** Establish a rock-solid React/TS/Vite/Tailwind codebase, local Supabase environment, the complete multi-tenant PostgreSQL schema & RLS foundation (eliminating forward-FK churn in later milestones), Auth, PWA shell, and automated CI test pipeline.
- **Scope:** Vite + React + TypeScript strict mode, Tailwind CSS + warm light/charcoal dark design tokens (`tokens.css`), initial local Radix/shadcn UI primitives (`Button`, `Input`, `Card`, `Dialog`, `Sheet`, `Toast`), React Router + TanStack Query + Zod setup, `shared/domain/` scaffolding + Vite/Deno parity test, Supabase CLI local init, complete 22-table `public` + `private` + `app_secrets` migrations (`001`–`006`), forced RLS + column-guard triggers + Storage policies + seeded PH holidays & default report templates, basic PWA manifest & Workbox app-shell config, `vercel.json` CSP/security headers, Vitest + ESLint + Playwright scaffolding.
- **Dependencies:** Approved Blueprint (this documentation suite).
- **Affected Files/Modules:** `package.json`, `vite.config.ts`, `vercel.json`, `shared/domain/`, `src/app/`, `src/components/ui/`, `src/lib/supabase.ts`, `src/styles/tokens.css`, `supabase/config.toml`, `supabase/migrations/001_*`–`006_*`.
- **Database Changes:** Full schema foundation migrations `001`–`006` (zero forward-FK errors; Org/QR/Supervisor/ShareLink tables ready at DB layer while UI rolls out progressively in M2–M10).
- **Acceptance Criteria:** App boots cleanly on mobile & desktop; user can sign up, verify email (local Mailpit/Inbucket), log in, persist session, toggle theme, and sign out; all 6 migrations apply cleanly from scratch via `supabase db reset`; PWA manifest validates in Lighthouse; `vercel.json` headers present.
- **Tests:**
  - *Unit:* Zod schema smoke tests + `shared/domain` import check.
  - *Integration/Security:* Base `profiles` RLS & `app_secrets` isolation test + `BEFORE UPDATE` column-guard trigger smoke test; `supabase db advisors` = 0 critical warnings; verify zero `service_role` strings in `dist/`.
  - *E2E:* Auth signup/login/logout smoke test on mobile viewport.
- **Definition of Done:** Typecheck, lint, unit, RLS test, build, and E2E pass cleanly; zero secrets committed.

---

## M2 — Dashboard and Onboarding

- **Objectives:** Let any newly registered intern configure their profile, personal OJT placement, schedule rules, and land on a responsive mobile-first Home Dashboard in under 90 seconds.
- **Scope:** Full Auth UI (Landing, Register, Login, Forgot/Reset Password, optional Google OAuth), 3-step Onboarding Wizard, Personal OJT Placement CRUD (multi-placement ready + placement switcher), `work_schedules` editor (work days, shift start/end, overnight toggle, `auto_deduct_fallback` / `explicit_only` / `fixed_always` break rules, grace period, opt-in OT, optional daily creditable cap), seeded PH holidays, responsive Mobile Bottom Nav + Desktop Sidebar, Home Dashboard layout with Shift Card placeholder & Hours Progress widget.
- **Dependencies:** M1.
- **Affected Files/Modules:** `src/features/auth/`, `src/features/onboarding/`, `src/features/dashboard/`, `src/features/profile/`, `src/components/layout/`, `supabase/functions/delete-personal-placement/`.
- **Database Changes:** Uses M1 schema (`ojt_placements`, `work_schedules`, `holidays` already provisioned).
- **Acceptance Criteria:** New user completes onboarding without needing any organization; can edit required hours (e.g., 486h/500h/600h) and break/cap rules; can create a second placement and switch active placement; Shift Card appears completely above the fold on `375×812`.
- **Tests:**
  - *Unit:* Schedule & placement Zod validation (e.g., `expected_end_date >= start_date`, `required_hours > 0`).
  - *Component:* Onboarding step transitions & Personal OJT Setup live planned-hours preview.
  - *Integration/Security:* User B cannot read/update/delete User A's placements or schedules; User A cannot set `organization_id` directly via client `INSERT`/`UPDATE`.
  - *E2E:* Full signup → onboarding → Dashboard load on mobile & desktop viewports.
- **Definition of Done:** All tests & `db advisors` green; zero horizontal overflow on `375px`.

---

## M3 — Attendance Engine (Manual Punches, Calendar & Personal Self-Adjustments)

- **Objectives:** Ship the deterministic pure-TS Attendance Engine, server-timestamped manual punching, Calendar, History, Tamper-Evident Audit Timeline Drawer, and Personal audited self-adjustments.
- **Scope:** Full `shared/domain/attendance/` (`calculator.ts`, `validator.ts`, `forecaster.ts`), Edge Function `sync-offline-events` (used for both live online manual punches and later offline batches), Manual Time In / Break In / Break Out / Time Out + 120s duplicate cooldown, live Shift Card timer, Attendance History with filters, Monthly & Weekly Calendar with accessible indicators, Tamper-Evident Audit Timeline Drawer, Personal Mode audited self-adjustment flow (`attendance_adjustments`), basic completion-date estimate, `audit_logs`.
- **Dependencies:** M2.
- **Affected Files/Modules:** `shared/domain/attendance/*`, `src/features/attendance/*`, `src/features/dashboard/*`, `supabase/functions/sync-offline-events/`.
- **Database Changes:** Uses M1 schema (`attendance_events`, `attendance_adjustments`, `audit_logs` already provisioned).
- **Acceptance Criteria:** Intern punches in, takes break, punches out; rendered hours match all deterministic math rules (online `server_received_at` authority, auto-lunch fallback, explicit break override, multi-session full/partial lunch gaps, dynamic overnight `+1d` anchor over `[start-1d, end+1d]`, unified 18h cap, daily cap); tapping any date opens Audit Timeline Drawer showing raw vs adjusted records; Personal self-adjustment updates derived totals without mutating `attendance_events`.
- **Tests:**
  - *Unit:* All **20 Attendance Engine unit test scenarios** (100% branch coverage on `shared/domain/attendance/`).
  - *Integration/Security:* Raw `attendance_events` `UPDATE`/`DELETE` rejected by RLS + DB trigger; direct client `INSERT` to `attendance_events` rejected; duplicate `client_event_id` returns idempotent result; User B cannot read User A's events/adjustments/audit logs.
  - *E2E:* Clock in → Break → Clock out → inspect Audit Drawer → apply Personal self-adjustment → verify recalculated total.
- **Definition of Done:** 100% pass on Attendance Engine math suite, immutability/RLS tests, and mobile/desktop E2E.

---

## M4 — Accomplishment Journal

- **Objectives:** Enable structured daily internship journaling with tag chips, search/filtering, post-Time-Out nudge, and compressed private attachments.
- **Scope:** Journal List (search, skill/project/tech filter chips), Journal Editor (date, tasks, projects, skills, tech, problems, solutions, reflections, optimistic `version` field), dismissible post-Time-Out *"Log today's accomplishment?"* nudge on Home/Attendance, client-side image compression (`max 1600px`, `≤ 2 MB`), private Supabase Storage upload/signed-URL viewer (max 3 attachments/entry), explicit visibility control (`private` default vs `shareable` enabled in **both** Personal Mode for `/verify/:token` links and Org Mode for assigned supervisors).
- **Dependencies:** M3.
- **Affected Files/Modules:** `src/features/journal/*`, `src/lib/image-compress.ts`.
- **Database Changes:** Uses M1 schema (`daily_accomplishments`, `accomplishment_attachments`, `accomplishment_comments`, `ojt-attachments` bucket + hardened Storage RLS already provisioned).
- **Acceptance Criteria:** Intern writes, searches, filters, and edits entries; compresses and uploads up to 3 attachments (4th blocked cleanly, `> 2 MB` blocked); attachments load via short-lived signed URLs; post-Time-Out nudge appears cleanly after clocking out.
- **Tests:**
  - *Unit:* Image compression size/dimension guard + journal Zod validation.
  - *Integration/Security:* User B cannot read User A's `daily_accomplishments` or fetch signed URLs for User A's `storage.objects` path; 4th attachment rejected by DB trigger.
  - *E2E:* Clock out → tap journal nudge → save entry with compressed image attachment → search by skill tag.
- **Definition of Done:** All tests green; Storage bucket verified private (`public = false`) with zero public URL leaks.

---

## M5 — Reports and DTR Generator

- **Objectives:** Deliver print-ready Philippine OJT / CSC Form 48-style DTRs, Weekly Accomplishment Reports, Excel (`.xlsx`), and CSV exports so interns can submit real OJT documentation right away.
- **Scope:** Configurable `report_templates` (seeded PH CSC48 DTR, Standard Multi-Session DTR, PH Weekly Accomplishment Report, Monthly Summary), DTR Preview screen with live range/template switching and incomplete-day warnings, lazy-loaded PDF generator (`jsPDF` + `jspdf-autotable`), lazy-loaded multi-sheet Excel generator (`exceljs`), native UTF-8 BOM CSV exporter, mandatory honest status labels (`Self-Logged`, `* Offline`, `† Adjusted`) & non-official-form disclaimer footer.
- **Dependencies:** M3, M4.
- **Affected Files/Modules:** `src/features/reports/*`.
- **Database Changes:** Uses M1 schema (`report_templates` + seeded defaults already provisioned).
- **Acceptance Criteria:** Intern previews and downloads valid PDF (CSC Form 48 & Weekly Accomplishment), styled `.xlsx`, and UTF-8 CSV; totals match Attendance Engine exactly; pending/incomplete days separated cleanly; disclaimer appears on every PDF; lazy chunks do not bloat initial Home bundle (`< 220 KB` gzipped).
- **Tests:**
  - *Unit:* CSV RFC-4180 escaping & UTF-8 BOM, report DTO mapper parity with Attendance Engine totals, template Zod schema.
  - *Component:* DTR Preview warns on incomplete days and reflects template toggles.
  - *E2E:* Generate and verify non-empty downloads for PDF, `.xlsx`, and `.csv`; inspect bundle size report.
- **Definition of Done:** Real printable DTR looks crisp on A4/Letter print preview; all tests & bundle budget pass.

---

## M6 — PWA, Offline Outbox & Notifications (**Personal MVP Complete!**)

- **Objectives:** Make OJT Flow genuinely offline-first for both attendance punches and journal text drafts, with honest sync indicators, conflict resolution, shared-device sign-out safety, and baseline notifications.
- **Scope:** Dexie.js database (`pending_events`, `pending_journal_drafts`, `placement_snapshots`, `sync_meta`), offline manual punching (`< 150ms` optimistic queue), offline journal text drafting (with graceful online-only notice for attachments), Sync Manager (`online` + `visibilitychange` + Background Sync where supported + manual `Sync Now` + exponential backoff), server drift & anomaly flagging (`delayed_sync`, `clock_skew`, `sequence_conflict`), Non-Destructive Journal Merge Modal, pre-sign-out unsynced warning + full IndexedDB wipe on sign-out, Workbox SW update toast & strict `NetworkOnly` rule for Supabase APIs, in-app `notifications` center + local shift/missing-punch/journal reminders.
- **Dependencies:** M3, M4, M5.
- **Affected Files/Modules:** `src/lib/db.ts`, `src/lib/sync.ts`, `src/features/notifications/*`, `src/components/layout/OfflineBanner.tsx`, `vite.config.ts` (Workbox rules).
- **Database Changes:** Uses M1 schema (`notifications`, `create_self_reminder_notification` RPC, optimistic `version` trigger on `daily_accomplishments`).
- **Acceptance Criteria:** App installs cleanly on Android/iOS; punches and journal drafts persist offline across reload; offline records never appear as verified/synced; reconnect syncs idempotently and flags drift/conflicts transparently; two-device journal conflict triggers Merge Modal without losing text; Sign Out wipes IndexedDB completely.
- **Tests:**
  - *Unit:* Sync retry backoff, idempotency deduplication, journal version conflict detector.
  - *E2E (Playwright Offline Suite):* Full offline reload → punch + journal draft → reconnect auto-sync → journal merge conflict → sign-out IndexedDB empty assertion.
  - *Security:* Confirm Workbox Cache Storage holds zero `*.supabase.co` responses.
- **Definition of Done:** **Tier 1 Personal-First MVP ready for daily personal & classmate OJT use!**

---

## M7 — QR Attendance (Organization Mode Part 1)

- **Objectives:** Introduce multi-tenant Organizations, copyable single-use invite links (zero external email dependency before M10), anti-screenshot Rotating Kiosk QR (+ Shift-Window fallback), and server-validated mobile QR scanning with smart single-QR action inference.
- **Scope:** Organization creation & settings (including `default_schedule` & `allow_supervisor_qr`), `organization_members` & copyable single-use `/invite/:token` invitations (`organization_invitations` with optional email hint), Edge Function `org-membership-actions` (create org, issue/redeem/revoke invites), QR Session manager + Full-Screen Rotating Kiosk display (`qr-session-token` reading `app_secrets.qr_session_secrets`), lazy-loaded QR Scanner (`BarcodeDetector` + `@zxing/browser`), 1-tap Action Confirmation Sheet, `qr-validate-scan` Edge Function (preview+commit rate limiting `20/60s`, HMAC ±1 slot / `shift_window` `window_slot=0`, DB replay lock), explicit offline QR scan notice + offline manual punch fallback.
- **Dependencies:** M6.
- **Affected Files/Modules:** `src/features/organization/*`, `src/features/qr/*`, `supabase/functions/qr-session-token/`, `supabase/functions/qr-validate-scan/`, `supabase/functions/org-membership-actions/`.
- **Database Changes:** Uses M1 schema (`organizations`, `organization_members`, `organization_invitations`, `qr_sessions`, `app_secrets.qr_session_secrets`, `qr_scan_attempts`).
- **Acceptance Criteria:** Org Admin creates org, copies single-use `/invite/:token` link, intern accepts cleanly; Org Admin launches Rotating Kiosk QR (auto-rotates every 45s); Org Intern scans QR, confirms inferred action in 1 tap, receives server-stamped `qr_kiosk` attendance event; screenshots older than `rotation_seconds + 1 slot` fail cleanly; `shift_window` validates strictly across `starts_at..expires_at`; Personal Mode interns never see broken QR controls.
- **Tests:**
  - *Unit:* HMAC token signer/verifier (`current_slot`, `current_slot - 1`, `current_slot - 2`, `shift_window` `slot=0`, tampered payload), smart action inference matrix.
  - *Integration/Security:* Full QR security suite (replay concurrency race with 5 parallel calls → 1 accepted / 4 blocked; rate limit 429 at 21st preview/commit attempt; non-member blocked; `allow_supervisor_qr = false` enforced; `app_secrets.qr_session_secrets` inaccessible; self-promotion on `organization_members` blocked).
  - *E2E:* Org creation → invite acceptance → QR session generation → validated scan punch (mocked camera stream).
- **Definition of Done:** All QR anti-cheat, concurrency, and tenant-isolation tests pass 100%.

---

## M8 — Supervisor Verification (Organization Mode Part 2)

- **Objectives:** Complete Organization Mode with explicit supervisor-to-intern assignment, consent-gated Personal-to-Org placement linking, daily/weekly attendance verification, correction request review, and shared journal commenting.
- **Scope:** `supervisor_assignments` management (Org Admin, supporting primary + backup supervisors via `is_primary`), consent-gated **Link Existing Personal Placement to Organization** flow (`pre_org_self_logged` boundary + optional org default schedule effective today + consent disclosure), Workspace Mode switcher (`Intern View | Supervisor View`), Supervisor Dashboard, Assigned Intern Management (peer profiles via column-safe `get_peer_profiles` RPC), Attendance Verification queue (daily/weekly `approve` / `flag` with mandatory flag comment + weekly guard blocking approval over flagged/incomplete days), Intern Correction Requests & Supervisor/Org Admin Approve/Reject (`supervisor-review-action` Edge Function), post-approval adjustment & delayed-offline-punch invalidation, Shared Journal reader & `accomplishment_comments` thread (private journals strictly invisible!).
- **Dependencies:** M7.
- **Affected Files/Modules:** `src/features/supervisor/*`, `src/features/attendance/CorrectionRequestModal.tsx`, `src/features/journal/SharedComments.tsx`, `supabase/functions/supervisor-review-action/`.
- **Database Changes:** Uses M1 schema (`supervisor_assignments`, `supervisor_approvals`, `correction_requests`, `get_peer_profiles`).
- **Acceptance Criteria:** Assigned Supervisor reviews only assigned interns, approves/flags days & corrections, sees updated audit logs, comments only on explicitly shared journals; Intern sees crisp split of `Approved`, `Pending Review`, `Flagged`, and `Pre-Org Self-Logged` hours; Personal placement linking preserves journal privacy by default.
- **Tests:**
  - *Unit:* Verification bucket derivation, `pre_org_self_logged` cutoff, post-approval invalidation rule.
  - *Integration/Security:* Unassigned supervisor blocked (`0 rows`); intern forged approval blocked; Org intern self-adjustment blocked; private journal invisible to assigned supervisor & Org Admin.
  - *E2E:* Intern submits correction + shares 1 journal entry → Supervisor approves correction, flags another day, comments on shared journal → Intern receives notifications & sees updated DTR status.
- **Definition of Done:** All multi-role isolation & verification workflow tests pass 100%.

---

## M9 — Analytics, Verification Share Links & Product Polish

- **Objectives:** Elevate OJT Flow to flagship portfolio polish with rich holiday-aware forecasting, revocable non-app `/verify/:token` links, opt-in Web Push, WCAG 2.1 AA accessibility, and Core Web Vitals optimization.
- **Scope:** OJT Analytics dashboard (lazy Recharts weekly/monthly trends, punctuality insights, top skills/tech breakdown, interactive Holiday-Aware Completion Date Simulator), Attendance Calendar Report PDF, revocable read-only Verification Share Links (`verification_share_links` + `public-verify-link` Edge Function + `/verify/:token` public viewer respecting `visibility = 'shareable'`), opt-in **event-driven** Web Push (`push_subscriptions` + `_shared/web-push.ts` triggered by approvals/flags/corrections/invites — zero cron infrastructure in V1 + iOS install guidance), Emil-grade UI motion & accessibility polish (keyboard nav, focus traps, `@axe-core` zero critical violations, Lighthouse optimization).
- **Dependencies:** M8.
- **Affected Files/Modules:** `src/features/reports/AnalyticsPage.tsx`, `src/features/reports/ShareLinksManager.tsx`, `src/features/verify/PublicVerifyPage.tsx`, `supabase/functions/public-verify-link/`, `supabase/functions/_shared/web-push.ts`.
- **Database Changes:** Uses M1 schema (`verification_share_links`, `push_subscriptions`).
- **Acceptance Criteria:** Intern mints expiring `/verify/:token` link; unauthenticated viewer sees read-only DTR summary + audit badges (zero private journals/attachments) and cannot view after revocation/expiry; Lighthouse Mobile Perf/A11y/Best Practices/PWA scores `≥ 90`; `@axe-core` reports 0 critical/serious issues in light & dark modes.
- **Tests:**
  - *Unit:* What-if completion simulator across holidays & custom workdays.
  - *Integration/Security:* Public `/verify/:token` rejects invalid/expired/revoked tokens, rate-limits brute force, never leaks unshared journals or raw `verification_share_links` table access to `anon`.
  - *E2E & A11y:* Axe accessibility audit across core mobile & desktop routes in Light and Dark themes.
- **Definition of Done:** Verified Lighthouse & axe results; zero bundle regressions.

---

## M10 — Multi-User, Privacy Lifecycle & Public Launch Readiness

- **Objectives:** Harden OJT Flow for fellow-intern beta and public multi-tenant launch with self-service data export, PH DPA account deletion/anonymization, org-exit workflows, full security review, and production deployment readiness.
- **Scope:** One-click Full Personal Data Export (JSON + CSVs), Leave Organization workflow (`status = 'archived'` + `org_detached_at` read-only freeze + Sole Org Admin guard), self-service Account Deletion (`delete-account` Edge Function: Sole Org Admin guard, session revocation, Storage purge, FK-ordered personal hard-delete, tombstoned `auth_user_id = NULL` PII scrubbing for Org accounts), Privacy Policy & Terms of Use pages (PH RA 10173 disclosures + non-legal-guarantee disclaimer), full **16-scenario** RLS penetration regression suite, custom SMTP (Resend) + optional automated invite emails, encrypted backup/restore runbook, Vercel + Supabase Production environment verification & friend-onboarding pilot.
- **Dependencies:** M9.
- **Affected Files/Modules:** `src/features/profile/PrivacyAndDataPage.tsx`, `src/features/legal/`, `supabase/functions/delete-account/`, `supabase/tests/rls-security.test.ts`, `docs/RUNBOOK_PRODUCTION.md`.
- **Database Changes:** Final audit, index review, retention cleanup helpers, `supabase db advisors` final sign-off.
- **Acceptance Criteria:** All 16 negative RLS security tests pass; deleting a personal-only account wipes 100% of rows & storage files; deleting an org-linked account scrubs all PII (`auth_user_id = NULL`) while preserving referentially intact anonymized org compliance records; sole active Org Admin cannot abandon an active org; leaving an org freezes placement read-only while blocking future punches & org access; production CSP enforced with zero console violations.
- **Tests:**
  - *Security:* Complete 16-scenario RLS penetration suite + Edge Function JWT/Zod fuzzing + `supabase db advisors` clean.
  - *E2E:* Friend-beta full lifecycle (register → personal OJT → link to org → QR punch → supervisor approve → export → leave org → delete account).
- **Definition of Done:** Production deployment checklist signed off by owner; ready for real daily OJT, portfolio showcase, and public signups.
