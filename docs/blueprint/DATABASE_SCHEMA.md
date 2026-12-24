# OJT Flow — Database Schema Specification

> **Blueprint Notice:** This document specifies the PostgreSQL 15+ schema for OJT Flow. **No production SQL migrations are generated or applied during the blueprint phase.** All migrations will be authored via `supabase migration new` starting in M1.

---

## 1. Schema Conventions & Standards

- **Primary Keys:** `uuid DEFAULT gen_random_uuid() PRIMARY KEY` on all entities (safe for offline client-side idempotency keys and immune to sequential ID enumeration).
- **Timestamps:** Always `timestamptz` (UTC stored; converted to placement IANA timezone like `Asia/Manila` in domain/presentation layers). Never store wall-clock timestamps without timezone.
- **Enums:** Prefer `text` + explicit `CHECK (col IN (...))` constraints over rigid PostgreSQL `CREATE TYPE ... AS ENUM` so future values evolve cleanly in migrations without `ALTER TYPE` lock hazards.
- **Calculated Totals:** **Never stored as authoritative columns.** Total rendered hours, approved hours, late minutes, and completion percentages are deterministically derived from immutable `attendance_events` + `attendance_adjustments` + `work_schedules` + `supervisor_approvals`.
- **Immutability Triggers:** Append-only tables (`attendance_events`, `attendance_adjustments`, `supervisor_approvals`, `audit_logs`) carry `BEFORE UPDATE OR DELETE` PostgreSQL triggers that reject arbitrary mutations (allowing `DELETE` strictly inside a transaction with `SET LOCAL app.allow_erasure = 'true'`, set only by server-side `delete-account` or `delete-personal-placement` Edge Functions/RPCs, deleting `attendance_adjustments` before `attendance_events` to respect FK order).
- **Schemas:**
  - `public` — Exposed via Supabase Data API (PostgREST) with **RLS enabled & forced** on every table.
  - `private` — **NOT exposed** to PostgREST (`db-schemas` exposes only `public`). Holds `SECURITY DEFINER` RLS helper functions (`GRANT USAGE ON SCHEMA private TO authenticated` so Postgres can evaluate RLS predicates, while PostgREST cannot call them via HTTP RPC).
  - `app_secrets` — **NOT exposed** to PostgREST and **ZERO grants** to `PUBLIC`, `anon`, or `authenticated` (`service_role` ONLY). Holds `app_secrets.qr_session_secrets`.

---

## 2. Detailed Table Definitions

