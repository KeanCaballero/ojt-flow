# M12 — Daily Productivity Design

**Date:** 2026-12-25
**Approach:** Native `BarcodeDetector` + lazy `jsqr` live camera QR scanner, Local Smart Reminders (Browser Notifications + in-app toast + `.ics` calendar export), and upgraded Smart OJT Calendar.

## Deliverables
1. **Live QR Camera Scanner** (`src/features/attendance/QrScannerModal.tsx`):
   - `Camera` / `Paste Token` segmented toggle.
   - `getUserMedia({ video: { facingMode: { ideal: 'environment' } } })` viewfinder with animated laser scan line & corner reticle.
   - Native `BarcodeDetector` (zero overhead on Chrome/Android) with lazy-loaded `jsqr` canvas fallback (0 KB initial bundle impact).
   - Auto-triggers existing `qr-validate-scan` preview on detection; cleans up media tracks on close/unmount.
2. **Smart Reminders** (`shared/domain/reminders/index.ts`, `src/features/reminders/`):
   - Configurable toggles: `timeInReminder` (10m before scheduled start), `timeOutReminder` (at scheduled end), `journalReminder` (18:00 local).
   - Automatically silenced on non-working days and Philippine holidays.
   - Browser `Notification` API support + in-app Sonner toast fallback + 1-click RFC-5545 `.ics` download for Google/Apple Calendar.
   - Wired into `AppShell` (background interval runner) and `ProfilePage` (Smart Reminders settings card).
3. **Smart OJT Calendar** (`src/features/attendance/SmartOjtCalendar.tsx` integrated into `AttendancePage.tsx`):
   - Interactive monthly grid with month navigation, animated transitions, status color dots (`Present`, `Incomplete`, `Holiday`, `Rest`), **Expected Completion Date** milestone badge, and quick day summary popover/card with direct jump to Audit Timeline or Journal.
4. **Tests**: `tests/unit/m12-productivity.test.ts` covering reminder evaluation (holiday/rest-day suppression), `.ics` generation, and calendar day classification.
