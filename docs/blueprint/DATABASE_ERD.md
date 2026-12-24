# OJT Flow — Database Entity-Relationship Diagram (ERD)

## 1. Entity-Relationship Diagram (Mermaid)

This ERD covers all **22 `public` tables** plus the non-exposed **`app_secrets.qr_session_secrets`** table (`private` schema holds RLS helper functions only). Personal Mode operates completely cleanly with `organization_id = NULL` on `ojt_placements` and `attendance_events`.

```mermaid
erDiagram
    profiles ||--o{ ojt_placements : "owns"
    profiles ||--o{ organization_members : "joins"
    profiles ||--o{ notifications : "receives"
    profiles ||--o{ push_subscriptions : "registers"
    profiles ||--o{ report_templates : "customizes"
    profiles ||--o{ audit_logs : "acts_in"

    organizations ||--o{ organization_members : "has"
    organizations ||--o{ organization_invitations : "issues"
    organizations ||--o{ ojt_placements : "links_optional"
    organizations ||--o{ supervisor_assignments : "scopes"
    organizations ||--o{ qr_sessions : "hosts"
    organizations ||--o{ qr_scan_attempts : "logs"
    organizations ||--o{ holidays : "defines_optional"
    organizations ||--o{ report_templates : "defines_optional"
    organizations ||--o{ audit_logs : "scopes_optional"

    ojt_placements ||--o{ work_schedules : "configured_by"
    ojt_placements ||--o{ attendance_events : "records_immutable"
    ojt_placements ||--o{ attendance_adjustments : "adjusts_immutable"
    ojt_placements ||--o{ correction_requests : "requests_org"
    ojt_placements ||--o{ supervisor_assignments : "assigned_to"
    ojt_placements ||--o{ supervisor_approvals : "verified_by"
    ojt_placements ||--o{ daily_accomplishments : "documents"
    ojt_placements ||--o{ holidays : "overrides_optional"
    ojt_placements ||--o{ verification_share_links : "shares_readonly"

    attendance_events ||--o{ attendance_adjustments : "targeted_by_optional"
    attendance_events ||--o{ correction_requests : "disputed_by_optional"
    correction_requests ||--o| attendance_adjustments : "produces_on_approve"

    qr_sessions ||--|| qr_session_secrets_private : "signed_by_server_only"
    qr_sessions ||--o{ qr_scan_attempts : "validates"
    qr_sessions ||--o{ attendance_events : "captured_via_optional"
    qr_scan_attempts ||--o| attendance_events : "creates_on_accept"

    daily_accomplishments ||--o{ accomplishment_attachments : "attaches"
    daily_accomplishments ||--o{ accomplishment_comments : "discussed_when_shared"

    profiles {
        uuid id PK "Stable profile ID (matches auth.uid while active)"
        uuid auth_user_id UK "Nullable FK auth.users ON DELETE SET NULL"
        text full_name
        text email
        text timezone "Asia/Manila"
        text theme_preference
        text school_name
        timestamptz deleted_at
    }

    organizations {
        uuid id PK
        text name
        text slug UK
        text default_timezone
        jsonb settings
        uuid created_by FK
    }

    organization_members {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        text role "org_admin|supervisor|intern"
        text status "active|left|removed"
        timestamptz joined_at
        timestamptz left_at
    }

    organization_invitations {
        uuid id PK
        uuid organization_id FK
        text email "Optional hint"
        text invited_role
        text token_hash UK
        text status "pending|accepted|revoked|expired"
        timestamptz expires_at
    }

    ojt_placements {
        uuid id PK
        uuid user_id FK
        uuid organization_id FK "NULL = Personal Mode"
        timestamptz linked_to_org_at "Marks pre-org boundary"
        timestamptz org_detached_at "Read-only freeze on org exit"
        text company_name
        numeric required_hours
        date start_date
        date expected_end_date
        text timezone
        text status "active|completed|archived"
        boolean is_primary
    }

    work_schedules {
        uuid id PK
        uuid placement_id FK
        date effective_from
        date effective_to
        smallint[] work_days
        time scheduled_start_time
        time scheduled_end_time
        text break_policy "auto_deduct_fallback|explicit_only|fixed_always"
        int default_break_minutes
        int auto_break_threshold_minutes
        int late_grace_minutes
        boolean count_overtime
        int max_creditable_minutes_per_day
        boolean is_overnight
    }

    attendance_events {
        uuid id PK
        uuid client_event_id UK "Idempotency key"
        uuid placement_id FK
        uuid user_id FK
        uuid organization_id FK "Nullable snapshot"
        text event_type "time_in|break_in|break_out|time_out"
        text capture_method "manual|qr_kiosk|qr_window|offline_manual"
        timestamptz client_recorded_at
        timestamptz server_received_at
        date captured_local_date "Range index; overnight anchored dynamically"
        boolean is_offline_captured
        int sync_drift_seconds
        text[] anomaly_flags
        uuid qr_session_id FK "Nullable"
    }

    attendance_adjustments {
        uuid id PK
        uuid placement_id FK
        uuid user_id FK
        date business_date
        uuid target_event_id FK "Nullable"
        uuid correction_request_id FK "Nullable"
        text adjustment_type
        timestamptz adjusted_timestamp
        int minutes_delta
        text reason
        uuid applied_by FK
        text actor_role "intern_self|supervisor|org_admin"
    }

    correction_requests {
        uuid id PK
        uuid placement_id FK
        uuid user_id FK
        uuid organization_id FK
        date business_date
        uuid target_event_id FK "Nullable"
        text requested_type
        jsonb requested_payload
        text reason
        text status "pending|approved|rejected|withdrawn"
        uuid reviewed_by FK
        text review_comment
    }

    qr_sessions {
        uuid id PK
        uuid organization_id FK
        uuid created_by FK
        text label
        text mode "rotating_kiosk|shift_window"
        int rotation_seconds
        timestamptz starts_at
        timestamptz expires_at
        boolean is_active
    }

    qr_session_secrets_private {
        uuid qr_session_id PK "app_secrets schema ONLY"
        bytea hmac_secret
        timestamptz created_at
    }

    qr_scan_attempts {
        uuid id PK
        uuid qr_session_id FK
        uuid organization_id FK
        uuid user_id FK
        uuid placement_id FK
        bigint window_slot
        text resolved_action
        text outcome
        uuid attendance_event_id FK
    }

    supervisor_assignments {
        uuid id PK
        uuid organization_id FK
        uuid supervisor_user_id FK
        uuid placement_id FK
        uuid intern_user_id FK
        boolean is_primary
        boolean is_active
    }

    supervisor_approvals {
        uuid id PK
        uuid organization_id FK
        uuid placement_id FK
        uuid intern_user_id FK
        uuid supervisor_user_id FK
        text scope_type "day|week"
        date period_start
        date period_end
        text decision "approved|flagged"
        text comment
        int snapshot_minutes
    }

    daily_accomplishments {
        uuid id PK
        uuid client_entry_id UK "Offline idempotency"
        uuid placement_id FK
        uuid user_id FK
        date entry_date
        text tasks_performed
        text[] projects_handled
        text[] skills_learned
        text[] technologies_used
        text visibility "private|shareable"
        int version
    }

    accomplishment_attachments {
        uuid id PK
        uuid accomplishment_id FK
        uuid user_id FK
        text storage_path
        text mime_type
        int file_size_bytes
    }

    accomplishment_comments {
        uuid id PK
        uuid accomplishment_id FK
        uuid author_id FK
        text body
    }

    holidays {
        uuid id PK
        uuid organization_id FK "Nullable"
        uuid placement_id FK "Nullable"
        date holiday_date
        text name
        text holiday_type
    }

    notifications {
        uuid id PK
        uuid user_id FK
        uuid organization_id FK "Nullable"
        text type
        text title
        text body
        timestamptz read_at
    }

    push_subscriptions {
        uuid id PK
        uuid user_id FK
        text endpoint UK
        text p256dh
        text auth
        boolean is_active
    }

    report_templates {
        uuid id PK
        uuid owner_user_id FK "Nullable"
        uuid organization_id FK "Nullable"
        boolean is_system_default
        text name
        text report_type
        jsonb config
    }

    verification_share_links {
        uuid id PK
        uuid placement_id FK
        uuid user_id FK
        text token_hash UK
        date period_start
        date period_end
        boolean include_shared_journal
        timestamptz expires_at
        timestamptz revoked_at
    }

    audit_logs {
        uuid id PK
        uuid actor_user_id FK "Nullable"
        text actor_label
        uuid organization_id FK "Nullable"
        uuid placement_id FK "Nullable"
        text entity_type
        uuid entity_id
        text action
        jsonb before_state
        jsonb after_state
    }
```