### 2.1 `public.profiles`
Created automatically on signup via `auth.users` trigger (`handle_new_user`) with `id = NEW.id` and `auth_user_id = NEW.id`. Keeping `id` decoupled from `ON DELETE CASCADE` while putting `ON DELETE SET NULL` on `auth_user_id` lets active RLS checks stay 100% fast (`(select auth.uid()) = user_id`) **and** lets `delete-account` delete the `auth.users` identity while keeping a PII-scrubbed tombstone row intact for org-verified compliance records without triggering FK cascade failures.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK (initialized to `auth.users.id`, **NO** `ON DELETE CASCADE`) | Stable owner ID across active & tombstoned lifecycles |
| `auth_user_id` | `uuid` | NULL UNIQUE FK `auth.users(id)` ON DELETE SET NULL | Set to `NULL` when `auth.users` is deleted during tombstoning |
| `full_name` | `text` | NOT NULL, CHECK `char_length(trim(full_name)) >= 1` | Scrubbed to `'Deleted Intern'` if anonymized |
| `email` | `text` | NOT NULL | Synced from auth email |
| `avatar_url` | `text` | NULL | Optional avatar path |
| `timezone` | `text` | NOT NULL DEFAULT `'Asia/Manila'` | User default IANA timezone |
| `theme_preference` | `text` | NOT NULL DEFAULT `'system'` CHECK IN (`'light'`, `'dark'`, `'system'`) | Persisted UI theme |
| `school_name` | `text` | NULL | Optional for DTR header |
| `course_program` | `text` | NULL | Optional (e.g., BS Computer Science) |
| `student_id_number` | `text` | NULL | Optional for school DTR templates |
| `notification_prefs` | `jsonb` | NOT NULL DEFAULT `'{}'::jsonb` | Reminder toggles & times |
| `privacy_accepted_at` | `timestamptz` | NULL | Consent timestamp (RA 10173 record) |
| `deleted_at` | `timestamptz` | NULL | Non-null only for tombstoned org-audit accounts |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` | Auto-updated via trigger |

### 2.2 `public.organizations`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `name` | `text` | NOT NULL | Company / host organization name |
| `slug` | `text` | NOT NULL UNIQUE | URL-safe lowercase identifier |
| `industry` | `text` | NULL | Optional |
| `address` | `text` | NULL | Printed on org DTR templates |
| `default_timezone` | `text` | NOT NULL DEFAULT `'Asia/Manila'` | |
| `settings` | `jsonb` | NOT NULL DEFAULT `'{"review_cadence":"weekly","qr_rotation_seconds":45,"allow_supervisor_qr":true,"retention_days":365,"default_schedule":{"work_days":[1,2,3,4,5],"scheduled_start_time":"08:00:00","scheduled_end_time":"17:00:00","is_overnight":false,"break_policy":"auto_deduct_fallback","default_break_minutes":60,"auto_break_threshold_minutes":300,"late_grace_minutes":0,"count_overtime":false,"max_creditable_minutes_per_day":480,"rounding_minutes":1}}'::jsonb` | Org-level policy & default schedule template (Zod-validated) |
| `created_by` | `uuid` | NOT NULL FK `profiles(id)` | Initial Org Admin |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

### 2.3 `public.organization_members`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `organization_id` | `uuid` | NOT NULL FK `organizations(id)` ON DELETE CASCADE | |
| `user_id` | `uuid` | NOT NULL FK `profiles(id)` ON DELETE RESTRICT | |
| `role` | `text` | NOT NULL CHECK IN (`'org_admin'`, `'supervisor'`, `'intern'`) | Scoped to this org only |
| `status` | `text` | NOT NULL DEFAULT `'active'` CHECK IN (`'active'`, `'left'`, `'removed'`) | |
| `joined_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `left_at` | `timestamptz` | NULL | Freeze point for org visibility |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| **Constraint** | | Partial `UNIQUE (organization_id, user_id) WHERE status = 'active'` | Preserves prior `left_at` history if an intern later re-joins the same org |

### 2.4 `public.organization_invitations`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `organization_id` | `uuid` | NOT NULL FK `organizations(id)` ON DELETE CASCADE | |
| `email` | `text` | NULL | Optional normalized email hint (M7 uses copyable single-use `/invite/:token` links without blocking mismatched personal/company emails; M10 adds optional automated email delivery) |
| `invited_role` | `text` | NOT NULL CHECK IN (`'org_admin'`, `'supervisor'`, `'intern'`) | |
| `token_hash` | `text` | NOT NULL UNIQUE | SHA-256 hash of single-use invite token |
| `invited_by` | `uuid` | NOT NULL FK `profiles(id)` | |
| `status` | `text` | NOT NULL DEFAULT `'pending'` CHECK IN (`'pending'`, `'accepted'`, `'revoked'`, `'expired'`) | |
| `expires_at` | `timestamptz` | NOT NULL | Default 7 days |
| `accepted_at` | `timestamptz` | NULL | |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

