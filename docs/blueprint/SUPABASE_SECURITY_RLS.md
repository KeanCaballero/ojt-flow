# OJT Flow — Supabase Security, RLS & Threat Model

## 1. Non-Negotiable Security Principles

1. **RLS Enabled & Forced Everywhere:** Every table in `public` executes `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` and `ALTER TABLE ... FORCE ROW LEVEL SECURITY;`. Zero `anon` table access on user/org tables.
2. **Performance-Optimized Auth Checks:** Every policy wraps `auth.uid()` inside `(select auth.uid())` so PostgreSQL caches the value once per statement instead of calling it per row.
3. **Never Use Deprecated `auth.role()`:** Always target roles explicitly via `TO authenticated` combined with an ownership/membership predicate in `USING`. Never write a bare `TO authenticated USING (true)` policy (prevents BOLA/IDOR).
4. **Prevent Ownership & Column Tampering:** Every `UPDATE` policy includes **both** `USING` and `WITH CHECK` alongside a matching `SELECT` policy. Because PostgreSQL RLS evaluates `OLD` (`USING`) and `NEW` (`WITH CHECK`) independently and **cannot compare `OLD.col` vs `NEW.col`**, every table with restricted mutable columns (`ojt_placements`, `notifications`, `correction_requests`, `qr_sessions`, `verification_share_links`, `profiles`) ALSO enforces a **`BEFORE UPDATE` column-guard trigger** rejecting unauthorized column mutations (unless executing inside a trusted Edge Function transaction setting `SET LOCAL app.trusted_mutation = 'true'`).
5. **Never Trust `user_metadata`:** `raw_user_meta_data` is user-editable and is NEVER read in RLS policies or Edge Function authorization checks. Only database membership tables (`organization_members`, `supervisor_assignments`) and server-controlled `raw_app_meta_data` (future Platform Admin) authorize actions.
6. **Views Never Bypass RLS:** Any SQL view created in `public` MUST use `CREATE VIEW ... WITH (security_invoker = true)`.
7. **Zero Secrets in Frontend & Isolated `app_secrets` Schema:** Frontend uses ONLY `VITE_SUPABASE_URL` and the publishable (`anon`) key. `SUPABASE_SERVICE_ROLE_KEY`, VAPID private keys, and `app_secrets.qr_session_secrets` (in a dedicated `app_secrets` schema with ZERO grants to `PUBLIC`, `anon`, or `authenticated`) exist exclusively for `service_role` inside Supabase Edge Functions.
8. **Session Revocation Awareness:** Deleting or removing a user does not invalidate already-minted JWTs until expiry — keep access token lifetime short (e.g., 15–30 minutes) and revoke refresh tokens via Admin Auth API on account deletion.

---

## 2. Private Schema Helpers (`private`) vs. Secret Schema (`app_secrets`)

- **`private` schema** is excluded from PostgREST exposed schemas (`config.toml` exposes only `public`), so HTTP clients cannot call `/rest/v1/rpc/...` against it. PostgreSQL requires `GRANT USAGE ON SCHEMA private TO authenticated` and `GRANT EXECUTE ON FUNCTION private.<fn> TO authenticated` (revoked from `PUBLIC` and `anon`) so RLS policy expressions evaluated as `authenticated` can call them.
- **`app_secrets` schema** (`app_secrets.qr_session_secrets`) has **ZERO** `USAGE` or table grants to `PUBLIC`, `anon`, or `authenticated` — strictly `service_role` ONLY!

```sql
-- Conceptual Blueprint (not an applied migration yet)
GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE ALL ON SCHEMA app_secrets FROM PUBLIC, anon, authenticated;

-- 1. Check active organization membership (optionally constrained to specific roles)
CREATE FUNCTION private.is_org_member(p_org_id uuid, p_roles text[] DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = p_org_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND (p_roles IS NULL OR m.role = ANY(p_roles))
  );
$$;

-- 2. Check active supervisor assignment to a specific placement
CREATE FUNCTION private.is_assigned_supervisor(p_placement_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.supervisor_assignments sa
    JOIN public.organization_members m
      ON m.organization_id = sa.organization_id
     AND m.user_id = sa.supervisor_user_id
     AND m.status = 'active'
    WHERE sa.placement_id = p_placement_id
      AND sa.supervisor_user_id = (SELECT auth.uid())
      AND sa.is_active = true
  );
$$;

-- 3. Check whether an Org Admin can read/manage a placement belonging to their org
CREATE FUNCTION private.is_org_admin_for_placement(p_placement_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.ojt_placements p
    WHERE p.id = p_placement_id
      AND p.organization_id IS NOT NULL
      AND private.is_org_member(p.organization_id, ARRAY['org_admin'])
  );
$$;

-- 4. Check whether an org permits supervisors to manage QR sessions
CREATE FUNCTION private.can_manage_org_qr(p_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = p_org_id
      AND (
        private.is_org_member(o.id, ARRAY['org_admin'])
        OR (
          private.is_org_member(o.id, ARRAY['supervisor'])
          AND COALESCE((o.settings->>'allow_supervisor_qr')::boolean, false) = true
        )
      )
  );
$$;
```

