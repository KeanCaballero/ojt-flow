# OJT Flow — Testing & Quality Assurance Strategy

An internship attendance app that looks great but miscounts overnight hours, loses offline punches, or exposes another intern's data via RLS misconfiguration is **unacceptable**. No milestone is marked complete merely because `vite build` succeeds.

---

## 1. Testing Pyramid & Tooling Stack

| Layer | Tooling | Target Scope | Execution Cadence |
|---|---|---|---|
| **Static Verification** | TypeScript (`tsc --noEmit`), ESLint, Prettier, `shared/domain` Deno parity check | Type safety, unused vars, strict Zod contracts, Vite/Deno compatibility | Every commit / pre-PR |
| **Unit Tests** | **Vitest** | `shared/domain/attendance/*` (calculator, validator, forecaster), timezone helpers, Zod schemas, Dexie sync queue logic | Every save / CI |
| **Component Tests** | **Vitest + React Testing Library** | Shift Card states, Onboarding wizard, Correction/Adjustment modal, Journal Editor & Merge Conflict modal, DTR Preview controls | Every milestone / CI |
| **Database & RLS Security Tests** | **Supabase Local CLI (`supabase start`) + Vitest SQL/Client Negative Suite** + `supabase db advisors` | All 15 unauthorized-access scenarios, immutability triggers, Storage path isolation, QR replay unique index, Edge Function auth/validation | Every DB/Edge migration & CI |
| **PWA & Offline Tests** | **Playwright** (offline network emulation, IndexedDB persistence across reload) | Offline punch queuing, offline journal draft persistence, reconnect auto-sync, clock-skew/conflict flags, sign-out IndexedDB wipe | M6, M9, M10 & release |
| **End-to-End (E2E) Tests** | **Playwright** (Mobile `375×812` Pixel/iPhone + Desktop `1280×800`) | Complete Personal Mode journey, Org Mode QR + Supervisor Approval journey, PDF/CSV/XLSX generation smoke tests | M3, M5, M6, M8, M10 |
| **Accessibility & Perf** | **`@axe-core/playwright`** + Lighthouse CI (PWA, Perf, A11y, Best Practices) | WCAG 2.1 AA contrast, ARIA landmarks, keyboard nav, touch target sizing, bundle budget (`< 220 KB` initial gzipped JS) | M9 & M10 |

---

## 2. Priority Test Suites (Non-Negotiable Coverage)

### 2.1 Attendance Engine Suite (`tests/unit/attendance-engine.test.ts`)
- 100% branch coverage required on `shared/domain/attendance/`.
- Covers all **20 deterministic scenarios** in `ATTENDANCE_ENGINE.md` (auto-deduct lunch fallback, explicit breaks, multi-session full & partial lunch gaps, half-day threshold, overnight shifts across midnight/month/year boundaries and out-of-order offline sync, second-precision late grace boundary, opt-in OT, daily creditable cap, unified 18h open/closed excessive-duration handling, unresolved conflict `needs_resolution`, void/override/add adjustments, post-approval invalidation for both adjustments & delayed offline punches, online `server_received_at` anti-spoofing, holiday 1:1 crediting, completion date forecasting).

### 2.2 Supabase RLS & Authorization Negative Suite (`supabase/tests/rls-security.test.ts`)
Runs against a fresh local Supabase stack using distinct authenticated JWTs for: `Intern A (Personal)`, `Intern B (Personal, same company name)`, `Intern C (Org 1)`, `Supervisor 1 (Org 1, assigned to C)`, `Supervisor 2 (Org 1, NOT assigned to C)`, `Org Admin 1 (Org 1)`, `Org Admin 2 (Org 2)`, and `Anon`.
- Executes all **16 threat scenarios** from `SUPABASE_SECURITY_RLS.md` (including `BEFORE UPDATE` column-guard trigger tests and Storage path-spoofing / non-UUID crash tests).
- Verifies `supabase db advisors` reports **zero** `ERROR` / critical security warnings (no RLS-disabled public tables, no `SECURITY DEFINER` view leaks, no mutable search_path functions).

### 2.3 QR Validation & Anti-Cheat Suite (`supabase/tests/qr-attendance.test.ts`)
- Accepts valid `current_slot` and `current_slot - 1` HMAC payloads for `rotating_kiosk`, and valid `window_slot = 0` payloads within `starts_at..expires_at` for `shift_window` (including a legitimate second multi-session `time_in` after `time_out`).
- Rejects `current_slot - 2` (`expired`), future slots (`expired`), tampered signatures (`invalid_signature`), revoked sessions (`session_revoked`), non-members (`not_member`), users without active placements (`no_active_placement`), and supervisors when `allow_supervisor_qr = false`.
- Concurrency race test: fires **5 simultaneous identical `rotating_kiosk` QR commits** via `Promise.all` → asserts **exactly 1** `accepted` attendance event and **4** `replay_blocked` responses!
- Rate-limit test: fires 22 `preview`/bad scans within 60s → asserts requests 21–22 receive HTTP `429` (`rate_limited`).

### 2.4 Offline PWA & Sync Resilience Suite (`tests/e2e/offline-pwa.spec.ts`)
1. Login as Intern A, load Dashboard, switch Playwright browser context to `offline: true`.
2. Reload page → verify App Shell loads cleanly from Workbox precache and cached placement renders from Dexie.
3. Punch `Time In` and draft a Journal entry offline → verify `Offline • 2 unsynced` indicator appears and punch is **NOT** labeled `Verified`/`Synced`.
4. Reload while still offline → verify queued items persist in IndexedDB.
5. Reconnect (`offline: false`) → verify automatic sync flushes queue idempotently (`client_event_id`), stamps `server_received_at`, flags `is_offline_captured = true`, and clears pending count to `0`.
6. Trigger multi-device journal conflict → verify Non-Destructive Merge Modal appears and preserves both texts.
7. Sign Out → verify IndexedDB `pending_events`, `pending_journal_drafts`, and `placement_snapshots` are **completely empty** (`count === 0`).

### 2.5 Responsive & Accessibility Gate
- Every core route passes `@axe-core/playwright` with **zero critical or serious violations** in both Light and Dark themes.
- Verified on `375×812` mobile viewport (no horizontal overflow, Shift Card CTA completely above the fold, bottom nav clear of safe-area inset) and `1280×800` desktop viewport.

---

## 3. Milestone Quality Gate Policy

Before any milestone `M1`–`M10` is declared **Done**:
1. `npm run typecheck` (`tsc --noEmit`) passes with 0 errors.
2. `npm run lint` passes with 0 errors.
3. `npm run test:unit` & `npm run test:component` pass 100%.
4. Applicable `supabase/tests/` RLS/Edge tests + `supabase db advisors` pass with 0 security warnings.
5. `npm run build` succeeds and bundle budget is verified.
6. Applicable Playwright E2E tests pass on both mobile and desktop viewports.
7. Every milestone acceptance criterion in `ROADMAP.md` is verified against observed output.