### 2.5 `public.ojt_placements`
Supports multiple placements per user. `organization_id IS NULL` = standalone **Personal Mode**.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `user_id` | `uuid` | NOT NULL FK `profiles(id)` ON DELETE CASCADE | Owner intern |
| `organization_id` | `uuid` | NULL FK `organizations(id)` ON DELETE SET NULL | NULL = Personal Mode |
| `linked_to_org_at` | `timestamptz` | NULL | Timestamp when Personal placement linked to Org (events prior are `pre_org_self_logged`) |
| `org_detached_at` | `timestamptz` | NULL | Set when intern leaves/is removed from Org; freezes placement as read-only & caps Org audit window |
| `title` | `text` | NOT NULL DEFAULT `'OJT Intern'` | Role/position title |
| `company_name` | `text` | NOT NULL | Host company display name |
| `company_address` | `text` | NULL | For DTR headers |
| `department` | `text` | NULL | Optional |
| `supervisor_name` | `text` | NULL | Free-text contact for Personal Mode DTR |
| `supervisor_email` | `text` | NULL | Optional contact |
| `supervisor_title` | `text` | NULL | Printed beneath signature line |
| `required_hours` | `numeric(6,2)` | NOT NULL CHECK (`required_hours > 0 AND required_hours <= 5000`) | Configurable (e.g., 486, 500, 600) |
| `start_date` | `date` | NOT NULL | Internship start date |
| `expected_end_date` | `date` | NULL, CHECK (`expected_end_date IS NULL OR expected_end_date >= start_date`) | |
| `timezone` | `text` | NOT NULL DEFAULT `'Asia/Manila'` | Placement IANA timezone |
| `include_pre_org_in_approved` | `boolean` | NOT NULL DEFAULT `false` | Optional org rule for pre-link hours |
| `status` | `text` | NOT NULL DEFAULT `'active'` CHECK IN (`'active'`, `'completed'`, `'archived'`) | Set to `'archived'` + `org_detached_at = now()` on org exit |
| `is_primary` | `boolean` | NOT NULL DEFAULT `false` | Default dashboard placement |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| **Constraint** | | Partial `UNIQUE (user_id, organization_id) WHERE organization_id IS NOT NULL AND status = 'active'` | Prevents ambiguous multiple active placements inside the same organization |

### 2.6 `public.work_schedules`
Effective-dated schedule rules per placement so changing a schedule mid-internship does **not** retroactively distort past days.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `placement_id` | `uuid` | NOT NULL FK `ojt_placements(id)` ON DELETE CASCADE | |
| `effective_from` | `date` | NOT NULL | Inclusive start date |
| `effective_to` | `date` | NULL, CHECK (`effective_to IS NULL OR effective_to >= effective_from`) | NULL = currently active |
| `work_days` | `smallint[]` | NOT NULL DEFAULT `'{1,2,3,4,5}'` | ISO/JS weekday ints `0=Sun..6=Sat` |
| `scheduled_start_time` | `time` | NOT NULL DEFAULT `'08:00:00'` | Local placement time |
| `scheduled_end_time` | `time` | NOT NULL DEFAULT `'17:00:00'` | Local placement time |
| `is_overnight` | `boolean` | NOT NULL DEFAULT `false` | True when end time is next calendar day |
| `break_policy` | `text` | NOT NULL DEFAULT `'auto_deduct_fallback'` CHECK IN (`'auto_deduct_fallback'`, `'explicit_only'`, `'fixed_always'`) | Configurable break rule |
| `default_break_minutes` | `int` | NOT NULL DEFAULT `60` CHECK (`default_break_minutes >= 0 AND default_break_minutes <= 240`) | |
| `auto_break_threshold_minutes` | `int` | NOT NULL DEFAULT `300` CHECK (`auto_break_threshold_minutes >= 0`) | Deduct break when raw shift > 5h |
| `late_grace_minutes` | `int` | NOT NULL DEFAULT `0` CHECK (`late_grace_minutes >= 0 AND late_grace_minutes <= 120`) | |
| `count_overtime` | `boolean` | NOT NULL DEFAULT `false` | Opt-in OT crediting |
| `max_creditable_minutes_per_day` | `int` | NULL, CHECK (`max_creditable_minutes_per_day IS NULL OR max_creditable_minutes_per_day > 0`) | Optional daily cap (e.g., 480) |
| `rounding_minutes` | `int` | NOT NULL DEFAULT `1` CHECK (`rounding_minutes IN (1, 5, 10, 15)`) | Default 1 = minute-exact |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

