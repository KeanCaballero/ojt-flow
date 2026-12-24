# OJT Flow M1 — Project Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete M1 Project Foundation for **OJT Flow** inside `C:\Users\keanc\OneDrive\Desktop\ojt-flow`: Vite + React + TypeScript + Tailwind/Radix UI primitives, zero-dependency `shared/domain/` foundation, complete 22-table + `private` + `app_secrets` Supabase PostgreSQL schema/RLS migrations (`001`–`006`), Auth shell with safe session handling, Workbox App-Shell PWA foundation, Vercel CSP headers, and automated unit/component/RLS/build/E2E gates.

**Architecture:** Approach A — pure TypeScript domain schemas/types in `shared/domain/` (compatible with both Vite and Deno Edge Functions), React SPA client communicating with Supabase via publishable/anon key guarded by Forced PostgreSQL RLS + `BEFORE UPDATE` column-guard triggers, and isolated `private` (RLS helpers) and `app_secrets` (zero-grant QR secrets) schemas.

**Tech Stack:** React 19, TypeScript (strict), Vite, Tailwind CSS v4, Radix UI primitives (`@radix-ui/react-dialog`, `@radix-ui/react-slot`), `sonner`, Lucide icons, React Router v7, TanStack Query v5, Zod, `@supabase/supabase-js`, `vite-plugin-pwa` (Workbox), Vitest, React Testing Library, Playwright, Supabase CLI (`npx supabase`).

**Spec:**
- `MASTER_PROMPT_V2.md`
- `docs/blueprint/ROADMAP.md` (M1 — Project Foundation)
- `docs/blueprint/SYSTEM_ARCHITECTURE.md`
- `docs/blueprint/DATABASE_SCHEMA.md`
- `docs/blueprint/SUPABASE_SECURITY_RLS.md`
- `docs/blueprint/PWA_AND_OFFLINE.md`
- `docs/blueprint/UI_UX_SPECIFICATION.md`
- `docs/blueprint/TESTING_STRATEGY.md`
- `docs/blueprint/DEPLOYMENT_PLAN.md`

---

## Local Environment Notes (Verified 2026-12-24)

- **Workspace Folder:** `C:\Users\keanc\OneDrive\Desktop\ojt-flow` (exists; contains `MASTER_PROMPT_V2.md` and `docs/blueprint/`).
- **Available Tools:** `node v24.14.0`, `npm v11.9.0`, `git v2.53.0.windows.1`. Use **`npm`** (not `pnpm`).
- **Supabase CLI & Docker:** Global `supabase` and `docker` are not currently installed on this machine. Task 3 installs `supabase` as a local devDependency (`npm install -D supabase`, invoked via `npx supabase`). Attempting to provision `ojt-flow-dev` on org `Pickle` returned Supabase's Free Tier 2-active-project limit (`Kean'Dev` is actively in use for another app and must not be touched). Author full `001`–`006` migrations + static SQL security audit + live RLS test suite in M1, and run live `apply_migration` / `get_advisors` / live RLS verification as soon as Docker Desktop or a free Supabase project slot is available.

## Grilling Decisions Locked Into M1 (2026-12-24)

- **Full Auth + Legal in M1 (Q4, Q8):** Craft production-quality `/` (interactive Shift Card sandbox + 3 pillars + PH CSC Form 48 miniature), `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/privacy`, `/terms`, and `/app` placeholder shell, with Google OAuth gated behind `VITE_ENABLE_GOOGLE_AUTH` and `handle_new_user()` stamping `profiles.privacy_accepted_at` when consent is submitted.
- **Typography & Brand Mark (Q9):** Bundle self-hosted `@fontsource-variable/inter` (100% CSP `font-src 'self'` & offline compliant) and geometric deep-teal `#0F766E` OJT Flow emblem exported to SVG + all 4 PNG PWA sizes.
- **CSP Connect Rule:** Allow `https://*.supabase.co` in `vercel.json` during M1–M9 (tightened to exact production ref in M10).

## Global Constraints