---

## 2. Table Additions & Design Justifications

Comparing against the 18 minimum tables proposed in the prompt, every original table is preserved verbatim, and **4 purposeful tables + 1 private secret table** are added to close real security and product gaps:

| Added Table | Justification |
|---|---|
| `organization_invitations` | Enables secure hashed-token email invites without creating fake `organization_members` rows before acceptance. |
| `accomplishment_comments` | Cleanly normalizes supervisor comments on **explicitly shared** journal entries instead of stuffing mutable comments onto the intern's journal row (prevents supervisor `UPDATE` access on `daily_accomplishments`). |
| `push_subscriptions` | Stores opt-in Web Push VAPID endpoints per user device without cluttering `profiles`. |
| `verification_share_links` | Powers M9/M10 revocable read-only non-app verification links (`/verify/:token`) via hashed tokens. |
| `app_secrets.qr_session_secrets` | Physically isolates QR HMAC signing secrets in a dedicated `app_secrets` schema with zero grants to `PUBLIC`, `anon`, or `authenticated` (`service_role` ONLY). |

---

## 3. Ownership & Tenant Isolation Hierarchy

```mermaid
flowchart LR
    Auth["auth.users (UUID)"] --> Profile["profiles (1:1)"]
    Profile --> Placement["ojt_placements (owner: user_id)"]
    Placement -->|"organization_id IS NULL"| Personal["Personal Mode (Owner ONLY)"]
    Placement -->|"organization_id = Org X"| OrgLinked["Org-Linked Placement"]
    OrgLinked --> Events["attendance_events (Immutable)"]
    OrgLinked --> Journals["daily_accomplishments (Private by default)"]
    Org["organizations"] --> Members["organization_members (role: admin|supervisor|intern)"]
    Org --> Assignments["supervisor_assignments (supervisor -> placement)"]
    Assignments -->|"Explicit active assignment ONLY"| Events
    Assignments -->|"ONLY if visibility = shareable"| Journals
```

**Core Invariant:** Every user-owned row carries an explicit `user_id` (and `placement_id` where applicable) so RLS checks remain simple, indexed, and impossible to bypass via company-name matching or URL ID guessing.