### 2.7 `public.attendance_events` (**APPEND-ONLY / IMMUTABLE**)
The authoritative raw punch ledger. Never edited after insertion.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `client_event_id` | `uuid` | NOT NULL UNIQUE | Client-generated UUID for offline idempotency |
| `placement_id` | `uuid` | NOT NULL FK `ojt_placements(id)` ON DELETE CASCADE | |
| `user_id` | `uuid` | NOT NULL FK `profiles(id)` ON DELETE RESTRICT | Denormalized for fast RLS |
| `organization_id` | `uuid` | NULL FK `organizations(id)` ON DELETE SET NULL | Snapshot of org at capture time |
| `event_type` | `text` | NOT NULL CHECK IN (`'time_in'`, `'break_in'`, `'break_out'`, `'time_out'`) | |
| `capture_method` | `text` | NOT NULL CHECK IN (`'manual'`, `'qr_kiosk'`, `'qr_window'`, `'offline_manual'`) | |
| `client_recorded_at` | `timestamptz` | NOT NULL | Device timestamp when user tapped (authoritative ONLY when `is_offline_captured = true`) |
| `server_received_at` | `timestamptz` | NOT NULL DEFAULT `now()` | Server authoritative receipt time (authoritative for all online punches!) |
| `captured_local_date` | `date` | NOT NULL | Local calendar date of effective timestamp — **range-query index ONLY**; `calculator.ts` always fetches `[start - 1d, end + 1d]` and dynamically anchors overnight sessions to paired `time_in`! |
| `is_offline_captured` | `boolean` | NOT NULL DEFAULT `false` | True if queued offline |
| `sync_drift_seconds` | `int` | NOT NULL DEFAULT `0` | `EXTRACT(EPOCH FROM server_received_at - client_recorded_at)::int` |
| `anomaly_flags` | `text[]` | NOT NULL DEFAULT `'{}'` | Values: `sequence_conflict`, `delayed_sync`, `clock_skew`, `duplicate_cooldown`, `missing_prior_out`, `excessive_duration` |
| `qr_session_id` | `uuid` | NULL FK `qr_sessions(id)` ON DELETE SET NULL | Set only on server-verified QR punch |
| `notes` | `text` | NULL | Optional short note at punch time |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

### 2.8 `public.attendance_adjustments` (**APPEND-ONLY / IMMUTABLE**)
Audited corrections layered on top of immutable raw events.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `placement_id` | `uuid` | NOT NULL FK `ojt_placements(id)` ON DELETE CASCADE | |
| `user_id` | `uuid` | NOT NULL FK `profiles(id)` ON DELETE RESTRICT | Intern owning the record |
| `business_date` | `date` | NOT NULL | Affected workday |
| `target_event_id` | `uuid` | NULL FK `attendance_events(id)` ON DELETE RESTRICT | Null for `add_missing_event` / `override_break_minutes` |
| `correction_request_id` | `uuid` | NULL FK `correction_requests(id)` ON DELETE SET NULL | Required when `actor_role != 'intern_self'` |
| `adjustment_type` | `text` | NOT NULL CHECK IN (`'add_missing_event'`, `'override_timestamp'`, `'void_duplicate_event'`, `'override_break_minutes'`) | Every hour adjustment ties cleanly to a concrete event or break override |
| `effective_event_type` | `text` | NULL CHECK (`effective_event_type IS NULL OR effective_event_type IN ('time_in','break_in','break_out','time_out')`) | Used by `add_missing_event` |
| `adjusted_timestamp` | `timestamptz` | NULL | Effective timestamp for add/override |
| `minutes_delta` | `int` | NULL | Override break duration in minutes (`override_break_minutes`, `>= 0`) |
| `reason` | `text` | NOT NULL CHECK (`char_length(trim(reason)) >= 10`) | Mandatory audit explanation |
| `applied_by` | `uuid` | NOT NULL FK `profiles(id)` | Who executed the adjustment |
| `actor_role` | `text` | NOT NULL CHECK IN (`'intern_self'`, `'supervisor'`, `'org_admin'`) | `'intern_self'` allowed ONLY when placement `organization_id IS NULL` |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

