# OJT Flow — User Roles, Identity Model & Permission Matrix

## 1. Identity & Multi-Role Architecture

OJT Flow **never** stores a single global `role` column on `profiles`. Instead, authorization is derived from **relationship tables**:

1. **Every authenticated user** automatically owns their personal workspace (`profiles.id = auth.uid()`), personal `ojt_placements` (`organization_id IS NULL`), personal attendance, private `daily_accomplishments`, attachments, and personal report templates.
2. **Organization roles** live exclusively in `organization_members` (`organization_id`, `user_id`, `role IN ('intern', 'supervisor', 'org_admin')`, `status = 'active'`).
   - A single user can hold an active Personal OJT placement *and* belong to one or more organizations (e.g., Intern at Company A in 2026; Supervisor at Company B in 2028).
3. **Supervisor-to-Intern scope** lives exclusively in `supervisor_assignments` (`organization_id`, `supervisor_user_id`, `placement_id`, `intern_user_id`, `is_active = true`).
   - Holding the `supervisor` role in an organization grants **zero** automatic access to unassigned interns.
4. **Platform Administrator (Future)** is never stored in user-editable `profiles` or `raw_user_meta_data`. When introduced post-V1, it will be verified strictly server-side using Supabase `raw_app_meta_data->>'platform_role' = 'platform_admin'` via private admin endpoints, with **explicit exclusion** from reading users' private journals and attachments.

---

## 2. Role Definitions

| Role | Scope | How Assigned | Primary Navigation |
|---|---|---|---|
| **Intern (Personal Mode)** | Own `user_id` & personal placements (`organization_id IS NULL`) | Automatic on signup | Bottom nav: Home, Attendance, Journal, Reports, Profile |
| **Intern (Organization Mode)** | Own `user_id` & org-linked placement (`organization_id = X`) | Accepts org invite (`role = 'intern'`) + creates/links placement | Same Intern nav + Org/Verification status & QR Scanner |
| **Company Supervisor** | Assigned `placement_id`s inside `organization_id = X` | Invited as `supervisor` by Org Admin + explicit `supervisor_assignments` | Supervisor nav: Dashboard, Interns, Attendance, Approvals, Settings |
| **Organization Administrator** | Organization `X` settings, roster, schedules, QR, aggregate summaries | Creates org or invited as `org_admin` | Supervisor/Admin nav + Org Settings, Member Invites & Kiosk QR |
| **Platform Administrator (Future)** | System health, abuse moderation, org billing (no private content access) | Server-only `app_metadata` grant | Deferred (not built in MVP/V2) |
| **School Adviser (Future)** | Read-only progress review of assigned students | Future explicit student consent grant (bridged via `/verify/:token` in M9/M10) | Deferred (not built in MVP/V2) |

---

## 3. Master Role-Permission Matrix

Legend: **Own** = Own records only | **Assigned** = Assigned interns' linked placement only | **Org** = Scoped to active organization | **Shareable** = Only when intern explicitly toggles `visibility = 'shareable'` | **Read-Only** = View/Export only | **Denied** = Blocked by RLS, Column Guards & Edge Functions

