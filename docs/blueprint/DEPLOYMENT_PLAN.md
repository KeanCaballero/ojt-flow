# OJT Flow — Deployment, Free-Tier Guardrails & Privacy Operations Plan

> **Blueprint Notice:** No cloud resources, credentials, or deployments are created during the blueprint phase. Production deployment occurs only in M10 after explicit authorization.

---

## 1. Deployment Topology

- **Frontend Hosting:** **Vercel (Hobby / Free Tier initially)**
  - Git-connected deployments: `main` → Production; feature branches / PRs → isolated Preview URLs.
  - Build command: `npm run build`; Output directory: `dist`.
  - SPA routing + strict security headers configured in `vercel.json` (rewrites all non-asset routes to `/index.html`, sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()`).
- **Backend Platform:** **Supabase (Free Tier initially; separate Dev/Staging and Production projects)**
  - PostgreSQL 15+ database, Auth (Email/Password + optional Google OAuth), Private Storage (`ojt-attachments`), and Deno Edge Functions.
  - Local development runs 100% locally via **Supabase CLI + Docker** — never point local tests at production credentials!

---

## 2. Environment Variable Contract

| Variable | Location | Public or Secret? | Purpose |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Vercel Env (Build/Runtime) | Public (Client-Safe) | Supabase project API URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vercel Env (Build/Runtime) | Public (Client-Safe) | Supabase publishable/anon key (RLS-guarded) |
| `VITE_APP_URL` | Vercel Env | Public (Client-Safe) | Canonical app origin for auth redirects & `/verify` URLs |
| `VITE_VAPID_PUBLIC_KEY` | Vercel Env (M6/M9) | Public (Client-Safe) | Web Push subscription public key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Supabase Edge Secrets ONLY** | **STRICT SECRET** | Privileged server writes inside verified Edge Functions |
| `VAPID_PRIVATE_KEY` | **Supabase Edge Secrets ONLY** (M6/M9) | **STRICT SECRET** | Signing Web Push deliveries |
| `IP_HASH_SALT` | **Supabase Edge Secrets ONLY** | **STRICT SECRET** | Rotating salt for anonymized rate-limit IP hashes |
| `SUPABASE_ACCESS_TOKEN` | GitHub Actions CI ONLY (scoped PAT) | **STRICT SECRET** | Deploying migrations/functions in CI (never classic full-account token!) |

**Hard Rule:** Never commit `.env`, `.env.local`, or any secret key. Ship `.env.example` with empty placeholder keys only.

---

## 3. Free-Tier Quotas, Known Caveats & Upgrade Triggers

Never assume free tiers are unlimited or permanent. OJT Flow is engineered to fit comfortably inside free limits for personal + classmate + portfolio usage, with explicit operational thresholds:

| Platform | Resource / Caveat | Free-Tier Ceiling (Verify Current Pricing Before Launch) | OJT Flow Mitigation Built Into Blueprint | Upgrade Trigger |
|---|---|---|---|---|
| **Supabase Free** | **7-Day Inactivity Auto-Pause** | Free projects pause after ~7 consecutive days with zero DB/API traffic | Active personal OJT usage keeps it awake; for portfolio dormancy periods, either upgrade to Pro (`$25/mo`) or run an explicit scheduled health check (documented clearly — never violate ToS). Display friendly "Waking backend…" retry message if cold. | Public beta launch or continuous portfolio uptime requirement |
| **Supabase Free** | Database Size | 500 MB | Lean normalized schema, no base64 blobs in DB, prune stale `qr_scan_attempts` > 180d & read notifications > 90d | `> 350 MB` used (~70%) |
| **Supabase Free** | File Storage | 1 GB | Client-side WebP/JPEG compression (`max 1600px`, `≤ 2 MB`), max 3 files/entry, automatic Storage purge on attachment/account deletion | `> 700 MB` used (~70%) |
| **Supabase Free** | Edge Function Invocations | 500,000 / month | Direct PostgREST + RLS handles ~90% of reads/writes; Kiosk QR rotates deterministically via HMAC without polling DB every second; offline sync batches up to 50 events/call | `> 350k / month` |
| **Supabase Free** | Auth Email Sending (Built-in SMTP) | Very low hourly rate limit (suitable only for dev/few friends) | Sufficient for personal use + small friend group; configure a free-tier custom SMTP provider (e.g., Resend / Postmark / Brevo) in Supabase Auth before public beta! | Opening public registration in M10 |
| **Supabase Free** | Backups | No automated Point-in-Time Recovery (PITR) on Free Tier | Scheduled encrypted `pg_dump` export script for personal/beta backups + user self-service JSON/CSV export; upgrade to Pro for daily backups/PITR before public org onboarding | First paying or external company org onboarding |
| **Vercel Hobby** | Bandwidth & Commercial Use | 100 GB bandwidth / month; **Hobby is non-commercial** | Lazy-loaded export/chart bundles + Workbox static precaching minimize egress | Monetization / commercial org launch → Vercel Pro |

---

## 4. Backup, Recovery & Incident Readiness

- **Pre-Public (Personal + Fellow Interns):**
  - Weekly encrypted schema+data backup workflow (run manually or via private GitHub Action using `pg_dump` to private encrypted storage, never stored in git).
  - Interns can always download their own complete JSON/CSV/PDF archive from Settings in 1 click.
- **Public Readiness (M10+):**
  - Enable Supabase Pro automated daily backups (and PITR when organizations rely on compliance records).
  - Documented recovery drill: restore backup into a staging Supabase project and verify row counts, RLS policies, and Attendance Engine totals match.

---

## 5. Privacy & Philippine Data Privacy Act (RA 10173) Operational Checklist

> **Legal Disclaimer:** Technical architecture and documentation support responsible data stewardship under the **Philippine Data Privacy Act of 2012 (Republic Act No. 10173)** and its IRR, but **do not constitute legal advice or a guarantee of legal compliance**. Before commercial or institutional deployment, consult qualified legal counsel / a Data Protection Officer (DPO).

| DPA Principle | OJT Flow Technical & Operational Implementation |
|---|---|
| **Transparency & Informed Consent** | Clear, plain-language Privacy Policy & Terms of Use presented at signup (`privacy_accepted_at` timestamped); separate explicit consent modal before linking a Personal placement to an Organization. |
| **Legitimate Purpose & Proportionality (Data Minimization)** | Collects only essential OJT fields (name, email, optional school/company info, attendance punches, user-entered journals). **Zero continuous GPS tracking, zero biometrics/facial recognition, zero hidden telemetry.** |
| **Security Safeguards** | TLS in transit, Supabase encryption at rest, Forced PostgreSQL RLS, private signed-URL Storage, strict CSP/Permissions-Policy headers, short-lived JWTs, immutable `audit_logs`, and local IndexedDB wipe on sign-out. |
| **Right to Access & Data Portability** | Self-service one-click full personal data export (JSON + CSV + DTR PDFs) built into Settings. |
| **Right to Erasure vs. Audit Integrity** | Self-service `delete-account` Edge Function hard-deletes all personal placements, private journals, attachments, and profile PII; anonymizes PII (`"Deleted Intern"`) on any retained Org-verified attendance audit records (disclosed upfront before joining an Org). |
| **Data Retention Policy** | Configurable organization retention window (default 365 days after placement completion), automated cleanup of expired `organization_invitations` and `verification_share_links`, and user-controlled deletion of personal records. |
| **Breach Response Basics** | Contact email published in Privacy Policy; immutable `audit_logs` enable rapid scope determination; Supabase session revocation & secret rotation runbook prepared before M10 launch. |