### 2.9 `public.correction_requests`
Org-mode formal correction workflow.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `placement_id` | `uuid` | NOT NULL FK `ojt_placements(id)` ON DELETE CASCADE | |
| `user_id` | `uuid` | NOT NULL FK `profiles(id)` ON DELETE RESTRICT | Requesting intern |
| `organization_id` | `uuid` | NOT NULL FK `organizations(id)` ON DELETE CASCADE | Org-mode only |
| `business_date` | `date` | NOT NULL | |
| `target_event_id` | `uuid` | NULL FK `attendance_events(id)` | |
| `requested_type` | `text` | NOT NULL CHECK IN (`'add_missing_event'`, `'override_timestamp'`, `'void_duplicate_event'`, `'override_break_minutes'`) | |
| `requested_payload` | `jsonb` | NOT NULL | Validated by Zod (`effective_event_type`, `adjusted_timestamp`, `minutes_delta`) |
| `reason` | `text` | NOT NULL CHECK (`char_length(trim(reason)) >= 10`) | |
| `status` | `text` | NOT NULL DEFAULT `'pending'` CHECK IN (`'pending'`, `'approved'`, `'rejected'`, `'withdrawn'`) | |
| `reviewed_by` | `uuid` | NULL FK `profiles(id)` | Supervisor / Org Admin |
| `review_comment` | `text` | NULL | Mandatory on `'rejected'` |
| `reviewed_at` | `timestamptz` | NULL | |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

