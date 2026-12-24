# OJT Flow — Attendance Engine & Calculation Specification

The Attendance Engine (`shared/domain/attendance/`) is a **zero-dependency, deterministic pure TypeScript library** executed both on the client (for offline/live UX) and inside Supabase Edge Functions (for authoritative validation and reporting). Given the same `(placement, schedules, rawEvents, adjustments, approvals, holidays, timezone)`, it MUST produce bit-for-bit identical outputs.

---

## 1. Separation of Concerns (Eliminating Double-Counting)

OJT Flow strictly separates five layers so hours can never be silently mutated or double-counted:

1. **Raw Event Layer (`attendance_events`):** Immutable factual punches (`time_in`, `break_in`, `break_out`, `time_out`) with `client_recorded_at`, `server_received_at`, `capture_method`, `is_offline_captured`, and `anomaly_flags`.
   - **Authoritative Effective Timestamp Rule (Anti-Spoofing):**
     - For **online punches** (`is_offline_captured = false`, i.e., `manual`, `qr_kiosk`, `qr_window`), `calculator.ts` ALWAYS uses **`server_received_at`** as the authoritative event timestamp (preventing online device clock backdating; `client_recorded_at` is retained solely for audit telemetry).
     - For **offline punches** (`is_offline_captured = true`, i.e., `offline_manual`), `calculator.ts` uses **`client_recorded_at`** while permanently displaying `server_received_at`, `sync_drift_seconds`, and drift anomaly flags in the Audit Timeline, DTR footnotes, and Supervisor Queue.
2. **Effective Event Stream (Derived in Memory):** Replays immutable `attendance_adjustments` in `created_at ASC` order onto raw events (fetched over a `[range_start - 1 day, range_end + 1 day]` window using `captured_local_date` so cross-midnight pairings and out-of-order syncs never split shifts):
   - `void_duplicate_event` → excludes `target_event_id` from session pairing (still visible with strikethrough in Audit Timeline Drawer!).
   - `override_timestamp` → substitutes `adjusted_timestamp` for `target_event_id` (original timestamp preserved in Audit Drawer!).
   - `add_missing_event` → injects a synthetic effective event (`adjusted_timestamp`, `effective_event_type`) into the chronological stream.
3. **Calculated Work Sessions (`WorkSession[]`):** Chronologically pairs effective `time_in` → `time_out` (with nested `break_in` → `break_out` intervals), dynamically anchoring every session to its paired effective `time_in`'s local `business_date`.
4. **Daily Totals & Guardrails (`DaySummary`):** Sums closed sessions for a `business_date`, applies day-level break deduction, day-level rounding, late/undertime checks, opt-in OT filter, `override_break_minutes` adjustments, and `max_creditable_minutes_per_day` cap.
5. **Verification & Credited Totals (`PlacementHoursSummary`):** Categorizes each day's creditable minutes into mutually exclusive buckets based on placement mode and latest `supervisor_approvals` row — **each day belongs to exactly ONE bucket, making double-counting impossible.**

---

## 2. Deterministic Event State Machine

Valid punch transitions for a placement on the client and server:

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Working : time_in
    Working --> OnBreak : break_in
    OnBreak --> Working : break_out
    Working --> Idle : time_out
    OnBreak --> Idle : time_out (flags implicit break close)