### Column-Safe Peer Profile RPC (`public.get_peer_profiles`)
Because PostgreSQL RLS cannot mask individual columns per role, `public.profiles` `SELECT` is restricted strictly to **own row ONLY** (`id = (select auth.uid())`). Peer display data is served exclusively through a `SECURITY DEFINER` RPC `public.get_peer_profiles(p_org_id uuid)` that enforces caller membership/assignment and returns **strictly scoped columns**:
- **Intern viewing assigned supervisor:** `{ id, full_name, avatar_url }` ONLY (never `email`, `notification_prefs`, or `privacy_accepted_at`).
- **Assigned Supervisor / Org Admin viewing assigned interns (or Org Admin viewing org roster):** `{ id, full_name, email, avatar_url, school_name, course_program, student_id_number }` (supports DTR generation while NEVER exposing `notification_prefs` or `privacy_accepted_at`).

---

## 3. Complete Table-by-Table RLS Policy Design

| Table | `SELECT` (`TO authenticated`) | `INSERT` (`TO authenticated`) | `UPDATE` (`TO authenticated`) | `DELETE` (`TO authenticated`) |
|---|---|---|---|---|
| `profiles` | **Own row ONLY** (`id = (select auth.uid())`); peer display data strictly via `get_peer_profiles` RPC (prevents column leaks!) | Trigger-only (`handle_new_user`); direct client INSERT denied | Own row ONLY (`USING/WITH CHECK` + `BEFORE UPDATE` trigger blocking changes to `id`, `auth_user_id`, `deleted_at`) | Denied directly (Edge Function `delete-account` only) |
| `organizations` | Active members of org (`private.is_org_member(id)`) | Edge Function `org-membership-actions` (creates org + initial `org_admin` atomically) | Active `org_admin` only (`private.is_org_member(id, ARRAY['org_admin'])`) | Denied directly |
| `organization_members` | Own rows (`user_id = (select auth.uid())`), OR active `org_admin` of `organization_id`, OR active `supervisor` viewing assigned interns in same org | Denied directly (Edge Function `org-membership-actions` only — prevents self-granting `org_admin`!) | Denied directly (Edge Function only — prevents role escalation!) | Denied directly |
| `organization_invitations` | Active `org_admin` of `organization_id` (invitees redeem `/invite/:token` via Edge Function, never listing invites) | Active `org_admin` via Edge Function (generates `token_hash`) | Active `org_admin` revoke only (column-guard trigger allows `status: 'pending' -> 'revoked'` only) | Denied |
| `ojt_placements` | Own (`user_id = (select auth.uid())`), OR `private.is_assigned_supervisor(id)`, OR `private.is_org_admin_for_placement(id)` | Own Personal placement ONLY: `user_id = (select auth.uid()) AND organization_id IS NULL AND linked_to_org_at IS NULL AND org_detached_at IS NULL` | **Owner** (Personal: all non-system fields; Org-linked while active: ONLY `is_primary`, `required_hours`, `expected_end_date`; read-only once `org_detached_at IS NOT NULL`) OR **Org Admin** (Org-linked: ONLY `company_name`, `company_address`, `department`, `timezone`, `include_pre_org_in_approved`, `status`) — strictly enforced by `BEFORE UPDATE` column-guard trigger! System columns (`user_id`, `organization_id`, `linked_to_org_at`, `org_detached_at`) immutable via PostgREST | Denied directly (use `delete-personal-placement` Edge Function/RPC so Storage & FK-ordered `attendance_adjustments -> attendance_events` clean up cleanly; Archive recommended once events exist) |
| `work_schedules` | Owner of parent `ojt_placements`, OR assigned supervisor, OR Org Admin for org-linked placement | Owner (if Personal & active) OR Org Admin (if Org-linked & active) | Same as INSERT (blocked once `org_detached_at IS NOT NULL`) | Same as INSERT |
| `attendance_events` | Own (`user_id = (select auth.uid())`), OR (`private.is_assigned_supervisor(placement_id)` OR `private.is_org_admin_for_placement(placement_id)`) AND `server_received_at <= COALESCE(placement.org_detached_at, 'infinity')` *(includes `pre_org_self_logged` events scoped via `placement_id`!)* | **Edge Function ONLY** (`sync-offline-events` & `qr-validate-scan`) — enforces authoritative `server_received_at`, active placement & active org membership, drift, cooldown, and QR validation! | **DENIED (Immutable + DB trigger)** | **DENIED (Immutable + DB trigger)** |
| `attendance_adjustments` | Same visibility as `attendance_events` | **Personal self-adjustment ONLY** via RLS (`applied_by = (select auth.uid()) AND user_id = (select auth.uid()) AND actor_role = 'intern_self'` AND parent placement `organization_id IS NULL AND status = 'active'`); Org adjustments created **only** by `supervisor-review-action` Edge Function | **DENIED (Immutable + DB trigger)** | **DENIED (Immutable + DB trigger)** |
| `correction_requests` | Own (`user_id = (select auth.uid())`), OR assigned supervisor, OR Org Admin of `organization_id` | Own active Org-linked placement (`user_id = (select auth.uid()) AND status = 'pending'` AND active org member) | Own row ONLY + `BEFORE UPDATE` trigger enforcing `OLD.status = 'pending' AND NEW.status = 'withdrawn'` with zero other column changes; approvals/rejections exclusively via `supervisor-review-action` Edge Function | Denied |
| `qr_sessions` | `private.can_manage_org_qr(organization_id)` *(honors `organizations.settings.allow_supervisor_qr`!)* | Edge Function only (also inserts `app_secrets.qr_session_secrets`) | `private.can_manage_org_qr(organization_id)` + `BEFORE UPDATE` trigger permitting ONLY revoke (`is_active = false`, `revoked_at = now()`) | Denied |
| `app_secrets.qr_session_secrets` | **DENIED to all public/authenticated/anon roles (zero schema grants)** | `service_role` (Edge Function) ONLY | Denied | Cascade on session delete |
| `qr_scan_attempts` | Own attempts (`user_id = (select auth.uid())`), OR assigned supervisor, OR Org Admin of `organization_id` | Edge Function (`qr-validate-scan`) ONLY | **DENIED (Append-only)** | **DENIED** |
| `supervisor_assignments` | `supervisor_user_id = (select auth.uid())`, OR `intern_user_id = (select auth.uid())`, OR active `org_admin` of `organization_id` | Active `org_admin` of `organization_id` only | Active `org_admin` of `organization_id` only | Denied (deactivate via `is_active = false`) |
| `supervisor_approvals` | `intern_user_id = (select auth.uid())`, OR assigned supervisor, OR Org Admin of `organization_id` | **Edge Function (`supervisor-review-action`) ONLY** — prevents forged approvals! | **DENIED (Append-only + DB trigger)** | **DENIED** |
| `daily_accomplishments` | Own (`user_id = (select auth.uid())`), OR assigned supervisor **ONLY IF** `visibility = 'shareable'` | Own active placement (`user_id = (select auth.uid())` AND `placement.org_detached_at IS NULL`) | Own active placement ONLY (`USING/WITH CHECK` + `BEFORE UPDATE` optimistic concurrency trigger `NEW.version = OLD.version + 1`) | Own active placement ONLY |
| `accomplishment_attachments` | Own (`user_id = (select auth.uid())`), OR assigned supervisor **ONLY IF** parent accomplishment has `visibility = 'shareable'` | Own (`user_id = (select auth.uid())` AND owns parent active accomplishment) | Denied | Own (`user_id = (select auth.uid())`) |
| `accomplishment_comments` | Owner of parent accomplishment, OR assigned supervisor **ONLY IF** parent accomplishment `visibility = 'shareable'` | Owner of parent accomplishment OR assigned supervisor when parent `visibility = 'shareable'` (`author_id = (select auth.uid())`) | Own comment (`author_id = (select auth.uid())`) | Own comment (`author_id = (select auth.uid())`) |
| `holidays` | Global (`organization_id IS NULL AND placement_id IS NULL`), OR member of `organization_id`, OR owner of `placement_id` | Owner of `placement_id` OR Org Admin of `organization_id` | Same as INSERT | Same as INSERT |
| `notifications` | Own (`user_id = (select auth.uid())`) | Edge Functions, DB triggers, or scoped `create_self_reminder_notification` RPC (own user only) | Own row ONLY + `BEFORE UPDATE` trigger allowing ONLY `read_at` mutation | Own row ONLY |
| `push_subscriptions` | Own (`user_id = (select auth.uid())`) | Own (`user_id = (select auth.uid())`) | Own (`user_id = (select auth.uid())`) | Own (`user_id = (select auth.uid())`) |
| `report_templates` | `is_system_default = true`, OR own (`owner_user_id = (select auth.uid())`), OR member of `organization_id` | Own personal template OR Org Admin org template (`is_system_default = false`) | Own personal template OR Org Admin org template | Own personal template OR Org Admin org template |
| `verification_share_links` | Own (`user_id = (select auth.uid())`) — public viewers NEVER query this table directly; they call Edge Function `public-verify-link`! | Own placement (`user_id = (select auth.uid())`) | Own row ONLY + `BEFORE UPDATE` trigger permitting ONLY setting `revoked_at` (never extending `expires_at` or changing scope!) | Own row ONLY |
| `audit_logs` | Own placement (`placement_id` owned by user), OR (`private.is_assigned_supervisor(placement_id)` OR `private.is_org_admin_for_placement(placement_id)` OR `private.is_org_member(organization_id, ARRAY['org_admin'])`) bounded by `created_at <= COALESCE(placement.org_detached_at, 'infinity')` | Edge Functions & DB Triggers ONLY | **DENIED (Immutable)** | **DENIED (Immutable)** |