- Default timezone: `Asia/Manila` (IANA); all DB timestamps stored as `timestamptz`.
- Initial production JS bundle must remain `< 220 KB` gzipped.
- Zero `service_role` keys or secrets in client source, `VITE_*` env vars, or `dist/` build output.
- Workbox Service Worker precaches App Shell & static assets ONLY; `*.supabase.co` must be `NetworkOnly`.
- Every `public` table must have `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`, wrap `auth.uid()` in `(select auth.uid())`, use `TO authenticated` (never deprecated `auth.role()`), and protect partial-mutable tables with `BEFORE UPDATE` column-guard triggers.
- `app_secrets` schema must have zero grants to `PUBLIC`, `anon`, and `authenticated`; `private` schema must be excluded from PostgREST exposed schemas (`supabase/config.toml`).
- UI design tokens: light canvas `#FAFAF9`, dark canvas `#111315`, teal accent `#0F766E` / `#2DD4BF`, `44×44px` minimum mobile touch targets, `tabular-nums` on timers/numbers, `scale(0.97)` press (`160ms cubic-bezier(0.23, 1, 0.32, 1)`), GPU-only transitions `< 300ms`, `@media (hover: hover) and (pointer: fine)` hover gating, `prefers-reduced-motion` support.
- Never commit `.env` / `.env.local`; never run `git push` or deploy without explicit user authorization.

## Review Focus

1. **Missing or placeholder Supabase env vars (`VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`)** — must render a calm setup-error fallback screen instead of throwing an uncaught module-load crash or silently pointing at an invalid URL. *(Pinned in Task 4)*
2. **Accidental `service_role` leak or `*.supabase.co` API caching in `dist/`** — automated post-build security audit must fail if any secret marker appears in `dist/` or if Workbox caches Supabase URLs or exceeds `< 220 KB` gzipped initial JS. *(Pinned in Task 6)*
3. **Direct `profiles` column tampering (`id`, `auth_user_id`, `deleted_at`) or `app_secrets` probing by authenticated users** — `BEFORE UPDATE` column-guard triggers and zero-grant `app_secrets` schema must reject both cleanly. *(Pinned in Task 3)*
4. **Protected route flash or lost redirect target during auth hydration** — `AuthGate` must show a neutral skeleton while resolving session, never render `/app` children before auth confirms, and preserve the requested path in `location.state.from` on redirect to `/auth/login`. *(Pinned in Task 5)*
5. **Non-portable Node/DOM imports creeping into `shared/domain/`** — automated purity test must fail if any file in `shared/domain/` imports `node:*`, DOM globals (`window`, `document`), or React/browser-only packages. *(Pinned in Task 2)*

---

## Planned M1 File Structure

```text
ojt-flow/
├── index.html                                   # viewport-fit=cover, dynamic theme-color, Inter font/fallback
├── package.json                                 # scripts: dev, build, typecheck, lint, test:unit, test:e2e, verify:build
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── vite.config.ts                               # React + Tailwind v4 + VitePWA (Workbox NetworkOnly for Supabase)
├── vitest.config.ts                             # Unit & component test runner (jsdom)
├── playwright.config.ts                         # Mobile (375x812) & Desktop (1280x800) E2E projects
├── eslint.config.js                             # TypeScript + React Hooks + Refresh strict lint
├── vercel.json                                  # SPA rewrite + strict CSP + Permissions-Policy
├── .env.example                                 # Empty VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_APP_URL
├── .gitignore
├── public/
│   ├── icons/                                   # icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png
│   └── favicon.svg
├── scripts/
│   └── verify-build-security.mjs                # Secret leak check, SW NetworkOnly audit, <220KB gzip check
├── shared/
│   └── domain/
│       ├── index.ts
│       ├── attendance/types.ts                  # Canonical event, schedule, adjustment & verification types
│       ├── schemas/common.ts                    # UUID, IANA timezone, date string, reason validators
│       ├── schemas/auth.ts                      # Login, Register, Forgot/Reset Password Zod schemas
│       ├── schemas/placement.ts                 # Placement & WorkSchedule Zod schemas (break/cap/date rules)
│       └── time/manila.ts                       # Pure Intl.DateTimeFormat local-date/time helpers (Asia/Manila default)
├── src/
│   ├── main.tsx
│   ├── styles/
│   │   ├── tokens.css                           # Warm alabaster light + charcoal dark tokens, Emil easings, reduced motion
│   │   └── globals.css                          # Tailwind v4 entry, tabular-nums utility, safe-area helpers
│   ├── lib/
│   │   ├── cn.ts                                # clsx + tailwind-merge helper
│   │   ├── env.ts                               # Zod public env parser (never throws raw crash on import)
│   │   └── supabase.ts                          # Typed Supabase client (publishable key ONLY)
│   ├── components/
│   │   └── ui/                                  # Button, Input, Card, Dialog, Sheet, ThemeProvider, EnvErrorScreen
│   ├── app/
│   │   ├── providers.tsx                        # QueryClient, ThemeProvider, AuthProvider, Toaster, ErrorBoundary
│   │   ├── auth-context.tsx                     # Session hydration, signIn, signUp, signOut (clears QueryClient)
│   │   ├── AuthGate.tsx                         # Protected route guard (no UI flash; preserves from path)
│   │   └── router.tsx                           # Landing, Login, Register, ForgotPassword, /app shell, 404
│   └── features/
│       ├── auth/                                # LandingPage, LoginPage, RegisterPage, ForgotPasswordPage
│       └── pwa/                                 # SwUpdatePrompt (registerType: 'prompt' toast)
├── supabase/
│   ├── config.toml                              # Exposed schemas = ["public"] only; excludes private & app_secrets
│   ├── migrations/
│   │   ├── <ts>_001_schemas_profiles_and_triggers.sql
│   │   ├── <ts>_002_organizations_placements_and_schedules.sql
│   │   ├── <ts>_003_attendance_qr_and_verification.sql
│   │   ├── <ts>_004_journal_storage_reports_and_links.sql
│   │   ├── <ts>_005_rls_helpers_policies_and_guards.sql
│   │   └── <ts>_006_seed_ph_holidays_and_report_templates.sql
│   └── tests/
│       └── m1-rls-foundation.test.ts            # Live Supabase RLS, immutability, column-guard & app_secrets tests
└── tests/
    ├── setup.ts
    ├── unit/
    │   ├── config-and-headers.test.ts
    │   ├── domain-schemas.test.ts
    │   └── domain-purity.test.ts
    ├── component/
    │   ├── ui-primitives.test.tsx
    │   └── auth-gate.test.tsx
    └── e2e/
        └── m1-smoke.spec.ts
```

