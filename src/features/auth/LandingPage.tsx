import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Coffee,
  FileSpreadsheet,
  Lock,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useTheme } from '@/components/ui/ThemeProvider';

type SandboxState = 'idle' | 'working' | 'on_break' | 'wrapped';

interface DemoEvent {
  id: number;
  label: string;
  time: string;
}

function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatNowShort(): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date());
}

function InteractiveShiftCard() {
  const [state, setState] = useState<SandboxState>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

  useEffect(() => {
    if (state !== 'working') {
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  const appendEvent = (label: string) => {
    setEvents((prev) => [...prev, { id: prev.length + 1, label, time: formatNowShort() }]);
  };

  const handleTimeIn = () => {
    setState('working');
    setNudgeDismissed(false);
    appendEvent('Time In • Self-Logged');
  };

  const handleBreakToggle = () => {
    if (state === 'working') {
      setState('on_break');
      appendEvent('Break In');
    } else if (state === 'on_break') {
      setState('working');
      appendEvent('Break Out');
    }
  };

  const handleTimeOut = () => {
    setState('wrapped');
    appendEvent('Time Out • Server-Stamped');
  };

  const handleReset = () => {
    setState('idle');
    setElapsedSeconds(0);
    setEvents([]);
    setNudgeDismissed(false);
  };

  const statusMeta: Record<SandboxState, { label: string; bg: string; fg: string }> = {
    idle: {
      label: 'Not Clocked In',
      bg: 'var(--bg-subtle)',
      fg: 'var(--text-secondary)',
    },
    working: {
      label: 'Clocked In • Self-Logged',
      bg: 'var(--status-self-bg)',
      fg: 'var(--status-self-fg)',
    },
    on_break: {
      label: 'On Break',
      bg: 'var(--status-pending-bg)',
      fg: 'var(--status-pending-fg)',
    },
    wrapped: {
      label: 'Shift Wrapped',
      bg: 'var(--status-verified-bg)',
      fg: 'var(--status-verified-fg)',
    },
  };

  const currentStatus = statusMeta[state];

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Interactive 5-second shift loop
            </p>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Software Engineering OJT • Asia/Manila
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
            style={{ backgroundColor: currentStatus.bg, color: currentStatus.fg }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: currentStatus.fg }}
            />
            {currentStatus.label}
          </span>
        </div>

        <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Elapsed work time</p>
              <p className="tabular-nums mt-1 text-[32px] font-semibold leading-9 tracking-tight text-[var(--text-primary)]">
                {formatDuration(elapsedSeconds)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[var(--text-secondary)]">Placement progress</p>
              <p className="tabular-nums mt-1 text-sm font-semibold text-[var(--text-primary)]">
                216.0 / 486 hrs
              </p>
              <p className="tabular-nums text-xs text-[var(--text-muted)]">44.4% rendered</p>
            </div>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div className="h-full w-[44.4%] rounded-full bg-[var(--accent-primary)]" />
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {state === 'idle' && (
            <Button onClick={handleTimeIn} className="flex-1">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Time In
            </Button>
          )}

          {(state === 'working' || state === 'on_break') && (
            <>
              <Button variant="secondary" onClick={handleBreakToggle} className="flex-1">
                <Coffee className="h-4 w-4" aria-hidden="true" />
                {state === 'working' ? 'Start Break' : 'Resume Shift'}
              </Button>
              <Button onClick={handleTimeOut} className="flex-1">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Time Out
              </Button>
            </>
          )}

          {state === 'wrapped' && (
            <Button variant="secondary" onClick={handleReset} className="w-full">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset interactive preview
            </Button>
          )}
        </div>

        {state === 'wrapped' && !nudgeDismissed && (
          <div className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--status-self-bg)]/45 p-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-medium text-[var(--text-primary)]">
                Shift wrapped ({formatDuration(elapsedSeconds)}). Log today&apos;s accomplishment?
              </p>
              <p className="text-[var(--text-secondary)]">
                Private by default — ready whenever you export your weekly narrative report.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNudgeDismissed(true)}
              className="min-h-11 shrink-0 px-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-primary)]">Immutable Audit Log</span>
            <span className="text-[var(--text-muted)]">Append-only preview</span>
          </div>
          {events.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Tap <strong>Time In</strong> above to see how punches record without overwriting prior
              events.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between rounded-[8px] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-[var(--text-primary)]">{ev.label}</span>
                  <span className="tabular-nums text-[var(--text-secondary)]">{ev.time}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

const SAMPLE_DTR_ROWS = [
  { day: '01 Mon', timeIn: '08:02 AM', breakNote: '60m Auto', timeOut: '05:05 PM', hrs: '8h 00m', status: 'Self-Logged' },
  { day: '02 Tue', timeIn: '07:56 AM', breakNote: '60m Explicit', timeOut: '05:01 PM', hrs: '8h 00m', status: 'Self-Logged' },
  { day: '03 Wed', timeIn: '08:11 AM', breakNote: '60m Auto', timeOut: '05:12 PM', hrs: '8h 00m', status: 'Offline *' },
  { day: '04 Thu', timeIn: '08:00 AM', breakNote: '60m Auto', timeOut: '05:00 PM', hrs: '8h 00m', status: 'Adjusted †' },
];

export function LandingPage() {
  const { user, isLoading } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();

  if (!isLoading && user) {
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="safe-top safe-bottom min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold">
            <BrandMark className="h-8 w-8" />
            <span>OJT Flow</span>
          </Link>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
            <Button variant="ghost" asChild className="hidden sm:inline-flex">
              <Link to="/auth/login">Sign In</Link>
            </Button>
            <Button asChild>
              <Link to="/auth/register">Get Started Free</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-10 sm:px-6 sm:py-16">
        {/* Hero */}
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
              Personal-first OJT PWA • Multi-user &amp; org ready
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-semibold leading-tight tracking-tight text-[var(--text-primary)] sm:text-[42px] sm:leading-[1.12]">
                Your internship. Your hours. Your progress.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
                Log daily attendance in five seconds, keep working when Wi-Fi drops, write private
                accomplishment notes, and export clean Philippine CSC Form 48-style DTRs — without
                waiting for your host company to onboard.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild className="sm:px-6">
                <Link to="/auth/register">
                  Get Started Free
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button variant="secondary" asChild className="sm:px-6">
                <Link to="/auth/login">Sign In</Link>
              </Button>
            </div>

            <p className="text-xs text-[var(--text-muted)]">
              Private by default • Zero GPS tracking • Free personal mode forever
            </p>
          </div>

          <div className="lg:col-span-6">
            <InteractiveShiftCard />
          </div>
        </section>

        {/* Three Pillars */}
        <section aria-labelledby="pillars-heading" className="space-y-6">
          <div className="space-y-1">
            <h2 id="pillars-heading" className="text-lg font-semibold tracking-tight">
              Built like a calm daily tool, engineered like an audit ledger
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Every rule is deterministic, transparent, and private by default.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold">Personal-First &amp; Private</h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Start tracking your 486h, 500h, or 600h internship solo. Every placement and
                  accomplishment entry is protected by PostgreSQL Row Level Security and stays
                  private unless you explicitly share it.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold">Tamper-Evident Audit Trail</h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Raw punches are append-only. Overnight shifts, break policies, adjustments, and
                  optional supervisor approvals layer cleanly so every minute on your DTR is
                  provable.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]">
                  <WifiOff className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold">Honest Offline PWA</h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Install on Android or iOS, punch in on spotty commutes, and sync automatically
                  when back online. Offline actions are always labeled honestly — never falsely
                  shown as server-verified.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* PH CSC Form 48 Miniature Preview */}
        <section aria-labelledby="dtr-preview-heading" className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              Print-ready PH OJT exports
            </div>
            <h2 id="dtr-preview-heading" className="text-xl font-semibold tracking-tight">
              From daily punches to clean CSC Form 48-style DTRs
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Generate PDF, styled Excel (<code className="font-mono">.xlsx</code>), and UTF-8 CSV
              reports right on your device. Credited and pending hours are always separated cleanly
              with transparent offline (<code className="font-mono">*</code>) and adjustment (
              <code className="font-mono">†</code>) footnotes.
            </p>
          </div>

          <Card className="overflow-hidden lg:col-span-7">
            <CardContent className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-5 py-3.5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    Daily Time Record (OJT) — Sample Preview
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    CSC Form 48-Style Layout • Asia/Manila (UTC+08:00)
                  </p>
                </div>
                <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--status-self-fg)]">
                  Self-Logged
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                      <th className="px-4 py-2.5 font-medium">Date</th>
                      <th className="px-3 py-2.5 font-medium">Shift In</th>
                      <th className="px-3 py-2.5 font-medium">Break</th>
                      <th className="px-3 py-2.5 font-medium">Shift Out</th>
                      <th className="px-3 py-2.5 font-medium">Credited</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {SAMPLE_DTR_ROWS.map((row) => (
                      <tr key={row.day}>
                        <td className="tabular-nums whitespace-nowrap px-4 py-2.5 font-medium">
                          {row.day}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-[var(--text-secondary)]">
                          {row.timeIn}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-[var(--text-secondary)]">
                          {row.breakNote}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-[var(--text-secondary)]">
                          {row.timeOut}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-semibold">
                          {row.hrs}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-[var(--text-secondary)]">
                          {row.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-3 text-xs">
                <div className="flex gap-4">
                  <span>
                    Credited:{' '}
                    <strong className="tabular-nums text-[var(--text-primary)]">32h 00m</strong>
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    Pending: <strong className="tabular-nums">0h 00m</strong>
                  </span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Reference document — not an official HR/government form unless signed.
                </span>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <BrandMark className="h-5 w-5" />
            <span>OJT Flow — Personal-first internship management</span>
          </div>
          <nav aria-label="Footer" className="flex items-center gap-5">
            <Link to="/privacy" className="hover:text-[var(--text-primary)] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[var(--text-primary)] hover:underline">
              Terms of Use
            </Link>
            <Link to="/auth/login" className="hover:text-[var(--text-primary)] hover:underline">
              Sign In
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