| Capability / Resource | Intern (Personal) | Intern (Org-Linked) | Company Supervisor | Org Admin | Platform Admin (Future) | Unauthenticated (`anon`) |
|---|---|---|---|---|---|---|
| View / edit own `profiles` | Own | Own | Own | Own | Own | Denied |
| View peer display profile (via `get_peer_profiles` RPC) | Denied | Name & avatar of assigned supervisor ONLY | Name, email, avatar & DTR student fields (`school_name`, `course_program`, `student_id_number`) of **Assigned** interns only | Name, email, avatar & DTR student fields of **Org** members only | Support metadata only | Denied |
| Create / edit Personal `ojt_placements` | Own (delete via `delete-personal-placement` RPC; Archive recommended once events exist) | Own (separate personal placement) | Own (if also intern) | Own (if also intern) | Denied | Denied |
| Edit Org-linked `ojt_placements` columns (enforced by `BEFORE UPDATE` trigger) | N/A | ONLY `is_primary`, `required_hours`, `expected_end_date` (while active) | Read-Only (**Assigned**) | ONLY `company_name`, `company_address`, `department`, `timezone`, `include_pre_org_in_approved`, `status` (**Org**) | Denied | Denied |
| Record manual/offline `attendance_events` | Own | Own | Denied (cannot punch for intern) | Denied | Denied | Denied |
| Scan QR to create `attendance_events` | Denied (no org) | Own (active **Org** placement) | Denied | Denied | Denied | Denied |
| Mutate / delete raw `attendance_events` | **Denied (Immutable)** | **Denied (Immutable)** | **Denied (Immutable)** | **Denied (Immutable)** | **Denied (Immutable)** | Denied |
| Create Personal audited `attendance_adjustments` | Own (Personal placement only) | Denied (must use Correction Request) | Via approved Correction Request (**Assigned**) | Via approved Correction Request (**Org**) | Denied | Denied |
| Submit `correction_requests` | N/A (uses self-adjustment) | Own (**Org** placement) | Denied | Denied | Denied | Denied |
| Approve / reject `correction_requests` | Denied | Denied (can withdraw own pending) | **Assigned** only | **Org** (fallback/escalation) | Denied | Denied |
| Approve / flag attendance (`supervisor_approvals`) | Denied | Denied (Read-Only own status) | **Assigned** only | **Org** (audited escalation) | Denied | Denied |
| Generate / revoke `qr_sessions` | Denied | Denied | **Org** (if enabled by org policy) | **Org** | Denied | Denied |
| View `qr_scan_attempts` | Denied | Own scan attempts only | **Assigned** interns | **Org** | Denied | Denied |
| Create / edit / delete `daily_accomplishments` | Own | Own | Denied | Denied | Denied | Denied |
| Read `daily_accomplishments` | Own | Own | **Assigned + Shareable ONLY** | Denied (unless also Assigned + Shareable) | **Denied** | Denied |
| Comment on `daily_accomplishments` | Denied | Own (replies) | **Assigned + Shareable ONLY** | Denied (unless Assigned + Shareable) | Denied | Denied |
| Upload / view / delete `accomplishment_attachments` | Own | Own | View **Assigned + Shareable ONLY** (signed URL) | Denied (unless Assigned + Shareable) | **Denied** | Denied |
| Manage `organizations`, invites & `supervisor_assignments` | Create new org | Read-Only own org summary | Read-Only own org & own assignments | Full (**Org**) | Suspend/audit metadata | Denied |
| Generate DTR / Reports (PDF, Excel, CSV) | Own | Own | **Assigned** interns | **Org** summary reports | Denied | Denied |
| Create / revoke `verification_share_links` (M9/M10) | Own | Own | Denied | Denied | Denied | Denied |
| View public `/verify/:token` summary (M9/M10) | Via valid token | Via valid token | Via valid token | Via valid token | Via valid token | **Read-Only via valid non-expired token (Edge Fn)** |
| Read `audit_logs` | Own placement audit | Own placement audit | **Assigned** placement audit | **Org** audit logs | System security audit | Denied |
| Export all personal data / Delete own account | Own | Own | Own | Own | Denied for others | Denied |

---

## 4. Critical Lifecycle Permission Transitions

