# OJT Flow — System Architecture (Approach A)

## 1. High-Level Architecture Overview

OJT Flow implements **Approach A: Shared Pure-TS Domain Engine + Direct RLS + Targeted Edge Functions**.

- **Client-side reactivity & offline capability** come from React + TanStack Query + Dexie.js + the zero-dependency `shared/domain/` Attendance Engine.
- **Data access security** is enforced directly at the PostgreSQL layer via **Row Level Security (RLS)** on every table.
- **Privileged, multi-table, or tamper-sensitive operations** run exclusively through **Supabase Edge Functions** (Deno + TypeScript) and tightly scoped Postgres RPCs, sharing the exact same Zod schemas and Attendance Engine logic from `shared/domain/`.

```mermaid
flowchart TB
    subgraph Client["Mobile-First PWA Client (Vercel Static SPA)"]
        UI["React 19 + TypeScript + Tailwind + Radix UI"]
        Router["React Router + Auth/Role Guards"]
        Query["TanStack Query (Server State Cache)"]
        DomainClient["shared/domain (Pure TS Attendance Engine + Zod)"]
        Dexie["Dexie.js / IndexedDB (Offline Outbox & Snapshot)"]
        SW["Workbox Service Worker (App Shell & Static Assets ONLY)"]
        Export["Lazy Exporters: jsPDF+autotable, exceljs, CSV"]
        QRScan["Lazy QR Scanner: BarcodeDetector + zxing"]
    end

    subgraph Edge["Supabase Edge Functions (Deno + TS)"]
        FnSync["sync-offline-events"]
        FnQRGen["qr-session-token (Kiosk Display)"]
        FnQRScan["qr-validate-scan"]
        FnApprove["supervisor-review-action"]
        FnOrg["org-membership-actions"]
        FnDelPlace["delete-personal-placement"]
        FnVerify["public-verify-link (M9/M10)"]
        FnDelete["delete-account & data-export"]
        DomainEdge["shared/domain (Mirrored Pure TS Engine + Zod)"]
    end

    subgraph Supabase["Supabase Platform"]
        Auth["Supabase Auth (Email/Pass + Google OAuth + JWT)"]
        PostgREST["PostgREST Data API"]
        PG[("PostgreSQL 15+ (public + private + app_secrets, Forced RLS)")]
        Storage["Private Supabase Storage (ojt-attachments, Signed URLs)"]
    end

    UI --> Router --> Query
    UI --> DomainClient
    UI --> Export
    UI --> QRScan
    Query <--> Dexie
    Query -- "Direct Auth Reads & Personal Writes (JWT)" --> PostgREST
    Query -- "Privileged / Atomic Mutations (JWT)" --> Edge
    UI -- "Auth Flows" --> Auth
    UI -- "Compressed Upload / Signed Download" --> Storage
    PostgREST -- "RLS Enforced as authenticated" --> PG
    Edge --> DomainEdge
    Edge -- "Validated Writes + audit_logs" --> PG
    Edge -- "Purge / Signed URLs" --> Storage
    SW -. "Serves Offline App Shell" .-> UI
```

---

## 2. Responsibility Boundary Matrix (PostgREST + RLS vs. Edge Functions)

