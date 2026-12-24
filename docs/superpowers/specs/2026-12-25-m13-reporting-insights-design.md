# M13 — Reporting & Insights Design

**Date:** 2026-12-25
**Approach:** Lazy-loaded multi-sheet Excel (`.xlsx`) workbook export, Custom DTR Template Builder (persisted user templates applied live to Preview/PDF/Excel), and animated Internship Analytics inside `ReportsPage`.

## Deliverables
1. **Pure Analytics Engine** (`shared/domain/analytics/index.ts`):
   - Weekly credited hours series (last 8 weeks), on-time punctuality %, average daily hours, consecutive logged workday streak, and top skills/technologies frequency ranking.
2. **Multi-Sheet Excel Workbook Export** (`src/features/reports/xlsx-export.ts`):
   - Dynamically imports `xlsx` on click (0 KB initial bundle impact).
   - Generates 3 sheets: `Summary`, `Daily Time Record` (formula-injection safe), and `Accomplishment Journal`.
3. **Custom DTR Template Builder** (`src/features/reports/CustomTemplateBuilder.tsx`):
   - Customize document header title, institution subtitle, signatory labels, and report options; save/load/delete named templates per user in `localStorage`.
4. **Internship Analytics Dashboard** (`src/features/reports/InternshipAnalyticsView.tsx`):
   - Animated weekly credited hours bar chart, KPI cards (Punctuality %, Avg Daily Hours, Active Streak, Skills Logged), and ranked Top Skills & Stack progress bars.
5. **Tests**: `tests/unit/m13-reporting-insights.test.ts` covering analytics math, streak calculation, skill ranking, and domain purity.