---

### Task 1: Project Scaffolding, Git Init, Design Tokens, Tailwind & Vercel Security Headers

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `vercel.json`, `.env.example`, `.gitignore`, `index.html`, `src/styles/tokens.css`, `src/styles/globals.css`, `tests/setup.ts`
- Test: `tests/unit/config-and-headers.test.ts`

**Interfaces:**
- Consumes: Design tokens (`UI_UX_SPECIFICATION.md` §1) and security header contract (`SUPABASE_SECURITY_RLS.md` §5, `DEPLOYMENT_PLAN.md` §1–2).
- Produces: Working `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run build`, CSS custom properties (`--bg-canvas`, `--bg-surface`, `--accent-primary`, `--ease-out`, `--ease-drawer`), and path aliases `@/*` → `src/*` and `@shared/*` → `shared/*`.

- [ ] **Step 1: Initialize git repository and scaffold project config & dependencies**

Initialize git inside `C:\Users\keanc\OneDrive\Desktop\ojt-flow` (`git init`, create `.gitignore` ignoring `node_modules/`, `dist/`, `.env`, `.env.local`, `playwright-report/`, `test-results/`, `.supabase/`), create `package.json` with pinned core deps (`react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `@supabase/supabase-js`, `zod`, `lucide-react`, `@radix-ui/react-dialog`, `@radix-ui/react-slot`, `sonner`, `clsx`, `tailwind-merge`) and devDeps (`vite`, `@vitejs/plugin-react`, `typescript`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `@playwright/test`, `supabase`), and run `npm install`.

- [ ] **Step 2: Write the failing config & security-header verification test**

Create `tests/unit/config-and-headers.test.ts`:
```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('M1 config, design tokens, and Vercel security headers', () => {
  it('enforces SPA rewrite and strict security headers in vercel.json', () => {
    const raw = readFileSync(resolve('vercel.json'), 'utf8');
    const cfg = JSON.parse(raw);
    expect(cfg.rewrites).toEqual(
      expect.arrayContaining([expect.objectContaining({ destination: '/index.html' })]),
    );
    const headers: Array<{ key: string; value: string }> = cfg.headers[0].headers;
    const byKey = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    expect(byKey['X-Content-Type-Options']).toBe('nosniff');
    expect(byKey['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(byKey['Permissions-Policy']).toContain('camera=(self)');
    expect(byKey['Permissions-Policy']).toContain('geolocation=()');
    expect(byKey['Permissions-Policy']).toContain('microphone=()');
    const csp = byKey['Content-Security-Policy-Report-Only'] ?? byKey['Content-Security-Policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('defines light and dark palette tokens and custom easings in tokens.css', () => {
    const css = readFileSync(resolve('src/styles/tokens.css'), 'utf8');
    expect(css).toContain('--bg-canvas: #fafaf9');
    expect(css).toContain('--bg-canvas: #111315');
    expect(css).toContain('--accent-primary: #0f766e');
    expect(css).toContain('--ease-out: cubic-bezier(0.23, 1, 0.32, 1)');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('declares empty-only placeholders in .env.example without secrets', () => {
    const envExample = readFileSync(resolve('.env.example'), 'utf8');
    expect(envExample).toContain('VITE_SUPABASE_URL=');
    expect(envExample).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=');
    expect(envExample).not.toMatch(/service_role/i);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/unit/config-and-headers.test.ts`
Expected: FAIL because `vercel.json`, `src/styles/tokens.css`, and `.env.example` do not exist yet.

- [ ] **Step 4: Create `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `vercel.json`, `.env.example`, `index.html`, `src/styles/tokens.css`, `src/styles/globals.css`, and `tests/setup.ts`**

- Configure TypeScript strict mode (`strict: true`, `noUncheckedIndexedAccess: true`, path aliases `@/*` and `@shared/*`).
- Put `Content-Security-Policy-Report-Only` (matching `SUPABASE_SECURITY_RLS.md` §5; switched to enforced in M10), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()` in `vercel.json` plus SPA fallback rewrite.
- Implement exact light/dark semantic tokens from `UI_UX_SPECIFICATION.md` §1 in `src/styles/tokens.css` (using lowercase hex matching the test), `@media (hover: hover) and (pointer: fine)` utility pattern, and `prefers-reduced-motion: reduce` overrides.
- Set `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />` and `<meta name="theme-color" content="#FAFAF9" />` in `index.html`.

- [ ] **Step 5: Run verification commands**

Run: `npx vitest run tests/unit/config-and-headers.test.ts` and `npm run typecheck` and `npm run lint`
Expected: PASS (3/3 unit tests pass; 0 TS errors; 0 lint errors).

- [ ] **Step 6: Commit**

```bash
git add .gitignore .env.example package.json package-lock.json tsconfig*.json vite.config.ts vitest.config.ts eslint.config.js vercel.json index.html src/styles/ tests/setup.ts tests/unit/config-and-headers.test.ts
git commit -m "chore(m1): scaffold Vite React TS Tailwind config, design tokens, and Vercel security headers"
```

---

### Task 2: Shared Pure-TS Domain Foundation & Zod Schemas (`shared/domain/`)

**Files:**
- Create: `shared/domain/attendance/types.ts`, `shared/domain/schemas/common.ts`, `shared/domain/schemas/auth.ts`, `shared/domain/schemas/placement.ts`, `shared/domain/time/manila.ts`, `shared/domain/index.ts`
- Test: `tests/unit/domain-schemas.test.ts`, `tests/unit/domain-purity.test.ts`

**Interfaces:**
- Consumes: `zod` only (zero Node/DOM/React dependencies).
- Produces:
  - Types: `EventType`, `CaptureMethod`, `BreakPolicy`, `AdjustmentType`, `JournalVisibility`, `OrgRole`, `VerificationBucket`, `AnomalyFlag`
  - Schemas: `loginSchema`, `registerSchema`, `forgotPasswordSchema`, `placementCreateSchema`, `workScheduleSchema`, `ianaTimezoneSchema`
  - Functions: `DEFAULT_TIMEZONE = 'Asia/Manila'`, `toLocalDateString(isoUtc: string, timezone?: string): string`, `isValidIanaTimezone(tz: string): boolean`

- [ ] **Step 1: Write failing unit tests for domain schemas, Manila time conversion, and pure-TS portability (Review Focus #5)**

Create `tests/unit/domain-schemas.test.ts` asserting:
- `registerSchema` rejects password `< 8` chars, blank full name, or missing privacy acceptance; accepts valid signup.
- `placementCreateSchema` defaults `timezone` to `'Asia/Manila'`, rejects `requiredHours <= 0` or `> 5000`, rejects `expectedEndDate < startDate`, accepts `486` / `500` / `600` required hours.
- `workScheduleSchema` defaults `breakPolicy: 'auto_deduct_fallback'`, `defaultBreakMinutes: 60`, `autoBreakThresholdMinutes: 300`, `lateGraceMinutes: 0`, `countOvertime: false`, `roundingMinutes: 1`; rejects `roundingMinutes: 7` or empty `workDays`.
- `toLocalDateString('2026-03-09T16:30:00Z', 'Asia/Manila')` returns `'2026-03-10'` (UTC+8 midnight rollover!) and `'2026-03-09T15:59:59Z'` returns `'2026-03-09'`.

Create `tests/unit/domain-purity.test.ts` (Review Focus #5):
- Recursively reads every `.ts` file under `shared/domain/` and asserts zero occurrences of `node:`, `from 'react'`, `window.`, `document.`, `localStorage`, or `indexedDB`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/domain-schemas.test.ts tests/unit/domain-purity.test.ts`
Expected: FAIL with module-not-found for `@shared/domain`.

- [ ] **Step 3: Implement `shared/domain/` types, Zod schemas, and pure `Intl.DateTimeFormat` timezone helper**

- Pin exact union literals matching `DATABASE_SCHEMA.md` (`JournalVisibility = 'private' | 'shareable'`, `AdjustmentType` without `manual_minutes_delta`, `AnomalyFlag` including `'excessive_duration'`).
- Implement `isValidIanaTimezone(tz)` using `Intl.DateTimeFormat(undefined, { timeZone: tz })` inside `try/catch` and `toLocalDateString` using `en-CA` (`YYYY-MM-DD`) formatting with zero external dependencies.

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run: `npx vitest run tests/unit/domain-schemas.test.ts tests/unit/domain-purity.test.ts` and `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/domain/ tests/unit/domain-schemas.test.ts tests/unit/domain-purity.test.ts
git commit -m "feat(m1): add pure-TS shared domain types, Zod schemas, and timezone helpers"
```

---

### Task 3: Complete Supabase Local Schema, Migrations `001`–`006`, Forced RLS, Column Guards & Seed Data

**Files:**
- Create: `supabase/config.toml`
- Create (via `npx supabase migration new`):
  - `supabase/migrations/<ts>_001_schemas_profiles_and_triggers.sql`
  - `supabase/migrations/<ts>_002_organizations_placements_and_schedules.sql`
  - `supabase/migrations/<ts>_003_attendance_qr_and_verification.sql`
  - `supabase/migrations/<ts>_004_journal_storage_reports_and_links.sql`
  - `supabase/migrations/<ts>_005_rls_helpers_policies_and_guards.sql`
  - `supabase/migrations/<ts>_006_seed_ph_holidays_and_report_templates.sql`
- Test: `supabase/tests/m1-rls-foundation.test.ts`

**Interfaces:**
- Consumes: `DATABASE_SCHEMA.md` (§1–4) and `SUPABASE_SECURITY_RLS.md` (§1–6).
- Produces: All 22 `public` tables, `private` RLS helpers (`is_org_member`, `is_assigned_supervisor`, `is_org_admin_for_placement`, `can_manage_org_qr`), `app_secrets.qr_session_secrets` (zero client grants), `public.get_peer_profiles` & `public.create_self_reminder_notification` RPCs, `ojt-attachments` private Storage bucket + hardened Storage RLS, `BEFORE UPDATE` column-guard triggers, immutability triggers, optimistic `version` trigger on `daily_accomplishments`, and seeded PH holidays & default DTR templates.

- [ ] **Step 1: Initialize Supabase local config and author the failing M1 RLS & security test suite (Review Focus #3)**

Run `npx supabase init` (keeping `schemas = ["public"]` in `supabase/config.toml` so `private` and `app_secrets` are excluded from PostgREST).
Create `supabase/tests/m1-rls-foundation.test.ts` testing against `SUPABASE_TEST_URL` (local Supabase):
1. Signup creates `profiles` row with `id = auth.uid()`, `auth_user_id = auth.uid()`, `timezone = 'Asia/Manila'`.
2. User B cannot `SELECT` or `UPDATE` User A's `profiles` row (`0 rows`).
3. User A attempting `UPDATE profiles SET deleted_at = now()` or changing `auth_user_id` is **rejected by the `BEFORE UPDATE` column-guard trigger** (Review Focus #3).
4. Authenticated user attempting to query `app_secrets.qr_session_secrets` fails with permission denied / not exposed (Review Focus #3).
5. User A can `INSERT` a Personal `ojt_placements` (`organization_id IS NULL`), cannot `INSERT` with non-null `organization_id`, and cannot `UPDATE` `organization_id`, `linked_to_org_at`, or `include_pre_org_in_approved` directly via PostgREST.
6. Direct client `INSERT`/`UPDATE`/`DELETE` on `attendance_events` is rejected by RLS + immutability trigger.
7. Seeded PH holidays (`country_code = 'PH'`) and 4 default `report_templates` (`is_system_default = true`) are readable by authenticated users.

- [ ] **Step 2: Author migrations `001`–`006` using `npx supabase migration new`**

Generate each migration file via `npx supabase migration new` (never invent timestamps manually) implementing every table, PK/FK, `CHECK` constraint, partial unique index, trigger, RLS policy, Storage bucket policy, RPC, and seed from `DATABASE_SCHEMA.md` and `SUPABASE_SECURITY_RLS.md`:
- `001`: `CREATE SCHEMA private; CREATE SCHEMA app_secrets; REVOKE ALL ON SCHEMA app_secrets FROM PUBLIC, anon, authenticated; GRANT USAGE ON SCHEMA private TO authenticated;`, `public.profiles` (decoupled `auth_user_id ON DELETE SET NULL`), `handle_new_user()`, `touch_updated_at()`, `reject_immutable_mutation()` (respecting `current_setting('app.allow_erasure', true) = 'true'`).
- `002`: `organizations` (with `default_schedule` JSONB default), `organization_members` (partial unique `WHERE status = 'active'`), `organization_invitations` (nullable `email`), `ojt_placements` (`linked_to_org_at`, `org_detached_at`, partial unique active placement per org), `work_schedules`, `holidays`, `supervisor_assignments` (`is_primary`, partial unique primary supervisor).
- `003`: `qr_sessions`, `app_secrets.qr_session_secrets`, `attendance_events` (`captured_local_date`), `correction_requests`, `attendance_adjustments` (4 concrete types, no `manual_minutes_delta`), `qr_scan_attempts` (includes `'preview'`, conditional partial unique replay index `WHERE outcome = 'accepted' AND window_slot > 0`), `supervisor_approvals`, `audit_logs`, immutability triggers.
- `004`: `daily_accomplishments` (`visibility IN ('private','shareable')` + optimistic `version` `BEFORE UPDATE` trigger), `accomplishment_attachments` (max-3 trigger), `accomplishment_comments`, `report_templates`, `notifications`, `push_subscriptions`, `verification_share_links`, private `ojt-attachments` Storage bucket.
- `005`: `private.*` helpers (`SET search_path = ''`, explicit `(select auth.uid())`), `ENABLE` + `FORCE ROW LEVEL SECURITY` on all 22 tables, all policies from `SUPABASE_SECURITY_RLS.md` §3–4, `BEFORE UPDATE` column-guard triggers on `profiles`, `ojt_placements`, `notifications`, `correction_requests`, `qr_sessions`, `organization_invitations`, `verification_share_links`, plus `public.get_peer_profiles` and `public.create_self_reminder_notification` RPCs.
- `006`: Seed Philippine regular & special non-working holidays (`2026`–`2027`) and the 4 system default `report_templates` (`dtr_csc48`, `dtr_standard`, `weekly_accomplishment`, `monthly_summary`).

- [ ] **Step 3: Reset local database, run Supabase Advisors, and execute M1 RLS tests**

*(Requires Docker Desktop running locally, OR a dedicated dev/staging Supabase project.)*
Run:
- `npx supabase start`
- `npx supabase db reset`
- `npx supabase db advisors` (Expected: 0 `ERROR` / critical security warnings)
- `npx vitest run supabase/tests/m1-rls-foundation.test.ts` (Expected: PASS 7/7)

- [ ] **Step 4: Commit**

```bash
git add supabase/
git commit -m "feat(m1): add complete 22-table schema, forced RLS, column guards, and PH seed migrations"
```

---

### Task 4: Accessible Radix/Tailwind UI Primitives (`src/components/ui/`) & Safe Supabase Client

**Files:**
- Create: `src/lib/cn.ts`, `src/lib/env.ts`, `src/lib/supabase.ts`, `src/components/ui/Button.tsx`, `src/components/ui/Input.tsx`, `src/components/ui/Card.tsx`, `src/components/ui/Dialog.tsx`, `src/components/ui/Sheet.tsx`, `src/components/ui/ThemeProvider.tsx`, `src/components/ui/EnvErrorScreen.tsx`
- Test: `tests/component/ui-primitives.test.tsx`

**Interfaces:**
- Consumes: `src/styles/tokens.css`, `zod`, `@supabase/supabase-js`, `@radix-ui/react-dialog`, `@radix-ui/react-slot`.
- Produces:
  - `parseClientEnv(raw: Record<string, string | undefined>): { ok: true; env: ClientEnv } | { ok: false; missingKeys: string[] }`
  - `getSupabaseClient(): SupabaseClient` (lazily initialized from parsed public env; never accepts `service_role`)
  - `<Button variant="primary|secondary|ghost|destructive" size="md|sm|icon" />` (`min-h-11` default `44px` touch target, `active:scale-[0.97]`)
  - `<Input />`, `<Card />`, `<Dialog />`, `<Sheet />`, `<ThemeProvider />` (`useTheme()`), `<EnvErrorScreen />`

- [ ] **Step 1: Write failing component & env-safety tests (Review Focus #1)**

Create `tests/component/ui-primitives.test.tsx`:
- `parseClientEnv({})` returns `{ ok: false, missingKeys: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'] }` without throwing (Review Focus #1).
- `parseClientEnv({ VITE_SUPABASE_URL: 'https://demo.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' })` returns `{ ok: true, ... }`.
- `<EnvErrorScreen missingKeys={['VITE_SUPABASE_URL']} />` renders human-readable setup guidance without exposing stack traces.
- `<Button>` renders with accessible name, `min-h-11` touch target class, and `disabled` state.
- `<Dialog>` opens on trigger click, exposes `role="dialog"`, and closes on `Escape`.
- `<ThemeProvider>` persists `light | dark | system` in `localStorage` (`ojt-flow-theme`), toggles `.dark` on `document.documentElement`, and updates `<meta name="theme-color">`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/component/ui-primitives.test.tsx`
Expected: FAIL with module-not-found.

- [ ] **Step 3: Implement `src/lib/*` and `src/components/ui/*`**

- Enforce Emil interaction specs in `Button.tsx`, `Dialog.tsx`, and `Sheet.tsx`: `transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.97]`, modal/sheet enter from `scale(0.95) opacity-0` (never `scale(0)`), and GPU-only `transform`/`opacity`.
- Keep `src/lib/supabase.ts` cleanly typed using `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` only.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run tests/component/ui-primitives.test.tsx` and `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ src/components/ui/ tests/component/ui-primitives.test.tsx
git commit -m "feat(m1): add safe Supabase client, env guard, ThemeProvider, and accessible Radix UI primitives"
```

---

### Task 5: App Providers, Auth Shell, Session Management & AuthGate

**Files:**
- Create: `src/app/auth-context.tsx`, `src/app/AuthGate.tsx`, `src/app/providers.tsx`, `src/app/router.tsx`, `src/features/auth/LandingPage.tsx`, `src/features/auth/LoginPage.tsx`, `src/features/auth/RegisterPage.tsx`, `src/features/auth/ForgotPasswordPage.tsx`, `src/features/auth/AppShellPlaceholder.tsx`, `src/main.tsx`
- Test: `tests/component/auth-gate.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`loginSchema`, `registerSchema`, `forgotPasswordSchema`), Task 4 (`getSupabaseClient`, `parseClientEnv`, UI primitives, `ThemeProvider`, `EnvErrorScreen`).
- Produces:
  - `useAuth(): { user: User | null; session: Session | null; isLoading: boolean; signIn: ...; signUp: ...; signOut: () => Promise<void> }`
  - `<AuthGate />` protecting `/app/*`
  - Routes: `/`, `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/app` (M1 foundation shell showing signed-in user email, theme toggle, and Sign Out), `*` (calm 404).

- [ ] **Step 1: Write failing tests for `AuthGate` no-flash hydration, redirect preservation, and cache-clearing sign-out (Review Focus #4)**

Create `tests/component/auth-gate.test.tsx`:
- When `isLoading === true`, renders neutral loading skeleton (`data-testid="auth-loading"`) and **does NOT render** protected child text (`Secret Dashboard`) (Review Focus #4).
- When `isLoading === false && user === null` on `/app/attendance`, redirects to `/auth/login` with `location.state.from === '/app/attendance'` (Review Focus #4).
- When `user` is present, renders protected children cleanly.
- Calling `signOut()` calls `supabase.auth.signOut()` AND clears TanStack `queryClient.clear()`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/component/auth-gate.test.tsx`
Expected: FAIL with module-not-found.

- [ ] **Step 3: Implement AuthContext, AuthGate, ErrorBoundary, Router, and clean M1 Auth pages**

- In `src/main.tsx`, validate `parseClientEnv(import.meta.env)` first — if invalid, render `<EnvErrorScreen />` immediately without instantiating Supabase.
- Auth forms use `shared/domain/schemas/auth.ts` Zod validation, inline field errors, generic login failure copy (never reveals whether an email exists), and generic forgot-password copy (*"If an account exists, a reset link was sent"*).
- `LandingPage.tsx` uses the warm alabaster/teal palette (`Your internship. Your hours. Your progress.`) with clear `Get Started Free` and `Sign In` CTAs and redirects signed-in users to `/app`.

- [ ] **Step 4: Run unit & component tests + typecheck + lint**

Run: `npx vitest run` and `npm run typecheck` and `npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/ src/features/auth/ src/main.tsx tests/component/auth-gate.test.tsx
git commit -m "feat(m1): add AuthProvider, AuthGate, ErrorBoundary, and M1 auth & landing shell"
```

---

### Task 6: PWA Manifest, Workbox App-Shell Config, Security Build Audit & Mobile E2E Smoke

**Files:**
- Modify: `vite.config.ts`, `src/app/providers.tsx`
- Create: `public/favicon.svg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/maskable-512.png`, `public/icons/apple-touch-icon.png`, `src/features/pwa/SwUpdatePrompt.tsx`, `scripts/verify-build-security.mjs`, `playwright.config.ts`, `tests/e2e/m1-smoke.spec.ts`
- Test: `scripts/verify-build-security.mjs`, `tests/e2e/m1-smoke.spec.ts`

**Interfaces:**
- Consumes: Task 1–5 build artifacts and UI Toast (`sonner`).
- Produces: Installable PWA (`manifest.webmanifest`, `sw.js` precaching App Shell ONLY with `NetworkOnly` for `*.supabase.co`, `registerType: 'prompt'` update toast), `npm run verify:build` security/size audit, and Playwright mobile/desktop smoke suite (`npm run test:e2e`).

- [ ] **Step 1: Add custom OJT Flow SVG/PNG PWA icons and configure `VitePWA` in `vite.config.ts` + `<SwUpdatePrompt />`**

- Configure `VitePWA` with `registerType: 'prompt'`, `manifest` (`name: 'OJT Flow'`, `short_name: 'OJT Flow'`, `display: 'standalone'`, `theme_color: '#FAFAF9'`, `background_color: '#FAFAF9'`, `192`, `512`, `maskable` icons), `workbox.navigateFallback: '/index.html'`, and explicit `runtimeCaching` rule matching `/^https:\/\/.*\.supabase\.co\/.*/i` with `handler: 'NetworkOnly'`.
- Wire `useRegisterSW` inside `src/features/pwa/SwUpdatePrompt.tsx` showing a `sonner` toast (*"A new version of OJT Flow is ready — Update"*) without force-reloading mid-action.

- [ ] **Step 2: Create `scripts/verify-build-security.mjs` and register `npm run verify:build` (Review Focus #2)**

Assert against `dist/`:
1. Zero occurrences of `service_role` or `SUPABASE_SERVICE_ROLE_KEY` across all files in `dist/`.
2. Initial entry JS chunks total `< 220 * 1024` bytes gzipped (using `zlib.gzipSync`).
3. `dist/manifest.webmanifest` parses cleanly with `display: "standalone"` and icon entries.
4. `dist/sw.js` exists and includes the `supabase` `NetworkOnly` rule (never `CacheFirst`/`NetworkFirst`/`StaleWhileRevalidate` for Supabase APIs).

- [ ] **Step 3: Create `playwright.config.ts` and `tests/e2e/m1-smoke.spec.ts`**

Configure Playwright projects `mobile-375` (`375×812`) and `desktop-1280` (`1280×800`) serving `vite preview` with dummy test env vars (`VITE_SUPABASE_URL=http://127.0.0.1:54321`, `VITE_SUPABASE_PUBLISHABLE_KEY=test-publishable-key`).
Write `tests/e2e/m1-smoke.spec.ts` verifying:
- Landing page loads with 0 uncaught console/page errors and zero horizontal overflow (`scrollWidth <= innerWidth`) on both `375×812` and `1280×800`.
- Navigation to `/auth/login`, `/auth/register`, and `/auth/forgot-password` renders accessible forms; submitting empty login shows inline validation errors.
- Visiting `/app` while signed out redirects cleanly to `/auth/login`.
- `/manifest.webmanifest` returns HTTP `200` with `short_name === "OJT Flow"`.

- [ ] **Step 4: Run full M1 verification gate**

Run:
- `npm run typecheck`
- `npm run lint`
- `npm run test:unit`
- `npm run build`
- `npm run verify:build`
- `npx playwright install chromium` (first time only) & `npm run test:e2e`
Expected: ALL gates pass with 0 errors and initial gzipped JS `< 220 KB`.

- [ ] **Step 5: Commit**

```bash
git add vite.config.ts public/ src/features/pwa/ src/app/providers.tsx scripts/verify-build-security.mjs playwright.config.ts tests/e2e/m1-smoke.spec.ts package.json
git commit -m "feat(m1): add PWA manifest, Workbox NetworkOnly guard, build security audit, and Playwright smoke tests"
```

---

## M1 Definition of Done Checklist

- [ ] `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run build`, `npm run verify:build`, and `npm run test:e2e` all pass.
- [ ] All 6 migrations (`001`–`006`) apply cleanly on `npx supabase db reset` with `npx supabase db advisors` reporting 0 critical security issues and `supabase/tests/m1-rls-foundation.test.ts` passing (requires Docker Desktop or dedicated dev Supabase instance).
- [ ] Zero `service_role` strings in `dist/`, zero Supabase caching in `sw.js`, zero secrets committed, zero `git push` run without explicit authorization.
