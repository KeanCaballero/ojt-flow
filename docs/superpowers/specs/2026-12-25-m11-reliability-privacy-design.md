# M11 — Reliability & Privacy Design

**Date:** 2026-12-25
**Approach:** Approach A — Dedicated Privacy Edge Function (`privacy-manage`) + `org-manage` `leave_organization` + Personal Data Center UI + Offline Journal Conflict Resolver + Security/RLS Test Suite.

## Goals
1. **Personal Data Center**: Unified privacy hub inside `ProfilePage` displaying live record counts (placements, attendance punches, journal entries, offline queue items) with 1-click full JSON backup export and account deletion.
2. **Full Data Export & Account Deletion**:
   - `privacy-manage` Edge Function (`export_all` & `delete_account`) authenticated via user JWT.
   - `export_all` returns a structured JSON snapshot (`profile`, `placements`, `work_schedules`, `attendance_events`, `daily_accomplishments`, `share_links`, `organization_memberships`).
   - `delete_account` requires exact `confirmText === "DELETE"`, purges user storage attachments, deletes `auth.users` via service role (cascading owned rows), and signs the user out cleanly.
3. **Leave Organization**:
   - Extend `org-manage` with `action: "leave_organization"`.
   - Guard: block if caller is the sole active `org_admin` of that organization.
   - Action: detach caller's placements in that org (`organization_id = null`, preserving 100% of hours, DTRs, and journals) and mark membership inactive.
4. **Offline Journal Conflict Recovery**:
   - Pure domain helper `mergeJournalConflict(local, server)` in `shared/domain/journal-conflict.ts`.
   - Detect optimistic lock version mismatches during `syncOfflineOutbox`, persist conflicts in IndexedDB (`journalConflicts`), surface an animated pill in `OfflineStatusBar`, and open a side-by-side `JournalConflictModal` (`Keep Offline Draft`, `Keep Server Version`, `Merge Both`).
5. **Security & RLS Testing**:
   - Add `tests/unit/privacy-and-conflicts.test.ts` testing conflict merge purity, `DELETE` confirmation guard, sole-admin leave guard, and static RLS/Edge Function security invariants.

## Non-Goals
- Soft-delete grace periods (user explicitly chose immediate permanent delete after typing `DELETE`).
- Archiving placements on Leave Organization (user explicitly chose detach to Personal Mode with zero hour loss).
