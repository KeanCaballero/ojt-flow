import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/ui/BrandMark';
import { Card, CardContent } from '@/components/ui/Card';

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <Link to="/" className="inline-flex items-center gap-2.5 text-sm font-semibold">
            <BrandMark className="h-7 w-7" />
            <span>OJT Flow</span>
          </Link>
          <Link
            to="/auth/register"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--accent-primary)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to sign up
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Privacy Policy</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Version 1.0 • Effective December 24, 2026
            </p>
          </div>
        </div>

        <Card>
          <CardContent className="space-y-6 text-sm leading-relaxed text-[var(--text-secondary)]">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                1. Data Minimization &amp; Private by Default
              </h2>
              <p>
                OJT Flow collects only the information required to track your internship attendance,
                rendered hours, and accomplishment logs (such as your name, email address, optional
                school/company details, attendance timestamps, and user-written journal entries).
              </p>
              <p>
                <strong className="text-[var(--text-primary)]">
                  We do not collect continuous GPS location, biometrics, or facial recognition data.
                </strong>{' '}
                Your personal placements and accomplishment journal entries are private by default
                and are never shared with another user or company unless you explicitly opt in.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                2. Personal Mode vs. Organization Mode
              </h2>
              <p>
                In Personal Mode, only you can access your records. If you later choose to accept an
                organization invitation and explicitly link a placement, your assigned supervisor
                and organization administrator can view attendance and audit logs for that linked
                placement only. Private journal entries remain strictly hidden unless you toggle an
                individual entry to <code className="font-mono">Shareable</code>.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                3. Security Safeguards &amp; Offline Safety
              </h2>
              <p>
                All accounts are protected by PostgreSQL Row Level Security (RLS), encrypted
                transport (TLS), private signed-URL storage for attachments, and local browser cache
                isolation that clears offline data upon sign-out.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                4. Data Portability, Erasure &amp; Philippine RA 10173 Notice
              </h2>
              <p>
                OJT Flow is designed around the transparency, proportionality, and security
                principles of the Philippine Data Privacy Act of 2012 (Republic Act No. 10173). When
                deleting an account, personal placements, private journals, and attachments are
                hard-deleted; if you participated in an organization workspace, organization-verified
                attendance audit logs may be retained in anonymized form with personal identifiers
                scrubbed.
              </p>
              <p className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-xs">
                <strong>Disclaimer:</strong> This policy explains OJT Flow&apos;s technical privacy
                practices and does not constitute formal legal advice or a legal compliance
                certification.
              </p>
            </section>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
