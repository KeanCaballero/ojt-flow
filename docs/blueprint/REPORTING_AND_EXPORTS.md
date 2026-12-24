# OJT Flow — Reporting, DTR Templates & Export Specification

## 1. Export Library & Client-Side Architecture

All core reports render **100% client-side** using lazy-loaded modules (zero server CPU cost, works seamlessly on Vercel Hobby + Supabase Free Tier, and supports exporting cached data even offline):

- **PDF Generation:** `jsPDF` + `jspdf-autotable` (dynamically imported on demand) for crisp, deterministic page layout, clean table borders, exact headers, page numbers (`Page X of Y`), and signature blocks.
- **Excel (`.xlsx`) Generation:** **`exceljs`** (dynamically imported) — chosen over legacy npm `xlsx` to avoid known CVEs while delivering styled multi-sheet workbooks (`Summary`, `Daily Time Record`, `Accomplishments`, `Audit Log`).
- **CSV Generation:** Zero-dependency native RFC-4180 generator prepending UTF-8 BOM (`\uFEFF`) so Microsoft Excel on Windows opens Philippine names (e.g., `Ñ`, accents) cleanly without garbled characters.

---

## 2. Supported Report Types

| Report | Formats | Contents & Purpose |
|---|---|---|
| **Daily Time Record (DTR) — PH CSC Form 48-Style** *(Default)* | PDF, `.xlsx`, CSV | Classic Philippine internship DTR layout: Header (Intern Name, School/Course, Company, Department, Period), Day 1–31 table (`Date`, `AM/Shift In`, `Break Out/In`, `PM/Shift Out`, `Late/UT`, `Rendered Hrs`, `Status`), Total Credited vs. Pending Hours, and dual **Intern / Immediate Supervisor Signature Blocks**. |
| **Standard Modern DTR** | PDF, `.xlsx`, CSV | Clean multi-session friendly DTR listing exact session timestamps (`+1d` overnight tags), break source (`Explicit` / `Auto`), adjustments indicator (`*`), and verification status badge. |
| **Weekly Attendance Report** | PDF, `.xlsx`, CSV | 7-day breakdown with daily net hours, late/undertime summary, cumulative OJT hours, remaining hours, and supervisor weekly verification summary. |
| **Monthly Attendance Report** | PDF, `.xlsx`, CSV | Full calendar-month table + KPI header (Days Present, Late Count, Incomplete Days, Total Credited Hours, Pending Hours, Completion %). |
| **Total Hours Summary Certificate Sheet** | PDF | Compact single-page progress summary across the entire placement (Required, Credited, Pending, Remaining, Attendance Days, Avg Hours/Day, Start/End dates, Verification breakdown). |
| **Attendance Calendar Report** (M9) | PDF | Printable monthly calendar grid with text status codes (`P`, `L`, `H`, `R`, `INC`, `FLG`) and daily rendered hours per cell. |
| **Weekly / Period Accomplishment Narrative Report** | PDF, `.xlsx` | Structured internship journal export formatted for Philippine university OJT submissions: Period header, hours rendered in period, grouped daily/weekly entries (`Date`, `Tasks Performed`, `Skills/Tech Applied`, `Problems & Solutions`, `Reflections`) + Supervisor Remarks & Signature Block. |

---

## 3. Configurable Template System (`report_templates`)

`report_templates.config` (JSONB validated by Zod) allows schools, organizations, or interns to customize layouts without touching code:

```json
{
  "paperSize": "a4",
  "orientation": "portrait",
  "headerTitle": "DAILY TIME RECORD (OJT)",
  "showSchoolInfo": true,
  "showStudentId": true,
  "showBreakColumns": true,
  "showLateUndertime": true,
  "showVerificationColumn": true,
  "showAuditFootnotes": true,
  "showPendingSeparately": true,
  "signatureBlocks": [
    { "label": "Certified Correct (Intern)", "nameSource": "intern_full_name" },
    { "label": "Verified By (Immediate Supervisor)", "nameSource": "primary_assigned_supervisor_or_placement_contact", "titleSource": "supervisor_title" }
  ],
  "customFooterNote": ""
}
```

> **Deterministic Supervisor Signature Source:** In Organization Mode, the supervisor signature block resolves from the active `supervisor_assignments` row where `is_primary = true` (falling back to the earliest active assigned supervisor, then `ojt_placements.supervisor_name`). In Personal Mode, it uses `ojt_placements.supervisor_name` / `supervisor_title`.

Seeded system defaults (`is_system_default = true`):
1. `PH OJT Daily Time Record (CSC Form 48 Style)`
2. `Standard Multi-Session DTR`
3. `PH Weekly Accomplishment Report`
4. `Monthly OJT Summary Report`

---

## 4. Honesty, Transparency & Non-Official Disclaimer Rules

Every generated report MUST uphold three strict integrity rules:

1. **Honest Status Labeling:**
   - Personal Mode records print status **`Self-Logged`** (never `"Verified"` or `"Approved"`).
   - Org Mode records print exact status: **`Approved`**, **`Pending`**, **`Flagged`**, or **`Pre-Org Self-Logged`**.
   - Offline-captured punches carry an asterisk (`*`) with footnote: *`* Recorded offline; device timestamp preserved and synced at server receipt time.`*
   - Adjusted days carry a dagger (`†`) with an optional Audit Appendix table listing every adjustment's reason, actor, and timestamp.
2. **Strict Pending Separation:** Total Credited Hours and Pending/Flagged Hours are **always printed on separate summary rows** — pending or rejected days are never silently folded into Approved Hours.
3. **Mandatory Non-Official Form Disclaimer Footer (Printed on Every PDF & Summary Sheet):**
   > *"Generated by OJT Flow for personal tracking and documentation reference. This document is not an official government, company, or school HR form unless formally reviewed and signed by the authorized supervisor or institution."*

---

## 5. Non-App Supervisor Bridge: Revocable Verification Share Links (`/verify/:token`, M9/M10)

Designed so real-world supervisors or school advisers who do **not** have an OJT Flow account can verify an intern's DTR and tamper-evident audit trail in 10 seconds:

1. **Creation (Intern only):** Selects placement, date range (`period_start`–`period_end`), expiry (e.g., 7, 14, or 30 days), label (e.g., `"For Sir Santos — March DTR"`), and optional checkbox `include_shared_journal` (defaults `false`; even if enabled, exports ONLY entries explicitly marked `visibility = 'shareable'` — works seamlessly in **both** Personal Mode and Org Mode without ever exposing `private` reflections!).
2. **Token Security:** Raw 256-bit random token is shown **once** in the copyable URL (`/verify/<raw_token>`); only `SHA-256(raw_token)` is stored in `verification_share_links.token_hash`.
3. **Read-Only Viewer (`public-verify-link` Edge Function):**
   - Validates hash, `revoked_at IS NULL`, `expires_at > now()`, and applies IP-hash rate limiting.
   - Increments `view_count` and returns a minimal read-only DTO: Intern Name, Company, Period, Daily Attendance Table with **Audit Integrity Badges** (`Server-Timestamped`, `Offline-Captured + Drift`, `Adjusted + Reason`, `QR Verified`, `Self-Logged`), Credited vs. Pending Totals, and a `Print / Save PDF` button.
   - Zero login required, zero access to private journals, attachments, or other placements, and instantly revocable by the intern at any time.
