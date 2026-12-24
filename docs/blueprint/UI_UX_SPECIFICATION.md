# OJT Flow — UI/UX & Design System Specification

## 1. Visual Direction & Design System Tokens

OJT Flow looks and feels like a **calm, tactile personal productivity app** (inspired by Linear, Things, and Apple Health's clarity) — never a cramped HR enterprise portal. Zero gratuitous gradients, glassmorphism blur layers, or heavy drop shadows.

### Color Palette (Light-First Warm Neutral + Charcoal Dark Mode)

| Semantic Token | Light Mode (`:root`) | Dark Mode (`.dark`) | Usage |
|---|---|---|---|
| `--bg-canvas` | `#FAFAF9` (Warm Alabaster) | `#111315` (Deep Charcoal) | App background |
| `--bg-surface` | `#FFFFFF` | `#181B1F` | Cards, sheets, drawers |
| `--bg-subtle` | `#F3F2EF` | `#22262C` | Chips, secondary buttons, calendar cells |
| `--border-hairline` | `#E6E4DF` | `#2B3038` | Crisp 1px structure without heavy shadows |
| `--text-primary` | `#18181B` (Deep Ink) | `#F4F4F5` | Headings, shift timers, key numbers |
| `--text-secondary` | `#57534E` (Warm Stone) | `#A1A1AA` | Metadata, timestamps, subtitles |
| `--accent-primary` | `#0F766E` (Restrained Teal) | `#2DD4BF` (Mint-Teal) | Primary CTAs, active shift accent, focus ring |
| `--status-verified` | `#15803D` / bg `#DCFCE7` | `#4ADE80` / bg `#052E16` | Approved / Present / Synced |
| `--status-self` | `#0F766E` / bg `#CCFBF1` | `#2DD4BF` / bg `#042F2E` | Self-logged (Personal Mode) |
| `--status-pending` | `#B45309` / bg `#FEF3C7` | `#FBBF24` / bg `#451A03` | Pending Review / Offline Queued / Late |
| `--status-flagged` | `#BE123C` / bg `#FFE4E6` | `#FB7185` / bg `#4C0519` | Flagged / Missing Punch / Error / Conflict |

### Typography & Spacing
- **Font Family:** `Inter` (self-hosted WOFF2) for UI text; **`tabular-nums` (`font-variant-numeric: tabular-nums`)** mandatory on ALL live timers, timestamps, hours rendered, and DTR tables so numbers align vertically and never jitter!
- **Type Scale:** Display/Timer `32px/36px` semibold; Screen Title `22px/28px` semibold; Section Heading `16px/22px` semibold; Body `15px/22px` regular; Caption/Badge `12px/16px` medium.
- **Radius & Touch Targets:** Cards `14px`, inputs/buttons `10px`, pills `9999px`. Minimum mobile touch target **`44×44px`** everywhere.
- **Component Primitives:** Tailwind CSS + local accessible Radix/shadcn-style primitives in `src/components/ui/` (Dialog, Drawer/Sheet, Popover, Tabs, Select, Switch, Tooltip, Toast) with full keyboard navigation and ARIA roles.

### Interaction & Motion Craft
- **Custom Easing:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`; drawer curve `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`. Never use `ease-in` on UI transitions.
- **Tactile Press Feedback:** Every pressable button/card applies `transform: scale(0.97)` on `:active` (`transition: transform 160ms var(--ease-out)`).
- **Natural Entrances:** Modals/popovers enter from `scale(0.95); opacity: 0` (never `scale(0)`); popovers originate from their trigger (`transform-origin: var(--radix-popper-transform-origin)`).
- **Speed & GPU Discipline:** UI transitions stay `< 300ms` (drawers/toasts `≤ 400ms`), animating ONLY `transform` and `opacity` (never `transition: all`).
- **Touch & Motion Safety:** Gate hover styles inside `@media (hover: hover) and (pointer: fine)` so mobile taps never leave sticky hover states; honor `@media (prefers-reduced-motion: reduce)` by replacing motion with subtle opacity fades.

---

## 2. Signature Mobile UX: The "5-Second Daily Loop"

1. **Above-the-Fold Shift Card (Home):** Intern opens PWA → sees active status (`Not Clocked In` / `Clocked In • 03:42:18` / `On Break • 00:24:10`), honest sync badge, and a single unmistakable primary tap target (`Time In`, `Start Break` / `Time Out`).
2. **Post-Time-Out Journal Nudge:** Immediately after clocking out, a subtle dismissible card appears at the top of Home: *"Shift wrapped (8h 00m). Log today's accomplishment while it's fresh?"* → opens today's Journal Editor in 1 tap.
3. **Tamper-Evident Audit Timeline Drawer:** Tapping any attendance date (from Home, History, or Calendar) opens a bottom sheet (mobile) / side drawer (desktop) showing every raw punch (`device time` vs `server receipt time`), `Offline` / `QR` / `Manual` source badge, break deduction source (`explicit` vs `auto-deducted`), any `attendance_adjustments` with reason & actor, and full `supervisor_approvals` history.

---

## 3. Navigation Architecture & Sitemap

### Intern Navigation (Default for All Users)
- **Mobile (`< 768px`):** Fixed 5-item bottom tab bar with safe-area bottom inset:
  1. `Home` (`/app`)
  2. `Attendance` (`/app/attendance` — houses Manual Punch, QR Scan trigger when Org-linked, History & Calendar)
  3. `Journal` (`/app/journal`)
  4. `Reports` (`/app/reports`)
  5. `Profile` (`/app/profile`)
- **Desktop (`≥ 768px`):** Collapsible left sidebar (`240px`) + top context bar showing active Placement switcher (and Workspace Mode switcher `Intern View | Supervisor View` when the user holds an active Supervisor or Org Admin membership).

### Supervisor / Org Admin Navigation (`/org/:orgSlug/*`)
- **Mobile bottom bar / Desktop sidebar:**
  1. `Dashboard` (`/org/:orgSlug`)
  2. `Interns` (`/org/:orgSlug/interns`)
  3. `Attendance` (`/org/:orgSlug/attendance` — includes Kiosk QR launcher)
  4. `Approvals` (`/org/:orgSlug/approvals` — days/weeks + correction requests)
  5. `Settings` (`/org/:orgSlug/settings` — Org Admins only; Supervisors see read-only org info & preferences)

---

## 4. Complete Screen Specifications (All 28 Required Screens & States)

| # | Screen / State | Purpose | Main Components & Primary Actions | Mobile Layout (`375px`) | Desktop Behavior (`≥1024px`) | Loading / Error / Empty / Success States |
|---|---|---|---|---|---|---|
| **1** | **Landing Page** (`/`) | Convert visitors & showcase OJT Flow for portfolio | Hero with tagline, phone UI preview, 3 pillars (Personal First, Tamper-Evident Audit, Offline PWA), PH DTR preview, `Get Started Free` & `Sign In` CTAs | Single-column stacked hero + sticky top CTA | Split hero (copy left, interactive card preview right) + 3-col feature grid | Static fast render; redirects authenticated users straight to `/app` |
| **2** | **Registration** (`/auth/register`) | Public self-signup | Email, password + strength meter, full name, Privacy/Terms checkbox, Google OAuth button, `Create Account` | Centered full-height form card | Centered `420px` card on warm canvas | Submitting spinner; inline Zod errors; success screen *"Check your email to verify"* |
| **3** | **Login** (`/auth/login`) | Authenticate existing users | Email, password, `Forgot Password?`, Google OAuth, `Sign In` | Single-column form with bottom helper links | Centered `420px` card | Inline generic auth error (never reveals whether email exists); redirects to `/app` or onboarding |
| **4** | **Forgot Password** (`/auth/forgot-password`) | Password recovery | Email input, `Send Reset Link`, reset password confirmation screen (`/auth/reset-password`) | Single-column centered card | Centered `420px` card | Always shows generic *"If an account exists, a reset link was sent"* |
| **5** | **Initial Onboarding** (`/onboarding`) | Get a new intern productive in < 90s | 3-step progress bar: Step 1 Profile & Timezone (`Asia/Manila`), Step 2 Personal OJT Setup, Step 3 Schedule & Break Rules | Full-screen wizard with sticky bottom `Back / Continue` bar | Centered `560px` card with step rail | Validation per step; resumes incomplete step if refreshed; lands on Dashboard on finish |
| **6** | **Personal OJT Setup** (`/app/placements/new` & edit) | Create/configure Personal placements | Company name, role title, required hours, start/expected end dates, optional supervisor contact, break policy (`auto_deduct_fallback` default), daily cap, overnight toggle | Stacked form sections with collapsible "Advanced Rules" | Two-column form (Company Info left, Schedule & Calculation Rules right) | Instant live preview ("8h 00m planned/day"); toast confirmation on save |
| **7** | **Main Dashboard** (`/app`) | Daily command center | Greeting + date, **Shift Status Card** (live timer, punch CTA, sync badge), Hours Progress Bar (Credited / Pending / Remaining / %), Completion ETA, Weekly Mini-Chart, Recent Accomplishments, Reminders/Anomalies | Shift Card fills top viewport above the fold; vertical stack below | 12-col bento grid: Shift Card + Progress top row, Weekly Chart + Recent Journal bottom row | Card-level skeletons; offline banner when disconnected; empty onboarding prompt if no placement |
| **8** | **Manual Attendance** (`/app/attendance`) | Record punches & manage today's shift | Live clock (`Asia/Manila`), primary Punch button (`Time In / Break In / Break Out / Time Out`), optional punch note, prominent `Scan Org QR` button (Org placements only), Today's event list | Large thumb-zone primary CTA + segmented sub-tabs (`Today | History | Calendar`) | Two-column: Punch console left, Today's Audit Timeline right | Optimistic `<150ms` offline queue; 120s duplicate cooldown toast; post-Time-Out journal nudge |
| **9** | **QR Scanner** (`/app/attendance/scan`, M7) | Scan org rotating QR | Full-bleed camera viewfinder (`BarcodeDetector` + `@zxing/browser`), torch toggle, scan frame guide, **1-Tap Action Confirmation Sheet** | Full-screen camera modal with bottom confirm drawer | Centered camera frame (`480px`) + confirmation dialog | Offline pause state with *"Use Offline Manual Punch"* fallback; clear expired/invalid/replay banners |
| **10** | **Attendance History** (`/app/attendance/history`) | Review & filter past attendance days | Filter chips (All, Verified, Pending, Flagged, Offline, Adjustments), date range picker, grouped day rows showing In/Out, Break, Credited hrs, status pill | Compact scrollable list cards; tap row → opens Audit Drawer | Sortable data table with side Audit Timeline Drawer | Skeleton rows; empty state *"No attendance logged yet — punch in to start"*; filter-no-match reset |
| **11** | **Calendar** (`/app/attendance/calendar`) | Visual monthly/weekly attendance overview | Month/Week switcher, color+icon status dots (Present, Late, Absent, Holiday, Rest, Incomplete, Pending, Approved, Flagged), legend strip, PH holiday chips | Full-width touch calendar grid + bottom summary sheet on date tap | Split view: Calendar grid (7 cols) left + selected Date Detail panel (5 cols) right | Smooth month switch; highlights today; tapping date loads Audit Detail |
| **12** | **Daily Attendance Detail (Audit Timeline Drawer)** | Transparent proof of how a day's hours were calculated | Chronological raw events (`client_recorded_at` vs `server_received_at`), capture method badge (`Manual / QR / Offline`), break rule applied (`auto-deducted` vs `explicit`), cap/OT breakdown, adjustments list, supervisor verification log, `Adjust` / `Request Correction` CTA, linked Journal card | Swipeable bottom sheet (`85vh`) | Right-hand slide-over drawer (`480px`) | Clear strikethrough on voided duplicates; instant link to Journal for that date |
| **13** | **Correction Request / Personal Self-Adjustment** | Fix missed or mistaken punches without mutating raw history | Type selector (`Add Missing Punch`, `Override Time`, `Void Duplicate`, `Override Break`), time/value input, live recalculation preview ("Before: 0h → After: 8h 00m"), mandatory Reason (`≥10 chars`), submit CTA | Full-screen modal sheet | Centered `520px` modal | Personal Mode applies audited self-adjustment immediately; Org Mode submits `pending` request to supervisor |
| **14** | **Journal List** (`/app/journal`) | Browse, search & filter daily accomplishments | Search bar, tag filter chips (skills/projects/tech), visibility filter (`All / Private / Shared`), chronological cards with date, task excerpt, tag badges, attachment count, `New Entry` FAB | Single-column card feed with sticky search header | Filter sidebar + 2-column entry feed | Skeleton cards; empty state *"Document what you built today — it makes weekly reports effortless"* |
| **15** | **Journal Editor** (`/app/journal/:date`) | Create/edit structured daily accomplishment | Date selector, Tasks Performed, Projects/Skills/Tech tag chips, Problems & Solutions, Reflections, Attachment uploader (compressed `≤2 MB`, max 3, online-only), explicit `Private / Shareable` toggle (default `Private`; enabled in **both** Personal Mode for `/verify/:token` links and Org Mode for assigned supervisors), Supervisor Comments thread (Org Mode when `Shareable`) | Full-screen editor with sticky Save/Draft status bar | Centered `760px` writing canvas + right metadata/comments rail | Autosave draft indicator; offline badge *"Saved offline — attachments available online"*; version conflict Merge Modal |
| **16** | **OJT Analytics** (`/app/reports/analytics`, M9) | Visualize progress & simulate completion | Required vs. Credited vs. Pending stacked progress, Recharts weekly/monthly hours bar chart, punctuality trend, **Holiday-Aware Completion Simulator** ("Add Saturdays?" toggle), top skills/tech frequency | Stacked chart cards with horizontal scroll safety | 2×2 analytics grid | Skeleton charts; displays informative minimum-data prompt if `< 3` workdays logged |
| **17** | **DTR Preview** (`/app/reports/dtr`) | Inspect printable DTR before exporting | Placement selector, period picker (cutoff / month / custom), template picker (`PH CSC Form 48`, `Standard DTR`, `Weekly Accomplishment`), live paginated A4/Letter preview with signature blocks & non-official disclaimer | Pinch-friendly scaled sheet preview + sticky bottom `Export` bar | Split screen: configuration controls left (`340px`), live sheet preview right | Lazy-load spinner for PDF engine; warns clearly if range includes `incomplete` or `pending` days |
| **18** | **Report Exports & Verification Links** (`/app/reports`) | Export PDF/Excel/CSV & manage share links | Report type cards (DTR, Weekly, Monthly, Summary, Calendar, Accomplishment), format buttons (`PDF`, `Excel .xlsx`, `CSV`), template customizer, M9/M10 **Verification Share Links** list (`Create Link`, `Copy`, `Revoke`) | Vertical card stack with clear action buttons | 2-column export hub + table of active share links | Per-button generating spinner; instant download toast; clear error fallback if export fails |
| **19** | **Profile** (`/app/profile`) | Manage personal identity & placements | Avatar/initials, full name, email, school/course/student ID, Placement Switcher & Manager (`Personal` / `Org-Linked`), Organization memberships card | Clean stacked profile sections | Centered `720px` settings container | Optimistic profile save toast; clear badge differentiating Personal vs Org placements |
| **20** | **Settings** (`/app/settings`) | Configure app preferences, privacy & data rights | Theme (`Light / Dark / System`), Default Timezone, Notification & Reminder toggles (plus opt-in Web Push status), **Export All Data (JSON/CSV)**, Leave Organization, **Delete Account**, Sign Out (warns if unsynced offline items exist!) | Grouped settings list (iOS-style clarity) | Tabbed vertical settings layout (`General | Notifications | Privacy & Data`) | Destructive confirmation modals requiring explicit re-confirmation for Leave Org & Delete Account |
| **21** | **Supervisor Dashboard** (`/org/:slug`, M8) | Monitor assigned interns at a glance | KPI strip (Assigned Interns, Pending Approvals, Open Correction Requests, Flagged/Anomalies), Assigned Interns status list (`Clocked In`, `Pending Review`, `Flagged`), quick `Review Queue` CTA | Stacked KPI grid + priority review cards | 12-col dashboard: KPI row + Pending Queue table + Intern Activity feed | Scoped strictly to assigned interns; clear empty state if no interns assigned yet |
| **22** | **Intern Management** (`/org/:slug/interns`, M8) | Inspect assigned interns & manage assignments (Admin) | Searchable intern list with progress %, hours approved vs. pending, assigned supervisor badge; Org Admin sees `Invite Member` & `Assign Supervisor` actions | Filterable roster cards | Data table with slide-over Intern Detail Drawer (Attendance, DTR, Shared Journals ONLY) | Clear privacy callout: *"Private journal entries are hidden unless shared by the intern"* |
| **23** | **Attendance Verification** (`/org/:slug/approvals`, M8) | Review & approve/flag attendance and corrections | Tabs: `Pending Periods (Day/Week)` & `Correction Requests`; expandable Audit Timeline showing raw punches, offline drift flags, before/after diff; `Approve` / `Flag` (mandatory comment) actions | Card-by-card swipe/tap review flow | Master-detail split: review queue left, full Audit Timeline + Approve/Flag panel right | Atomic button loading state; instant badge update + notification dispatched to intern |
| **24** | **Organization Settings & Kiosk QR** (`/org/:slug/settings`, M7–M8) | Configure org workspace, schedules, invites & QR kiosk | Org profile, review cadence (`daily | weekly`), default schedule/holidays, Member & Invite manager, **QR Session Manager & Full-Screen Rotating Kiosk Mode** | Stacked admin sections + full-screen Kiosk launch | Tabbed org console (`General | Members & Invites | QR Kiosk | Policies & Audit`) | Kiosk mode shows high-contrast QR, countdown ring, auto-refresh, and one-tap `Revoke Session` |
| **25** | **Error States** | Recover gracefully from runtime/API/permission failures | Root Error Boundary, route-level error panel, inline field validation, `403 Unauthorized` / `404 Not Found` pages | Centered calm illustration/icon + plain-language explanation + `Retry` / `Go Home` | Same centered max-`440px` panel | Never exposes raw stack traces or database schema errors to end users |
| **26** | **Empty States** | Guide next action without feeling broken | Contextual Lucide icon, 1-sentence explanation, 1 primary CTA (e.g., *"Add your first OJT placement"*, *"No shared journal entries yet"*) | Centered vertical empty card | Centered inside content area | Always actionable; never a blank white void |
| **27** | **Offline States** | Communicate connectivity & sync truth honestly | Persistent amber `Offline • N unsynced` header pill, **Pending Queue Drawer**, **Journal Merge Conflict Modal**, offline-disabled states on QR & Attachments | Compact top status pill (never covers Shift Card CTA) + bottom Pending Drawer | Top bar status pill + right-side Sync Drawer | Immediate updates on `online`/`offline` events; manual `Sync Now` button always reachable |
| **28** | **Loading States** | Prevent layout shift & communicate fast perceived speed | Geometry-matched skeleton cards/rows (never blank white spinners for full screens), inline button spinners, subtle top progress bar on route transitions | Mobile-proportioned card skeletons | Matching grid/table skeletons | Respects `prefers-reduced-motion` (static subtle tint instead of pulsing shimmer when reduced) |