---

## 4. Supabase Storage Security (`ojt-attachments` Private Bucket)

- **Bucket config:** `public = false`, allowed MIME types `['image/webp', 'image/jpeg', 'image/png', 'application/pdf']`, max file size `2097152` bytes (2 MB).
- **Canonical Object Path:** `<user_id>/<placement_id>/<accomplishment_id>/<uuid>.<ext>`
- **Storage RLS Policies on `storage.objects` (Hardened Against `::uuid` Cast Crashes & Path Spoofing):**
  - `INSERT` (`TO authenticated`): `bucket_id = 'ojt-attachments'` AND `name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]+$'` AND `(storage.foldername(name))[1] = (select auth.uid())::text` AND `EXISTS (SELECT 1 FROM public.daily_accomplishments da WHERE da.id = (storage.foldername(name))[3]::uuid AND da.placement_id = (storage.foldername(name))[2]::uuid AND da.user_id = (select auth.uid()))` *(blocks uploading into another user's placement/accomplishment path and prevents invalid UUID strings!)*.
  - `SELECT` (`TO authenticated`): `bucket_id = 'ojt-attachments'` AND `EXISTS (SELECT 1 FROM public.accomplishment_attachments aa JOIN public.daily_accomplishments da ON da.id = aa.accomplishment_id WHERE aa.storage_path = storage.objects.name AND (aa.user_id = (select auth.uid()) OR (da.visibility = 'shareable' AND private.is_assigned_supervisor(da.placement_id))))` *(zero unsafe `::uuid` casting on arbitrary object names and guaranteed alignment with DB metadata!)*.
  - `UPDATE` (`TO authenticated`): Required alongside `INSERT`+`SELECT` for upsert support; restricted strictly to owner matching the same verified `daily_accomplishments` ownership check.
  - `DELETE` (`TO authenticated`): Restricted strictly to owner folder `(storage.foldername(name))[1] = (select auth.uid())::text`.
- **Download mechanism:** Always request short-lived signed URLs (`expiresIn: 300` seconds) — never construct permanent public URLs and never cache signed attachment URLs in Workbox Service Worker caches.

---

## 5. Edge Function Security & Client-Side HTTP Headers

### Edge Function Mandatory Checklist
Every authenticated Edge Function (`sync-offline-events`, `qr-validate-scan`, `qr-session-token`, `supervisor-review-action`, `org-membership-actions`, `delete-account`):
1. Verifies the caller's JWT via `supabase.auth.getUser(token)` (never blindly decodes base64 JWT payload without signature check).
2. Validates request JSON strictly with shared Zod schemas from `shared/domain/schemas/`.
3. Checks business authorization against Postgres (`organization_members`, `supervisor_assignments`, `ojt_placements`) inside the function before using `service_role` writes.
4. Writes structured `audit_logs` inside the same database transaction / RPC call.
5. Returns generic error messages on auth/token failures to avoid leaking whether another org or token exists.

### Vercel HTTP Security Headers (`vercel.json`)
- `Content-Security-Policy` (shipped initially as `Content-Security-Policy-Report-Only` in staging/M1, enforced in production):
  - `default-src 'self'`
  - `script-src 'self'`
  - `style-src 'self' 'unsafe-inline'` (Tailwind/inline styles)
  - `img-src 'self' data: blob: https://<project-ref>.supabase.co`
  - `connect-src 'self' https://<project-ref>.supabase.co`
  - `font-src 'self'`
  - `frame-ancestors 'none'`
  - `base-uri 'self'`
  - `form-action 'self'`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()` *(camera enabled ONLY on same-origin for QR scanning; geolocation & microphone explicitly blocked!)*

---

## 6. Mandatory Negative Security Test Scenarios (Automated in CI)

All 15 scenarios MUST pass against local Supabase in `supabase/tests/` before M10 (and progressively from M1 onward):

1. **Cross-intern attendance read (IDOR):** Intern B queries `attendance_events` using Intern A's known `placement_id` and `event_id` → returns `0 rows`.
2. **Cross-intern attendance mutation:** Intern B attempts direct `INSERT`/`UPDATE`/`DELETE` on `attendance_events` → rejected by RLS + immutability trigger.
3. **Raw punch self-tampering:** Intern A attempts direct `UPDATE` on their own `attendance_events.client_recorded_at` → rejected by RLS + DB immutability trigger.
4. **Private journal leakage to supervisor:** Assigned Supervisor queries Intern A's `daily_accomplishments` where `visibility = 'private'` → returns `0 rows`.
5. **Private journal leakage to Org Admin:** Org Admin (not assigned as supervisor, or entry is private) queries Intern A's `daily_accomplishments` → returns `0 rows`.
6. **Private attachment theft:** Unrelated Intern B or Org Admin requests signed URL or `SELECT` on `storage.objects` for Intern A's private attachment path → rejected.
7. **Unassigned intern snooping:** Supervisor X in Org 1 queries `attendance_events` of Intern C in Org 1 who is assigned only to Supervisor Y → returns `0 rows`.
8. **Cross-org snooping:** Org Admin of Org 1 queries `organizations`, `ojt_placements`, or `attendance_events` of Org 2 → returns `0 rows`.
9. **Company-name collision isolation:** Two Personal Mode interns both set `company_name = 'Acme Corp'` → neither can read a single row belonging to the other.
10. **Forged supervisor approval:** Intern A attempts `INSERT` into `supervisor_approvals` targeting their own placement → rejected by RLS (Edge Function only + assignment verification).
11. **Self-promotion to Org Admin:** Intern A attempts `INSERT` or `UPDATE` on `organization_members` setting `role = 'org_admin'` → rejected by RLS.
12. **Org-mode bypass via self-adjustment:** Intern A in an Org-linked placement attempts `INSERT` into `attendance_adjustments` with `actor_role = 'intern_self'` → rejected by RLS (`organization_id IS NULL` check).
13. **QR secret exfiltration:** Authenticated Intern or Org Admin attempts to read `app_secrets.qr_session_secrets` via PostgREST or SQL → HTTP 404 / permission denied (zero grants + schema unexposed).
14. **QR replay & expired token:** Intern A submits a valid QR payload twice concurrently or submits a token older than `rotation_seconds + 1 skew slot` → second/expired request rejected with `replay_blocked` / `expired`.
15. **Ownership & column tampering via UPDATE:** Intern A attempts `UPDATE ojt_placements SET user_id = <Intern B>, organization_id = <Org 2>, include_pre_org_in_approved = true` → rejected by `WITH CHECK` + `BEFORE UPDATE` column-guard trigger.
16. **Storage path spoofing & non-UUID crash resistance:** Intern B attempts to upload `storage.objects` to `<InternB_uid>/<InternA_placement>/<InternA_shared_entry>/evil.png` or `<InternB_uid>/not-a-uuid/bad/file.png` → rejected cleanly on `INSERT`, and Supervisor `SELECT` never crashes.