### 2.10 `public.qr_sessions` & `app_secrets.qr_session_secrets`
| Column (`public.qr_sessions`) | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `organization_id` | `uuid` | NOT NULL FK `organizations(id)` ON DELETE CASCADE | |
| `created_by` | `uuid` | NOT NULL FK `profiles(id)` | Org Admin or authorized Supervisor (`allow_supervisor_qr = true`) |
| `label` | `text` | NOT NULL | e.g., `"Main Lobby Tablet"` |
| `mode` | `text` | NOT NULL DEFAULT `'rotating_kiosk'` CHECK IN (`'rotating_kiosk'`, `'shift_window'`) | |
| `rotation_seconds` | `int` | NOT NULL DEFAULT `45` CHECK (`rotation_seconds BETWEEN 30 AND 1800`) | Used for `rotating_kiosk` (30–60s); `shift_window` pins `window_slot = 0` and validates strictly against `starts_at..expires_at` |
| `allowed_actions` | `text[]` | NOT NULL DEFAULT `'{time_in,break_in,break_out,time_out}'` | |
| `starts_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |
| `expires_at` | `timestamptz` | NOT NULL, CHECK (`expires_at > starts_at`) | |
| `is_active` | `boolean` | NOT NULL DEFAULT `true` | |
| `revoked_at` | `timestamptz` | NULL | |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

**`app_secrets.qr_session_secrets`** (isolated non-exposed schema with **ZERO** grants to `PUBLIC`, `anon`, or `authenticated` — `service_role` ONLY):
- `qr_session_id uuid PRIMARY KEY REFERENCES public.qr_sessions(id) ON DELETE CASCADE`
- `hmac_secret bytea NOT NULL` (32 cryptographically random bytes generated in Edge Function)
- `created_at timestamptz NOT NULL DEFAULT now()`

### 2.11 `public.qr_scan_attempts`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` | |
| `qr_session_id` | `uuid` | NULL FK `qr_sessions(id)` ON DELETE SET NULL | Null if unknown/forged session ID |
| `organization_id` | `uuid` | NULL FK `organizations(id)` ON DELETE SET NULL | |
| `user_id` | `uuid` | NOT NULL FK `profiles(id)` ON DELETE CASCADE | Scanning authenticated user |
| `placement_id` | `uuid` | NULL FK `ojt_placements(id)` ON DELETE SET NULL | |
| `window_slot` | `bigint` | NULL | `floor(epoch / rotation_seconds)` for `rotating_kiosk`; `0` for `shift_window` |
| `nonce_hash` | `text` | NOT NULL | SHA-256 of presented QR payload |
| `resolved_action` | `text` | NULL CHECK (`resolved_action IS NULL OR resolved_action IN ('time_in','break_in','break_out','time_out')`) | |
| `outcome` | `text` | NOT NULL CHECK IN (`'preview'`, `'accepted'`, `'expired'`, `'invalid_signature'`, `'replay_blocked'`, `'not_member'`, `'no_active_placement'`, `'rate_limited'`, `'invalid_sequence'`, `'session_revoked'`) | `'preview'` logged too so previews are rate-limited! |
| `attendance_event_id` | `uuid` | NULL FK `attendance_events(id)` ON DELETE SET NULL | Linked when `outcome = 'accepted'` |
| `ip_hash` | `text` | NULL | Salted hash for rate-limiting audit (no raw IP PII) |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` | |

### 2.12 `public.supervisor_assignments` & `public.supervisor_approvals`
**`supervisor_assignments`:**
- `id uuid PK`, `organization_id uuid NOT NULL FK organizations`, `supervisor_user_id uuid NOT NULL FK profiles`, `placement_id uuid NOT NULL FK ojt_placements`, `intern_user_id uuid NOT NULL FK profiles`, `assigned_by uuid NOT NULL FK profiles`, `is_primary boolean NOT NULL DEFAULT false` (partial unique `(placement_id) WHERE is_primary = true AND is_active = true` — deterministic DTR signature block source when multiple supervisors are active!), `is_active boolean NOT NULL DEFAULT true`, `assigned_at timestamptz NOT NULL DEFAULT now()`, `unassigned_at timestamptz NULL`.

**`supervisor_approvals` (APPEND-ONLY):**
- `id uuid PK`, `organization_id uuid NOT NULL FK organizations`, `placement_id uuid NOT NULL FK ojt_placements`, `intern_user_id uuid NOT NULL FK profiles`, `supervisor_user_id uuid NOT NULL FK profiles`, `scope_type text NOT NULL CHECK IN ('day','week')`, `period_start date NOT NULL`, `period_end date NOT NULL CHECK (period_end >= period_start)`, `decision text NOT NULL CHECK IN ('approved','flagged')`, `comment text NULL` (CHECK mandatory when `decision = 'flagged'`), `snapshot_minutes int NOT NULL CHECK (snapshot_minutes >= 0)`, `created_at timestamptz NOT NULL DEFAULT now()`.

### 2.13 `public.daily_accomplishments`, `accomplishment_attachments` & `accomplishment_comments`
**`daily_accomplishments`:**
- `id uuid PK`, `client_entry_id uuid NOT NULL UNIQUE`, `placement_id uuid NOT NULL FK ojt_placements ON DELETE CASCADE`, `user_id uuid NOT NULL FK profiles ON DELETE CASCADE`, `entry_date date NOT NULL`, `tasks_performed text NOT NULL DEFAULT ''`, `projects_handled text[] NOT NULL DEFAULT '{}'`, `skills_learned text[] NOT NULL DEFAULT '{}'`, `technologies_used text[] NOT NULL DEFAULT '{}'`, `problems_encountered text NOT NULL DEFAULT ''`, `solutions_taken text NOT NULL DEFAULT ''`, `daily_reflections text NOT NULL DEFAULT ''`, `visibility text NOT NULL DEFAULT 'private' CHECK IN ('private','shareable')` *(enabled in both Personal Mode for `/verify/:token` opt-in and Org Mode for assigned supervisors!)*, `shared_at timestamptz NULL`, `version int NOT NULL DEFAULT 1`, `created_at timestamptz`, `updated_at timestamptz`.
- **Constraints & Triggers:** `UNIQUE (placement_id, entry_date)` + `BEFORE UPDATE` optimistic concurrency trigger rejecting any update where `NEW.version != OLD.version + 1` (raises `'version_conflict'` for offline multi-device merge protection!).

**`accomplishment_attachments`:**
- `id uuid PK`, `accomplishment_id uuid NOT NULL FK daily_accomplishments ON DELETE CASCADE`, `user_id uuid NOT NULL FK profiles ON DELETE CASCADE`, `storage_bucket text NOT NULL DEFAULT 'ojt-attachments'`, `storage_path text NOT NULL UNIQUE`, `file_name text NOT NULL`, `mime_type text NOT NULL CHECK IN ('image/webp','image/jpeg','image/png','application/pdf')`, `file_size_bytes int NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 2097152)`, `created_at timestamptz`.
- Trigger enforces **max 3 attachments per `accomplishment_id`**.

**`accomplishment_comments`:**
- `id uuid PK`, `accomplishment_id uuid NOT NULL FK daily_accomplishments ON DELETE CASCADE`, `author_id uuid NOT NULL FK profiles ON DELETE CASCADE`, `body text NOT NULL CHECK (char_length(trim(body)) >= 1)`, `created_at timestamptz`, `updated_at timestamptz`.

### 2.14 Supporting Tables (`holidays`, `notifications`, `push_subscriptions`, `report_templates`, `verification_share_links`, `audit_logs`)
- **`holidays`:** `id uuid PK`, `organization_id uuid NULL FK`, `placement_id uuid NULL FK`, `holiday_date date NOT NULL`, `name text NOT NULL`, `holiday_type text CHECK IN ('regular','special_non_working','company','school')`, `country_code text NOT NULL DEFAULT 'PH'`, `created_at timestamptz`. (Both `organization_id` and `placement_id` NULL = seeded PH national holiday.)
- **`notifications`:** `id uuid PK`, `user_id uuid NOT NULL FK profiles ON DELETE CASCADE`, `organization_id uuid NULL FK`, `type text NOT NULL`, `title text NOT NULL`, `body text NOT NULL`, `action_url text NULL`, `metadata jsonb NOT NULL DEFAULT '{}'`, `read_at timestamptz NULL`, `created_at timestamptz`.
- **`push_subscriptions`:** `id uuid PK`, `user_id uuid NOT NULL FK profiles ON DELETE CASCADE`, `endpoint text NOT NULL UNIQUE`, `p256dh text NOT NULL`, `auth text NOT NULL`, `user_agent text NULL`, `is_active boolean NOT NULL DEFAULT true`, `created_at timestamptz`, `last_used_at timestamptz NULL`.
- **`report_templates`:** `id uuid PK`, `owner_user_id uuid NULL FK profiles ON DELETE CASCADE`, `organization_id uuid NULL FK organizations ON DELETE CASCADE`, `is_system_default boolean NOT NULL DEFAULT false`, `name text NOT NULL`, `report_type text NOT NULL CHECK IN ('dtr_csc48','dtr_standard','weekly_accomplishment','monthly_summary')`, `config jsonb NOT NULL DEFAULT '{}'`, `created_at timestamptz`, `updated_at timestamptz`.
- **`verification_share_links` (M9/M10):** `id uuid PK`, `placement_id uuid NOT NULL FK ojt_placements ON DELETE CASCADE`, `user_id uuid NOT NULL FK profiles ON DELETE CASCADE`, `token_hash text NOT NULL UNIQUE`, `label text NOT NULL`, `period_start date NOT NULL`, `period_end date NOT NULL CHECK (period_end >= period_start)`, `include_shared_journal boolean NOT NULL DEFAULT false`, `expires_at timestamptz NOT NULL`, `revoked_at timestamptz NULL`, `view_count int NOT NULL DEFAULT 0`, `created_at timestamptz`.
- **`audit_logs` (APPEND-ONLY):** `id uuid PK`, `actor_user_id uuid NULL FK profiles ON DELETE SET NULL`, `actor_label text NOT NULL`, `organization_id uuid NULL FK organizations ON DELETE SET NULL`, `placement_id uuid NULL FK ojt_placements ON DELETE SET NULL`, `entity_type text NOT NULL`, `entity_id uuid NULL`, `action text NOT NULL`, `before_state jsonb NULL`, `after_state jsonb NULL`, `metadata jsonb NOT NULL DEFAULT '{}'`, `created_at timestamptz NOT NULL DEFAULT now()`.

---

## 3. Indexing Strategy (Aligned with RLS & Query Patterns)

Every foreign key and RLS predicate column receives an explicit index (preventing sequential scans under RLS):

| Table | Index Definition | Purpose |
|---|---|---|
| `ojt_placements` | `(user_id, status)` + partial unique `(user_id) WHERE is_primary = true` + partial unique `(user_id, organization_id) WHERE organization_id IS NOT NULL AND status = 'active'` | Fast owner dashboard lookup, single primary placement & single active placement per org |
| `ojt_placements` | `(organization_id) WHERE organization_id IS NOT NULL` | Org roster & RLS tenant lookup |
| `organization_members` | Partial UNIQUE `(organization_id, user_id) WHERE status = 'active'` + `(user_id, status)` | Active membership enforcement while preserving re-join history |
| `work_schedules` | `(placement_id, effective_from DESC)` | Resolve active schedule for any `business_date` |
| `attendance_events` | `(placement_id, captured_local_date DESC, server_received_at ASC)` | Primary daily timeline, calendar, DTR & Org pre-link/post-link queries (queried via `[start-1d, end+1d]`) |
| `attendance_events` | `(user_id, server_received_at DESC)` | Owner RLS & recent activity lookup |
| `attendance_adjustments` | `(placement_id, business_date, created_at ASC)` | Replay adjustments cleanly over raw events |
| `correction_requests` | `(organization_id, status, created_at DESC)` + `(placement_id, status)` | Supervisor pending inbox & intern request list |
| `qr_scan_attempts` | **Partial UNIQUE** `(qr_session_id, placement_id, window_slot, resolved_action) WHERE outcome = 'accepted' AND window_slot > 0` | Atomic DB replay lock for `rotating_kiosk` without blocking multi-session punches inside a `shift_window` (`window_slot = 0`) |
| `qr_scan_attempts` | `(user_id, created_at DESC)` | Per-user sliding-window rate limiting (`20 attempts / 60s` covering preview+commit) |
| `supervisor_assignments` | **Partial UNIQUE** `(supervisor_user_id, placement_id) WHERE is_active = true` + **Partial UNIQUE** `(placement_id) WHERE is_primary = true AND is_active = true` | Fast `private.is_assigned_supervisor()` check + deterministic primary supervisor for DTR signature blocks |
| `supervisor_approvals` | `(placement_id, period_start, period_end, created_at DESC)` | Latest approval decision per day/week |
| `daily_accomplishments` | `(placement_id, entry_date DESC)` + `(user_id, entry_date DESC)` | Journal timeline & search |
| `notifications` | `(user_id, created_at DESC)` + partial `(user_id) WHERE read_at IS NULL` | Instant unread badge count |
| `audit_logs` | `(placement_id, created_at DESC)` + `(organization_id, created_at DESC) WHERE organization_id IS NOT NULL` | Audit timeline drawer & org compliance review (including pre-link placement audits) |

---

## 4. Migration Organization Plan (Complete Foundation in M1 — Zero Forward-FK Churn)

To prevent forward foreign-key dependency errors (`organizations`, `qr_sessions`, `supervisor_assignments`, `correction_requests`) and avoid rewriting RLS policies in M7–M8, **the complete 22-table + `private` + `app_secrets` schema and all RLS policies/triggers are created and tested cleanly in M1** (matching `PRODUCT_REQUIREMENTS.md` §2), while UI screens and Edge Functions roll out incrementally across M1–M10. Migrations are created via `supabase migration new <name>` and verified with `supabase db advisors`:

1. `001_schemas_profiles_and_triggers.sql` — `private` & `app_secrets` schemas, `profiles` (with nullable `auth_user_id`), `handle_new_user`, immutability & column-guard trigger helpers.
2. `002_organizations_placements_and_schedules.sql` — `organizations`, `organization_members`, `organization_invitations`, `ojt_placements`, `work_schedules`, `holidays`, `supervisor_assignments`.
3. `003_attendance_qr_and_verification.sql` — `qr_sessions`, `app_secrets.qr_session_secrets`, `attendance_events`, `correction_requests`, `attendance_adjustments`, `qr_scan_attempts`, `supervisor_approvals`, `audit_logs`.
4. `004_journal_storage_reports_and_links.sql` — `daily_accomplishments`, `accomplishment_attachments`, `accomplishment_comments`, `report_templates`, `notifications`, `push_subscriptions`, `verification_share_links`, `ojt-attachments` private Storage bucket.
5. `005_rls_helpers_policies_and_guards.sql` — `private.*` RLS helpers (`GRANT USAGE ON SCHEMA private TO authenticated`), Forced RLS on all 22 `public` tables, Storage RLS policies, column-guard `BEFORE UPDATE` triggers, `get_peer_profiles` & `create_self_reminder_notification` RPCs, and `security_invoker = true` views.
6. `006_seed_ph_holidays_and_report_templates.sql` — Seeded Philippine regular/special non-working holidays and default DTR/Accomplishment `report_templates`.
