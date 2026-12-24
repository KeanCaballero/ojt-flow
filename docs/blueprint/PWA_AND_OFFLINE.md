# OJT Flow — Offline-First PWA & Synchronization Architecture

## 1. Installable Mobile PWA Foundation

OJT Flow behaves like a native mobile productivity app across Android Chrome and iOS Safari:

- **Web App Manifest (`vite-plugin-pwa`):**
  - `name: "OJT Flow"`, `short_name: "OJT Flow"`, `display: "standalone"`, `orientation: "portrait-primary"`
  - `theme_color`: warm alabaster (`#FAFAF9`) light / charcoal (`#111315`) dark synced dynamically via `<meta name="theme-color">`
  - Icons: `192×192`, `512×512`, and `maskable` icon variants + `apple-touch-icon` (`180×180`) + iOS `<meta name="apple-mobile-web-app-capable" content="yes">`, `apple-mobile-web-app-status-bar-style="default"`.
- **Safe-Area Layout Support:** Root layout applies `viewport-fit=cover` and CSS `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` on sticky top bars and the mobile bottom navigation bar so notches and iOS home indicators never clip touch targets.
- **App Update UX:** Uses `registerType: 'prompt'` (never silently reloads mid-punch!) — displays a clean non-intrusive toast: *"A new version of OJT Flow is ready — Update"* when a fresh Service Worker activates.

---

## 2. Workbox Caching Strategy (Zero Cross-User PII Cache Leaks!)

**CRITICAL SECURITY RULE:** Never cache authenticated Supabase REST (`/rest/v1/*`), Edge Function (`/functions/v1/*`), Auth (`/auth/v1/*`), or Storage signed URLs inside the Service Worker's HTTP Cache API. Shared browser caches risk leaking PII across sessions on a shared computer.

| Asset Category | Workbox Strategy | Reason |
|---|---|---|
| App Shell (`index.html`, Vite JS/CSS chunks, local fonts, Lucide SVG assets) | **Precache** (`vite-plugin-pwa` manifest) | Guaranteed instant offline app startup |
| Static public icons / splash assets | **CacheFirst** (30-day maxAge) | Immutable static media |
| Offline fallback document | **NavigationRoute** → precached `index.html` | SPA routes work offline seamlessly |
| Supabase API (`*.supabase.co`) | **NetworkOnly** | All offline user data lives exclusively inside user-scoped **Dexie.js (IndexedDB)**, which is deterministically wiped on sign-out! |

---

## 3. Dexie.js IndexedDB Schema (`src/lib/db.ts`)

Every table is tagged with `userId` and stored inside an IndexedDB database (`ojt_flow_local_v1`).

| Dexie Table | Primary Key & Indexes | Contents & Purpose |
|---|---|---|
| `pending_events` | `++localSeq, &clientEventId, userId, placementId, syncStatus, clientRecordedAt` | Offline attendance punches waiting to sync (`syncStatus: 'pending' | 'syncing' | 'failed_retryable' | 'needs_attention'`). |
| `pending_journal_drafts` | `&draftKey, clientEntryId, [userId+placementId+entryDate], syncStatus, updatedAt` | Offline accomplishment journal text entries keyed by `draftKey = "${userId}:${placementId}:${entryDate}"` (aligning 1:1 with server `UNIQUE (placement_id, entry_date)`) with `baseServerVersion` for conflict detection. Attachments are strictly online-only! |
| `placement_snapshots` | `&placementId, userId, updatedAt` | Lightweight read-only cache of the active user's placements, effective `work_schedules`, holidays, recent 60 days of synced `attendance_events`, `attendance_adjustments`, and `daily_accomplishments` so Home & Calendar render offline immediately. |
| `sync_meta` | `&key` | Stores `lastSyncedAt`, `activeUserId`, and pending retry backoff state. |