| Operation | Path | Why This Boundary? |
|---|---|---|
| Read own profile, placements, schedules, attendance, journals, notifications, templates | **Direct PostgREST + RLS** | Zero Edge Function cost; sub-50ms reads; showcases real PostgreSQL RLS. |
| Read peer display profiles (assigned supervisor / assigned interns / org roster) | **Scoped Postgres RPC (`get_peer_profiles`)** | Enforces strict per-role column masking (never leaks `notification_prefs` or `privacy_accepted_at` while giving Supervisors DTR student fields). |
| Update own profile, personal placement settings, schedules, journal entries (online) | **Direct PostgREST + RLS + Column/Version Guards** | Protected by `USING`/`WITH CHECK`, `BEFORE UPDATE` column-guard triggers, and optimistic `version` trigger on `daily_accomplishments`. |
| Delete a Personal-only placement | **Edge Function / RPC (`delete-personal-placement`)** | Purges `ojt-attachments` Storage files and deletes `attendance_adjustments` before `attendance_events` under `SET LOCAL app.allow_erasure = 'true'` (UI recommends **Archive** once events exist). |
| Insert Personal Mode audited `attendance_adjustment` | **Direct PostgREST + RLS** (with `audit_logs` trigger) | Enforces target placement `organization_id IS NULL AND status = 'active'` and writes an `audit_logs` row atomically via DB trigger. |
| Record **online manual punch** OR **offline queued punch batch** | **Edge Function (`sync-offline-events`)** | Server stamps authoritative `server_received_at` (used for online math), validates active placement + active org membership, computes `sync_drift_seconds`, runs sequence/cooldown/anomaly detection, enforces idempotency on `client_event_id`, and logs `audit_logs`. |
| Generate rotating Kiosk QR payload | **Edge Function (`qr-session-token`)** | Reads `app_secrets.qr_session_secrets` (zero client grants) and signs current time-stepped HMAC token only for active Org Admin or authorized Supervisor (`allow_supervisor_qr = true`). |
| Validate scanned QR & punch | **Edge Function (`qr-validate-scan`)** | Rate-limits & logs both `preview` and `commit`, verifies HMAC signature, window/expiry, active membership, active placement, replay lock, infers/confirms action, writes `attendance_events` + `qr_scan_attempts`. |
| Supervisor / Org Admin approve/flag period OR approve/reject correction request | **Edge Function (`supervisor-review-action`)** | Verifies active `supervisor_assignments` OR Org Admin escalation, blocks weekly approval over flagged/incomplete days, writes append-only `supervisor_approvals` + optional `attendance_adjustments`, emits notification & `audit_logs` atomically (and fires event-driven Web Push in M9!). |
| Create org / Issue or redeem `/invite/:token` / Link Personal placement / Leave Org | **Edge Function (`org-membership-actions`)** | Validates hashed invite token, enforces Sole Org Admin guard, captures explicit consent timestamp, sets `linked_to_org_at` or freezes `status = 'archived'` + `org_detached_at`, writes `audit_logs`. |
| Persist local shift/journal reminder into inbox | **Scoped Postgres RPC (`create_self_reminder_notification`)** | Allows authenticated user to persist only their own local reminder notification without opening general client `INSERT` on `notifications`. |
| Attachment upload & view | **Signed URL via Storage RLS** | Private bucket (`ojt-attachments`); client compresses image first (`≤ 2 MB`), uploads to validated `<user_id>/<placement_id>/<entry_id>/<uuid>.<ext>`, fetches short-lived signed URLs (5 min TTL). |
| Public `/verify/:token` lookup (M9/M10) | **Edge Function (`public-verify-link`)** | Accepts unauthenticated request, hashes token, checks expiry/revocation, returns scrubbed DTR summary DTO (plus `shareable` journal entries only if enabled) without granting `anon` direct table access. |
| Full data export & Account deletion | **Edge Function (`delete-account`)** | Checks Sole Org Admin guard, revokes sessions, purges Storage objects, hard-deletes personal data, scrubs PII & sets `auth_user_id = NULL` on tombstoned Org accounts before deleting `auth.users`. |

---

## 3. Repository & Module Structure (Planned for M1)

Keeping a clean single-repo structure avoids complex monorepo tooling while cleanly sharing `shared/domain/` between Vite and Supabase Edge Functions:

```text
ojt-flow/
├── docs/
│   └── blueprint/                    # Complete architecture & design blueprints
├── shared/
│   └── domain/                       # ZERO-DEPENDENCY pure TypeScript (Vite + Deno safe)
│       ├── attendance/
│       │   ├── calculator.ts         # Session pairing, overnight anchor, break & cap engine
│       │   ├── validator.ts          # Sequence validation, cooldown, anomaly flags
│       │   ├── forecaster.ts         # Holiday/rest-day-aware completion ETA estimator
│       │   └── types.ts              # Canonical domain DTOs & status enums
│       ├── schemas/                  # Shared Zod input/output validation schemas
│       └── time/                     # Deterministic Asia/Manila & IANA timezone helpers
├── src/
│   ├── app/                          # Router, AppProviders, ErrorBoundary, AuthGate, RoleGate
│   ├── components/
│   │   ├── ui/                       # Local Radix/shadcn-style accessible primitives
│   │   └── layout/                   # MobileShell, BottomNav, DesktopSidebar, OfflineBanner
│   ├── features/
│   │   ├── auth/                     # Login, Register, ForgotPassword, OAuth callback
│   │   ├── onboarding/               # 3-step profile, placement & schedule wizard
│   │   ├── dashboard/                # ShiftCard, ProgressRing, TodayTimeline, Reminders
│   │   ├── attendance/               # Manual punch, Calendar, AuditDrawer, Self-Adjustments
│   │   ├── journal/                  # Journal list, editor, tag chips, attachment uploader
│   │   ├── reports/                  # DTR preview, template editor, lazy PDF/Excel/CSV export
│   │   ├── qr/                       # Lazy QR scanner + Org Kiosk display (M7)
│   │   ├── supervisor/               # Supervisor dashboard, roster, approvals, corrections (M8)
│   │   ├── organization/             # Org settings, invites, placement linking (M7–M8)
│   │   ├── notifications/            # Inbox, local reminder scheduler, push toggle
│   │   └── profile/                  # Settings, placements, data export, account deletion
│   ├── lib/
│   │   ├── supabase.ts               # Typed Supabase client (publishable/anon key ONLY)
│   │   ├── db.ts                     # Dexie.js IndexedDB schema & sign-out wipe helper
│   │   ├── sync.ts                   # Offline outbox sync manager & retry backoff
│   │   └── image-compress.ts         # Client-side WebP/JPEG compression (≤ 2 MB)
│   └── styles/
│       └── tokens.css                # Warm light + charcoal dark CSS custom properties
├── supabase/
│   ├── config.toml                   # Local Supabase CLI config
│   ├── migrations/                   # Versioned SQL migrations (created from M1 onward)
│   ├── functions/
│   │   ├── _shared/                  # Auth verifier, CORS, rate-limiter, domain import bridge
│   │   ├── sync-offline-events/
│   │   ├── qr-session-token/
│   │   ├── qr-validate-scan/
│   │   ├── supervisor-review-action/
│   │   ├── org-membership-actions/
│   │   ├── public-verify-link/
│   │   └── delete-account/
│   └── tests/                        # Automated RLS negative security tests
├── tests/
│   ├── unit/                         # Vitest tests for shared/domain + offline sync
│   ├── component/                    # React Testing Library UI tests
│   └── e2e/                          # Playwright mobile/desktop & offline PWA tests
├── public/                           # PWA icons, maskable icons, offline fallback assets
├── vercel.json                       # SPA rewrites + strict CSP & security headers
└── MASTER_PROMPT_V2.md               # Upgraded Master Project Prompt
```

> **Deno/Vite Shared Domain Parity Rule:** `shared/domain/` MUST have zero Node-specific or DOM-specific imports (only pure ES/TypeScript + `zod` pinned consistently). Edge Functions import via `supabase/functions/deno.json` import map or a CI-checked sync script so client and server calculations can never diverge.

---

## 4. State Management & Data Flow Strategy

1. **Server State (`TanStack Query`):**
   - Keys strictly namespaced by `[userId, placementId, resource, ...params]` so switching placements or accounts never flashes stale data.
   - `queryClient.clear()` runs synchronously during sign-out alongside `dexie.deleteUserCache()`.
2. **Offline Durable State (`Dexie.js`):**
   - Persists `pending_events`, `pending_journal_drafts`, and a lightweight read-only snapshot of active placement/schedule/recent events so the Home Dashboard and Attendance Calendar open immediately offline.
   - **Never** relies on Workbox HTTP caching for authenticated Supabase JSON responses (eliminating cross-user cache leaks on shared devices).
3. **Code-Splitting & Bundle Discipline:**
   - Heavy libraries (`jsPDF` + `jspdf-autotable`, `exceljs`, `recharts`, `@zxing/browser`) are dynamically imported (`React.lazy` / `await import(...)`) only when the user opens Reports, Analytics, or QR Scanner — keeping the mobile Home & Attendance initial load fast (`< 220 KB` gzipped).
4. **Realtime Discipline:**
   - Supabase Realtime is **NOT** enabled by default in MVP (avoids unnecessary websocket connections and free-tier quotas).
   - Where live updates help in M7–M8 (e.g., supervisor approval badge or notification bell), standard TanStack Query `refetchOnWindowFocus` + targeted invalidation suffices; Realtime is reserved strictly if an Org Kiosk live scan feed is later requested.
5. **Notification Tiers:**
   - **Tier 1 (M2–M6 Baseline):** Database-persisted `notifications` inbox (with `create_self_reminder_notification` RPC) + local client-side shift/missing-punch/journal checks when the app opens or resumes.
   - **Tier 2 (M9 Opt-In Event-Driven Web Push):** Web Push (`push_subscriptions` + VAPID delivery dispatched inside `_shared/web-push.ts` from `supervisor-review-action` and `org-membership-actions`) strictly for **event-driven alerts** (approvals, flagged days, correction decisions, org invites) — **zero background cron scheduler in V1** (detects iOS Safari non-standalone mode and explains *"Install to Home Screen to enable push alerts"*). Cron-scheduled background clock reminders are cleanly deferred to Post-V1.