### 4.1 Personal-to-Organization Placement Linking
When an intern has an existing Personal placement (`organization_id IS NULL`) and joins an Organization:
1. **Never automatic:** Accepting an organization invite does **not** automatically attach existing personal placements.
2. **Explicit consent dialog:** The intern chooses either *"Start a new Organization placement"* OR *"Connect existing placement `[Company Name]` to `[Org Name]`."*
3. **Consent disclosure before confirming:** Clearly informs the intern that:
   - Past attendance events in that placement become visible to their assigned supervisor and Org Admin (scoped via `placement_id`), tagged permanently as **`pre_org_self_logged`** (`server_received_at < linked_to_org_at`).
   - Existing `work_schedules` history stays intact (never retroactively altering past days); the intern may optionally adopt `organizations.settings.default_schedule` effective **today**.
   - All existing `daily_accomplishments` remain **`private`** by default — zero journal entries are exposed unless explicitly marked `shareable`.
   - Future attendance adjustments require supervisor approval via `correction_requests`.
   - Org-verified audit records may be retained in anonymized form if the intern later deletes their account.
4. Executed atomically via Edge Function `org-membership-actions`, writing an `audit_logs` record with consent timestamp.

### 4.2 Leaving or Being Removed from an Organization
When `organization_members.status` transitions from `active` to `left` or `removed`:
- **Sole Org Admin Guard:** If the user is the **sole active `org_admin`** of an organization that still has other active members, leaving or deleting their account is **blocked** until they promote another active member to `org_admin` or close/archive the organization. (If they are the *only* member of the org, they may close/archive it immediately.)
- All active `supervisor_assignments` involving that user in that org are immediately deactivated (`is_active = false`, `unassigned_at = now()`).
- The intern's linked `ojt_placements` row is frozen atomically (`status = 'archived'`, `org_detached_at = now()`), immediately blocking ALL new punches, schedule edits, adjustments, and journal mutations on that placement, while preserving **100% Read-Only viewing & DTR export rights** for the intern.
- **Re-joining preserved:** Because `organization_members` uses a partial unique index (`WHERE status = 'active'`), re-joining the same org later inserts a fresh membership row without erasing the historical `left_at` boundary.
- **Org boundary enforced:** Org Admins retain read-only historical audit access strictly to records with `server_received_at / created_at <= org_detached_at` (never seeing any new placements or activity created after departure); unassigned Supervisors immediately lose ongoing access (least privilege).

### 4.3 Account Deletion & PH Data Privacy Act Balance (Applies to Interns, Supervisors & Org Admins)
1. User clicks **Delete Account** → checked against the Sole Org Admin guard above → presented with a one-click **"Export All My Data First (JSON + CSV)"** prompt and re-authentication confirmation.
2. Edge Function `delete-account` runs inside an explicit erasure transaction (`SET LOCAL app.allow_erasure = 'true'`):
   - Revokes active sessions via Supabase Admin Auth API.
   - Purges all Storage files under `<user_id>/` in private `ojt-attachments`.
   - Hard-deletes all personal-only placements (`organization_id IS NULL`) in FK-safe order (`attendance_adjustments` → `attendance_events` → `ojt_placements`), plus all `daily_accomplishments`, `accomplishment_attachments`, `notifications`, `push_subscriptions`, `verification_share_links`, and personal `report_templates`.
   - **If the user has any Organization-linked placements or org audit references (as Intern, Supervisor, or Org Admin):**
     - Deactivates active org memberships (`status = 'left'`, `left_at = now()`) and supervisor assignments; freezes any active org placements (`status = 'archived'`, `org_detached_at = now()`).
     - Scrubs `profiles` PII (`full_name = 'Deleted User'`, `email = 'deleted+' || id || '@redacted.local'`, clears avatar/school/course/student_id/notification_prefs, sets `deleted_at = now()`, `auth_user_id = NULL`).
     - Calls `auth.admin.deleteUser(uid)`. Because `profiles.id` is decoupled from `auth.users` (`ON DELETE SET NULL` is on `auth_user_id`, not `id`), zero FK constraints fail and org compliance logs remain referentially intact without retaining PII!
   - **If the user has zero Organization memberships or audit references:** hard-deletes `profiles` and calls `auth.admin.deleteUser(uid)` for complete erasure.
