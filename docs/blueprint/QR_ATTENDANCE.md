# OJT Flow — QR Code Attendance & Anti-Cheat Specification

> **Availability:** QR Attendance is an **Organization Mode** capability (`M7`). Personal Mode interns never need QR codes; the QR Scan button appears cleanly only when the active placement is linked to an Organization with QR enabled.

---

## 1. Security Threat Model for Office QR Attendance

The #1 real-world exploit in internship QR attendance is **remote buddy-punching**: Intern A arrives at the office, snaps a photo of the static QR code, and sends it to Intern B in Messenger/Viber so Intern B clocks in from home.

OJT Flow defeats this without requiring expensive hardware or burning Supabase Free Tier write quotas:
1. **No static reusable QR codes.**
2. **Default Rotating Kiosk Mode (30–60s):** The supervisor/admin opens the Kiosk Display screen on a laptop/tablet/monitor; the QR rotates every `rotation_seconds` (default **45s**) using time-stepped HMAC-SHA256 signatures computed server-side from `app_secrets.qr_session_secrets`.
3. **Optional Shift-Window Fallback (15–30 min):** For offices without a dedicated kiosk display, an admin can generate a short-window session (`mode = 'shift_window'`, `window_slot = 0`, valid strictly for `now() BETWEEN starts_at AND expires_at`) with explicit visual warning that shorter windows provide stronger anti-sharing protection.
4. **Zero constant DB writes:** Rotating the QR requires **zero database writes** — the server derives the valid signature deterministically from `(hmac_secret, qr_session_id, window_slot)`.

---

## 2. Cryptographic Token Design

### QR Payload Format (Compact, High-Contrast QR Version 4–5)
```text
ojtflow:v1:<qr_session_id>:<window_slot>:<hmac_base64url_24>
```
- `qr_session_id`: UUID of the active `public.qr_sessions` row.
- `window_slot`:
  - For `mode = 'rotating_kiosk'`: `Math.floor(unix_seconds / qr_sessions.rotation_seconds)` (`> 0`).
  - For `mode = 'shift_window'`: pinned to `0` (valid strictly while `now() BETWEEN starts_at AND expires_at` — never fails mid-window due to arbitrary wall-clock boundaries!).
- `hmac_base64url_24`: First 18 bytes (144 bits, 24 Base64URL chars) of `HMAC-SHA256(key = app_secrets.qr_session_secrets.hmac_secret, msg = "v1:" + qr_session_id + ":" + window_slot)`.
- **Tolerance Window (`rotating_kiosk`):** Server accepts `current_slot` OR `current_slot - 1` (handles the edge case where an intern aims their camera 2 seconds before the kiosk ticks to the next slot), and rejects any older or future slot (`outcome = 'expired'`).

> **Why Secrets Live in `app_secrets.qr_session_secrets`:** Even if a malicious intern inspects `public.qr_sessions` or calls an RLS helper in `private`, the separate `app_secrets` schema has **ZERO grants** to `PUBLIC`, `anon`, or `authenticated` and is excluded from PostgREST. Only `qr-session-token` (display) and `qr-validate-scan` (verify) Edge Functions read the secret via `service_role` after verifying caller identity, org role, and `organizations.settings.allow_supervisor_qr`!

---

## 3. End-to-End QR Workflow & Smart Single-QR Action Inference

```mermaid
sequenceDiagram
    actor Admin as Supervisor / Org Admin (Kiosk)
    participant FnGen as Edge Fn: qr-session-token
    participant DB as Postgres (public + private)
    actor Intern as Intern (Mobile PWA)
    participant FnScan as Edge Fn: qr-validate-scan

    Admin->>FnGen: POST /qr-session-token { session_id } (JWT)
    FnGen->>DB: Verify active org_admin OR supervisor (when allow_supervisor_qr=true)
    FnGen->>DB: Read app_secrets.qr_session_secrets.hmac_secret
    FnGen-->>Admin: { payload, slot, expires_at, next_refresh_ms }
    Note over Admin: Renders QR + live countdown ring;<br/>auto-fetches next payload 3s before expiry

    Intern->>Intern: Scans QR via Camera (BarcodeDetector / zxing)
    Intern->>FnScan: POST /qr-validate-scan { qr_payload, placement_id, mode: "preview" } (JWT)
    FnScan->>DB: Rate-limit + Log outcome="preview" + Verify HMAC, slot, membership, placement
    FnScan->>DB: Inspect today's open session state via shared/domain
    FnScan-->>Intern: { valid: true, org_name, inferred_action: "time_in", alternatives: [] }
    Note over Intern: Shows 1-Tap Confirmation Sheet:<br/>"Clock IN at Acme Corp — Confirm?"
    Intern->>FnScan: POST /qr-validate-scan { qr_payload, placement_id, mode: "commit", confirmed_action: "time_in", client_event_id }
    FnScan->>DB: Rate-limit check + Atomic INSERT attendance_events & qr_scan_attempts
    FnScan-->>Intern: { accepted: true, event, server_received_at }
```