```

### Guardrails & Anomaly Detection
| Condition | Online Action | Offline Sync Action (`sync-offline-events`) |
|---|---|---|
| Same `event_type` within **120 seconds** | Blocked with friendly duplicate toast (no event saved) | Appended if queued, tagged `anomaly_flags += 'duplicate_cooldown'` (day marked `needs_resolution` with `0m` until resolved via an immutable `void_duplicate_event` adjustment!) |
| `time_in` while an open session exists from **same day** | Blocked online (prompts user to Time Out first) | Appended (never dropped!), tagged `anomaly_flags += 'sequence_conflict'` (day marked `needs_resolution` with `0m` until resolved via `void_duplicate_event` or `add_missing_event` adjustment) |
| `time_in` while a prior day's session has **no `time_out`** (> 18h old) | Allowed to start new shift; flags prior open session as `incomplete` (`missing_prior_out`) and notifies intern | Same — never blocks today's clock-in; flags prior day as `incomplete` (`0m`) |
| `time_out` while `OnBreak` | Allowed with confirmation; implicitly closes break at `time_out` timestamp | Appended cleanly; implicit break closed at `time_out` |
| `sync_drift_seconds > 900` (> 15 min offline delay) | N/A (online uses `server_received_at`) | Appended with `is_offline_captured = true`, `anomaly_flags += 'delayed_sync'` |
| `sync_drift_seconds < -120` (device clock > 2 min in future) | N/A (online uses `server_received_at`) | Appended with `is_offline_captured = true`, `anomaly_flags += 'clock_skew'` |

> **Unresolved Conflict Determinism:** Whenever a day has an unvoided `sequence_conflict` or `duplicate_cooldown` raw event, `calculator.ts` MUST mark `dayStatus = 'needs_resolution'` and credit **`0 minutes`** (never silently guessing which punch to pair!). In Personal Mode, a 1-tap **"Void Duplicate"** button appends an immutable `attendance_adjustment` (`void_duplicate_event`, `actor_role = 'intern_self'`); in Org Mode, it opens a pre-filled `correction_request`.

---

## 3. Core Calculation Rules

All timestamp conversions use the placement's IANA timezone (default `Asia/Manila`, `UTC+08:00`).

### 3.1 Overnight Shift Dynamic Business-Date Anchor & Unified 18-Hour Sanity Cap
- `attendance_events.captured_local_date` is strictly a **range-query partition index** — NEVER the final grouping key. Every calendar, dashboard, and DTR query fetches `[range_start - 1 day, range_end + 1 day]` and passes the full stream into `calculator.ts`.
- `calculator.ts` pairs effective events chronologically and anchors each paired session to its **effective `time_in`'s local calendar date** in `placement.timezone` (handling out-of-order overnight offline syncs and cross-midnight `override_timestamp` / `add_missing_event` adjustments cleanly!).
- If `time_out` occurs on the next calendar day (e.g., `2026-03-09 22:00` → `2026-03-10 07:00`), the **entire session belongs to `2026-03-09`** and renders a **`+1d`** badge on the Time Out column.
- **Unified 18-Hour Sanity Threshold:**
  - Any *unclosed* session older than **18 hours** is flagged `incomplete` (`missing_prior_out`) and contributes **`0` credited minutes**.
  - Any *closed* session spanning **`> 18 hours`** (e.g., forgot to punch out yesterday and tapped Time Out the next morning) is flagged `incomplete` (`excessive_duration`) and contributes **`0` credited minutes** until fixed via audited adjustment/correction.

### 3.2 Duration Precision & Day-Level Rounding
- Sum closed session durations in whole seconds and convert via `Math.floor(totalGrossSeconds / 60)` for **minute-exact precision** (`rounding_minutes = 1`, default).
- Apply day-level break deduction first (`netWorkedMinutes = Math.max(0, grossMinutes - deductedBreakMinutes)`).
- If an organization explicitly configures `rounding_minutes` (`5`, `10`, or `15`), apply downward rounding **once at the day level** (`roundedNetMinutes = Math.floor(netWorkedMinutes / r) * r`) so day-level breaks and rounding compose cleanly without inflating unworked time.

### 3.3 Break Deduction Policy (Per Effective `work_schedules` Row)
For a `business_date` with closed sessions totaling `grossMinutes`, explicit paired breaks totaling `explicitBreakMinutes`, and total unpaid gaps between multiple sessions totaling `interSessionGapMinutes`:
1. **`explicit_only`:** `deductedBreakMinutes = explicitBreakMinutes` (`breakSource = explicitBreakMinutes > 0 ? 'explicit' : 'none'`).
2. **`auto_deduct_fallback` (Default):**
   - If `explicitBreakMinutes > 0`, use `deductedBreakMinutes = explicitBreakMinutes` (`breakSource = 'explicit'`).
   - Else if `grossMinutes > schedule.auto_break_threshold_minutes` (default `300` min = 5h):
     - Compute `remainingAutoBreak = Math.max(0, schedule.default_break_minutes - interSessionGapMinutes)` *(if the intern clocked out for lunch between two sessions — e.g., a 45m gap — only the 15m remainder is deducted; a ≥60m gap results in `0m` extra deduction so lunch is NEVER double-deducted!)*.
     - Set `deductedBreakMinutes = remainingAutoBreak` (`breakSource = remainingAutoBreak > 0 ? 'auto_deducted' : 'inter_session_gap'`).
   - Else `deductedBreakMinutes = 0` (`breakSource = 'none'`).
3. **`fixed_always`:** If `grossMinutes > schedule.auto_break_threshold_minutes`, ensure total unpaid break across explicit breaks + inter-session gaps is at least `schedule.default_break_minutes`: `extraBreak = Math.max(0, schedule.default_break_minutes - explicitBreakMinutes - interSessionGapMinutes)`, so `deductedBreakMinutes = explicitBreakMinutes + extraBreak`.
4. If an `override_break_minutes` adjustment exists for that `business_date`, its value (`>= 0`) overrides the computed deduction (`breakSource = 'adjusted'`).
- `netWorkedMinutes = Math.max(0, grossMinutes - deductedBreakMinutes)`.

### 3.4 Late Arrival, Undertime, Overtime & Daily Creditable Cap
Compute `plannedGrossMinutes = scheduledEnd - scheduledStart` (adding `1440` if `is_overnight = true`). Compute `scheduledDurationMinutes`:
- If `schedule.break_policy !== 'explicit_only'` AND `plannedGrossMinutes > schedule.auto_break_threshold_minutes`, `scheduledDurationMinutes = Math.max(0, plannedGrossMinutes - schedule.default_break_minutes)`.
- Otherwise (e.g., `explicit_only` or a 4-hour half-day schedule `<= threshold`), `scheduledDurationMinutes = plannedGrossMinutes`.

Rules on a completed workday (using `roundedNetMinutes`):
- **Late Minutes (Second-Precision Grace Check):** Computed only on scheduled workdays (and non-holidays) from the day's first effective `time_in`:
  - `lateSeconds = firstTimeInLocalSeconds - scheduledStartSeconds`
  - If `lateSeconds > schedule.late_grace_minutes * 60`, `lateMinutes = Math.ceil(lateSeconds / 60)` *(so `08:05:00` with 5m grace = `0m` late; `08:05:01` = `6m` late!)*. Else `lateMinutes = 0`.
- **Undertime Minutes:** On completed scheduled workdays, `undertimeMinutes = Math.max(0, scheduledDurationMinutes - roundedNetMinutes)`.
- **Overtime & Uncounted Excess:**
  - If `schedule.count_overtime === false` (default): `overtimeCandidateMinutes = Math.max(0, roundedNetMinutes - scheduledDurationMinutes)` is tracked separately as **`uncountedOvertimeMinutes`**, and `preCapCreditable = Math.min(roundedNetMinutes, scheduledDurationMinutes)` on scheduled days (on rest days/holidays when an intern voluntarily works, `preCapCreditable = roundedNetMinutes`).
  - If `schedule.count_overtime === true`: `overtimeMinutes = Math.max(0, roundedNetMinutes - scheduledDurationMinutes)` and `preCapCreditable = roundedNetMinutes`.
- **Daily Creditable Cap (`max_creditable_minutes_per_day`):**
  - If non-null (e.g., `480` min = 8h): `creditableMinutes = Math.min(preCapCreditable, schedule.max_creditable_minutes_per_day)`, with any remainder surfaced transparently as `cappedExcessMinutes`.

### 3.5 Holidays & Rest Days
- Holidays (`holidays` table: PH default + org + placement overrides) and non-workdays are **excluded** from expected future workdays in the Completion Date Estimator and never marked `Absent`.
- If an intern works on a holiday or rest day, rendered hours credit **1:1 actual net hours** (subject to `max_creditable_minutes_per_day` if configured). No 2x employee holiday pay multipliers exist in OJT Flow.

### 3.6 Verification Buckets (Zero Double-Counting)
For each `business_date`, effective verification state is derived deterministically:
1. If `placement.organization_id IS NULL` → **`self_logged`** (counts toward **Rendered Progress Hours**; `supervisorVerified = false`).
2. Else if `placement.linked_to_org_at IS NOT NULL` AND all events on that day have `server_received_at < placement.linked_to_org_at` → **`pre_org_self_logged`** (counted in Approved Progress **only if** `placement.include_pre_org_in_approved = true`; otherwise displayed in its own separate bucket).
3. Else look up the most recent `supervisor_approvals` row covering `business_date` (`created_at DESC`):
   - Latest decision `'approved'` → **`approved`** (counts toward **Approved Progress Hours**).
   - Latest decision `'flagged'` → **`flagged`** (excluded from Approved Hours; shown separately with supervisor comment).
   - No approval row yet → **`pending_review`** (excluded from Approved Hours; shown separately as **Pending Hours**).

> **Post-Approval Mutation Rule (Covers BOTH Adjustments & Delayed Offline/Late Punches):** If ANY `attendance_events` row (`server_received_at > latestApproval.created_at`) OR any `attendance_adjustments` row (`created_at > latestApproval.created_at`) affects an already-`'approved'` `business_date`, that day automatically transitions back to **`pending_review`** until re-approved by a supervisor (prevents stealth post-approval changes or late-arriving offline syncs from inheriting a prior approval!).
> **Weekly Approval Guard:** `supervisor-review-action` refuses a weekly batch `'approved'` decision if any day inside `[period_start, period_end]` is currently `'flagged'`, `'incomplete'`, or `'needs_resolution'` — ensuring a weekly approval can never silently overwrite an unresolved flagged day.

---

## 4. Worked Deterministic Calculation Examples

Default schedule for Examples 1–5: `Mon–Fri`, `08:00–17:00 Asia/Manila`, `break_policy = auto_deduct_fallback`, `default_break = 60m`, `threshold = 300m`, `late_grace = 5m`, `count_overtime = false`, `max_creditable = 480m`.

| # | Scenario | Effective Events (Asia/Manila) | Gross | Break Applied | Net Worked | Late / UT | Credited | Uncounted / Notes |
|---|---|---|---|---|---|---|---|---|
| **1** | **Standard workday (no break punch)** | In `08:00`, Out `17:00` | 540m (9h) | 60m (`auto_deducted`) | 480m (8h) | 0m / 0m | **480m (8.00h)** | Auto-lunch transparently shown |
| **2** | **Explicit long lunch + 4m grace** | In `08:04`, Break In `12:00`, Break Out `13:20`, Out `17:10` | 546m | 80m (`explicit`) | 466m | 0m (≤5m grace) / 14m UT | **466m (7.77h)** | Explicit break overrides 60m default |
| **3** | **Half-day (< 5h threshold)** | In `08:00`, Out `12:30` | 270m (4.5h) | 0m (`none`, ≤300m) | 270m | 0m / 210m UT | **270m (4.50h)** | No auto-lunch deducted on half-day |
| **4** | **Stayed late (OT disabled + 8h cap)** | In `08:00`, Out `19:00` | 660m (11h) | 60m (`auto_deducted`) | 600m (10h) | 0m / 0m | **480m (8.00h)** | 120m tracked as `uncountedOvertime` |
| **5** | **Multiple sessions in one day** | S1: `08:00–12:00` (240m); S2: `13:30–17:30` (240m) | 480m | 0m (gap between sessions isn't inside a session) | 480m | 0m / 0m | **480m (8.00h)** | Wait: explicit check — when `sessions.length > 1` with an inter-session gap `>= default_break_minutes`, `auto_deduct_fallback` treats the inter-session gap as the unpaid break so lunch is NEVER double-deducted! |
| **6** | **Overnight shift** (`22:00–07:00`, `is_overnight=true`) | Mon `22:00` In → Tue `07:00` Out | 540m (9h) | 60m (`auto_deducted`) | 480m (8h) | 0m / 0m | **480m on Monday** | Time Out displays `07:00 AM (+1d)` |

> **Critical Subtlety Caught in Example 5:** If an intern clocks out for lunch (`08:00–12:00`) and starts a second session after lunch (`13:00–17:00`), `grossMinutes` across both sessions is `480m` (> 300m threshold), yet they ALREADY took an unpaid 60m break between sessions! Therefore, `auto_deduct_fallback` deducts only `Math.max(0, default_break_minutes - interSessionGapMinutes)` (e.g., `0m` for a 60m gap; `15m` remainder for a 45m gap) — never double-deducting lunch!

---

## 5. Completion Date Estimator (`forecaster.ts`)

1. Compute `remainingMinutes = Math.max(0, requiredHours * 60 - progressCreditedMinutes)`.
2. If `remainingMinutes === 0`, return `status: 'completed'`.
3. Determine expected daily pace:
   - Default pace = `plannedScheduleDailyMinutes` (e.g., 480m), with optional **"Actual Average Pace"** toggle (`totalCreditedMinutes / completedWorkdays`, shown once `>= 3` completed workdays exist).
4. Walk forward calendar day by day starting tomorrow (or today if today has no `time_out` yet, counting only remaining scheduled minutes for today):
   - Skip days not in active `work_schedules.work_days`.
   - Skip dates present in applicable `holidays` (PH + org + placement).
   - Subtract daily pace until `remainingMinutes <= 0` → yields deterministic `estimatedCompletionDate` and `estimatedWorkdaysRemaining`.
5. In M9, expose a pure what-if simulator: `simulateCompletion(state, { extraWorkDays: [6], dailyMinutesOverride: 480 })`.

---

## 6. Mandatory Unit-Test Scenarios (`tests/unit/attendance-engine.test.ts`)

1. Standard 8–5 day with `auto_deduct_fallback` deducts 60m and labels `auto_deducted`.
2. Explicit break punches override `auto_deduct_fallback` (both shorter 30m and longer 90m breaks).
3. Multi-session day with ≥60m lunch gap does **not** double-deduct auto-lunch.
4. Half-day below `auto_break_threshold_minutes` deducts 0m.
5. `explicit_only` with no break punches deducts 0m even on a 9h shift.
6. `fixed_always` deducts `max(explicit, default_break)` when over threshold.
7. Overnight shift (`22:00` → `07:00 +1d`) anchors 100% to `time_in` local date and handles month-end & year-end rollovers (`Dec 31 22:00` → `Jan 1 07:00`).
8. Late grace period boundary: `08:05:00` = 0m late; `08:05:01` or `08:06:00` = 6m late.
9. `count_overtime = false` separates excess hours into `uncountedOvertimeMinutes`; `count_overtime = true` credits up to `max_creditable_minutes_per_day`.
10. Daily cap (`480m`) caps credited time even on a 10h shift with OT enabled.
11. Missing `time_out` flags day `incomplete` and credits `0m` until an `add_missing_event` adjustment is applied.
12. `void_duplicate_event` excludes the duplicate punch while retaining it in the audit trail.
13. `override_timestamp` replaces effective time without mutating the raw event object.
14. Adjustment OR delayed offline punch synced after `supervisor_approvals (approved)` invalidates approval back to `pending_review`.
15. Personal placement counts `self_logged` in progress; Org placement strictly separates `approved`, `pending_review`, `flagged`, and `pre_org_self_logged` with zero double-counting.
16. Offline event with `sync_drift_seconds = 1800` raises `delayed_sync`; `-300` raises `clock_skew`; online manual punch ALWAYS computes from `server_received_at` (immune to backdated `client_recorded_at`).
17. Completion forecaster accurately skips weekends and seeded PH holidays across month boundaries.
18. Timezone consistency: `Asia/Manila` vs `UTC` vs `America/New_York` produces exact local business dates at `00:01` and `23:59`.
19. Multi-session partial lunch gap (45m gap with 60m default break under `auto_deduct_fallback`) deducts only the 15m remainder; closed session `> 18h` flags `excessive_duration` (`0m`); unresolved `sequence_conflict` returns `needs_resolution` (`0m`).
20. Out-of-order overnight offline sync (`time_out` synced online before offline `time_in`) dynamically anchors the complete shift to `time_in`'s local business date over `[start - 1d, end + 1d]`.