### Shared-Device Security & Sign-Out Wipe
1. On **Sign Out**, the client executes atomically:
   - `await supabase.auth.signOut()`
   - `queryClient.clear()`
   - `await localDb.wipeAllUserData()` (clears `pending_events`, `pending_journal_drafts`, `placement_snapshots`, `sync_meta` — with a **pre-sign-out warning modal** if `pending_events.count() > 0` or `pending_journal_drafts.count() > 0` so a user doesn't accidentally discard unsynced offline punches!).
2. On **Sign In**, if `sync_meta.activeUserId` differs from the newly signed-in `auth.uid()`, the client immediately purges all prior user IndexedDB rows before hydrating the new user.

---

## 4. Offline Punch & Journal Sync Lifecycle

### 4.1 Offline Attendance Punch Flow
1. Intern taps **Time In / Break / Time Out** while offline (or if request times out > 6s).
2. Client generates a v4 UUID `clientEventId` and captures `clientRecordedAt = new Date().toISOString()`.
3. Client validates local state via `shared/domain/attendance/validator.ts`, writes immediately to `pending_events` (`captureMethod = 'offline_manual'`, `isOfflineCaptured = true`), and updates the Home Shift Card & Today Timeline optimistically (`< 150ms`).
4. UI displays a persistent **amber "Offline — Pending Sync (N)"** badge on the punch row and header. **Never** displays a green "Verified" or "Synced" badge.
5. **Sync Triggers (never relying solely on Background Sync!):**
   - `window.addEventListener('online', triggerSync)`
   - `document.addEventListener('visibilitychange', () => visible && triggerSync())`
   - Background Sync API (`registration.sync.register('ojt-flow-outbox')`) where supported (Android Chrome)
   - Explicit **"Sync Now"** button inside the Offline/Sync banner (essential for iOS Safari & flaky networks!)
   - Exponential backoff retry (`5s → 15s → 45s → 2m`) on transient 5xx/network errors.

### 4.2 Authoritative Server Sync (`sync-offline-events` Edge Function)
- Receives an ordered batch of pending events (`max 50/request`) sorted by `clientRecordedAt ASC`.
- For each event:
  1. **Idempotency check:** Looks up `client_event_id` in `attendance_events`. If already present, returns `{ status: 'already_synced', serverEvent }` without inserting a duplicate!
  2. **Ownership & Active Membership Check:** Verifies `placement_id` belongs to authenticated `auth.uid()`, `ojt_placements.status = 'active'`, `org_detached_at IS NULL`, AND if `organization_id IS NOT NULL`, verifies caller has an `active` row in `organization_members` (prevents departed org interns from pushing new events!).
  3. **Authoritative Receipt Timestamp & Drift:** Stamps `server_received_at = now()`, calculates `sync_drift_seconds = epoch(server_received_at) - epoch(client_recorded_at)`, and sets `captured_local_date` from the effective timestamp (`server_received_at` for online `manual`, `client_recorded_at` for `offline_manual`).
  4. **Append-only anomaly evaluation:** Runs `shared/domain/attendance/validator.ts` against existing server events:
     - `sync_drift_seconds > 900` → appends `'delayed_sync'` (offline events only)
     - `sync_drift_seconds < -120` → appends `'clock_skew'` (offline events only)
     - Duplicate punch within 120s → appends `'duplicate_cooldown'` (marks day `needs_resolution` until voided via audited `void_duplicate_event` adjustment)
     - Out-of-order / double open `time_in` (e.g., phone offline + laptop online) → appends `'sequence_conflict'` (marks day `needs_resolution` until resolved via audited adjustment/correction)
  5. **Never drops data:** Persists the immutable `attendance_events` row + `audit_logs`, returns the synced server record so Dexie removes it from `pending_events` and refreshes `placement_snapshots`.
  6. If any anomaly flag was raised, surfaces a clear inline alert banner on the Dashboard & Audit Drawer guiding the intern to resolve it via an audited `void_duplicate_event` / `add_missing_event` self-adjustment (Personal Mode) or Correction Request (Org Mode).

### 4.3 Offline Journal Draft Sync & Non-Destructive Conflict Merge
- Intern creates or edits today's journal text offline → upserted in Dexie `pending_journal_drafts` under `draftKey = "${userId}:${placementId}:${entryDate}"` with `clientEntryId` and `baseServerVersion` (`0` if never seen on server, or `N` if editing an existing entry).
- Attachments UI shows a subtle disabled badge while offline: *"Connect to the internet to attach photos/PDFs. Your written notes are safely saved offline."*
- Server `daily_accomplishments` enforces atomic optimistic concurrency via a `BEFORE UPDATE` trigger rejecting any update where `NEW.version != OLD.version + 1` (`'version_conflict'`).
- On reconnect:
  - **If `baseServerVersion === 0` (new draft):** Attempt `INSERT` with `client_entry_id` and `version = 1`.
    - If `INSERT` fails with Postgres `23505` (unique violation), fetch the existing server row for `(placement_id, entry_date)`:
      - If `server.client_entry_id === draft.clientEntryId` → idempotent retry succeeded earlier; clear draft!
      - If `server.client_entry_id !== draft.clientEntryId` → **Two-Device First-Creation Collision!** NEVER silently drop the draft; mark `syncStatus = 'needs_attention'` and open the **Non-Destructive Merge Modal**. Upon user resolution, reconcile `draft.clientEntryId = server.client_entry_id` and `baseServerVersion = server.version`, then submit `UPDATE` with `version = server.version + 1`.
  - **If `baseServerVersion > 0` (edit of existing row):** Attempt `UPDATE` setting `version = baseServerVersion + 1`.
    - If the DB trigger rejects with `'version_conflict'` (edited on another device while offline!) → fetch latest server row, mark `syncStatus = 'needs_attention'`, and open the **Non-Destructive Merge Modal** showing *"This Device's Offline Draft"* alongside *"Latest Server Version"* with 1-tap actions: **Merge Both (Append)**, **Keep Offline Version**, or **Keep Server Version**.

---

## 5. Offline UI Indicators Summary

| Connection / Queue State | Persistent Header Indicator | Behavior |
|---|---|---|
| Online, 0 pending | Hidden (clean calm UI) | Standard online operation |
| Offline, 0 pending | Warm slate/amber pill: `Offline — Viewing cached data` | Punches & journal drafts enabled; QR & attachments gracefully disabled |
| Offline, N pending | Amber pill: `Offline • N unsynced` | Tapping opens Pending Queue Drawer showing exact queued items |
| Online, Syncing | Subtle teal spinner pill: `Syncing N item(s)…` | Automatic flush of outbox |
| Online, Sync Error / Conflict | Rose/amber banner: `Sync needs attention` + `Retry` / `Resolve` button | Never silently loses queued events or journal text |