### Smart Single-QR Action Inference Rules
One office QR supports all four attendance events cleanly based on the intern's live state:

| Current Intern State | Inferred Primary Action | Optional Secondary Action Shown in Confirm Sheet |
|---|---|---|
| `Idle` (no open session) | **`time_in`** | *(none)* |
| `Working` (open session, not on break) | **`time_out`** (if near/past shift end or > 4h elapsed) OR **`break_in`** (if mid-shift) | Shows both **`Take Break`** and **`Time Out`** clearly with 1 tap! |
| `OnBreak` | **`break_out`** | Secondary: `Time Out (End Shift)` |

---

## 4. Server-Side Validation & Replay Prevention (`qr-validate-scan`)

Every `preview` and `commit` request passes sequential server checks (never trusted from the frontend):

1. **Authenticated JWT:** Resolve `user_id` via `supabase.auth.getUser(token)`.
2. **Rate Limit Check (Covers BOTH `preview` and `commit`):** Query `qr_scan_attempts` for `user_id` in the last 60 seconds; if `>= 20` attempts (comfortably supports legitimate preview+commit pairs while blocking brute-force probing) → log `outcome = 'rate_limited'`, return HTTP `429`.
3. **Payload Format & Session Lookup:** Parse `ojtflow:v1:...`; verify `qr_sessions` exists, `is_active = true`, `revoked_at IS NULL`, and `now() BETWEEN starts_at AND expires_at`. Else log `session_revoked` or `expired`.
4. **Window Skew & HMAC Verification:**
   - If `mode = 'rotating_kiosk'`: verify `window_slot IN (current_slot, current_slot - 1)`.
   - If `mode = 'shift_window'`: verify `window_slot === 0` (expiry already enforced by `starts_at..expires_at`).
   - Constant-time compare `HMAC-SHA256` against `app_secrets.qr_session_secrets`. Else log `expired` or `invalid_signature`.
5. **Organization Membership Check:** Verify caller has an `active` row in `organization_members` for `qr_sessions.organization_id`. Else log `not_member`.
6. **Active Placement Check:** Verify caller's requested `placement_id` (or unique active placement for `(user_id, organization_id)`) is `status = 'active'` and `org_detached_at IS NULL`. Else log `no_active_placement`.
   - *(If `mode = 'preview'`, log `outcome = 'preview'` in `qr_scan_attempts` and return `{ valid: true, org_name, inferred_action, alternatives }` here!)*
7. **Allowed Action & Sequence Check (`commit`):** Confirm `confirmed_action` is in `qr_sessions.allowed_actions` and valid per `shared/domain/attendance/validator.ts` (including 120s duplicate cooldown and idempotent `client_event_id`). Else log `invalid_sequence`.
8. **Atomic Replay Lock (`commit`):** Insert into `qr_scan_attempts` (`outcome = 'accepted'`). For `rotating_kiosk` (`window_slot > 0`), the partial unique index `(qr_session_id, placement_id, window_slot, resolved_action) WHERE outcome = 'accepted' AND window_slot > 0` blocks concurrent double-taps atomically (`replay_blocked`); for `shift_window` (`window_slot = 0`), idempotency on `client_event_id` + 120s cooldown + active-session state check prevent duplicate punches while still allowing a legitimate second session after `time_out`.
9. **Authoritative Event & Audit Write:** Insert immutable `attendance_events` with `capture_method = 'qr_kiosk' | 'qr_window'`, `is_offline_captured = false`, authoritative `server_received_at = now()`, `client_recorded_at = server_received_at`, `captured_local_date` in placement timezone, `qr_session_id`, plus `audit_logs`.

---

## 5. Offline QR Scan Handling & Failure UX

QR verification **strictly requires live online connectivity** because the client cannot verify HMAC signatures, session revocation, or server timestamps offline.

- **If the intern opens QR Scanner while offline (`!navigator.onLine`):**
  - Camera preview is paused; clear amber banner explains: *"QR attendance requires an internet connection for live server verification."*
  - Provides two instant actions: **"Retry Connection"** or **"Use Offline Manual Punch Instead"** (which queues an honest `offline_manual` punch in Dexie.js flagged for verification upon sync).
- **Clear Failure States on Online Scan:**
  - *Expired QR:* `"This QR code just refreshed. Point your camera at the screen to scan the new code."` (auto-restarts camera after 1.5s).
  - *Invalid / Foreign QR:* `"This isn't an active OJT Flow attendance QR for your organization."`
  - *Duplicate / Replay:* `"You already recorded Time In moments ago at 8:02 AM."`
  - *Camera Permission Denied:* Inline instructions to re-enable camera access in iOS Safari / Android Chrome settings + link back to Manual Attendance.
