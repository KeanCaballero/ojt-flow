import {
  CheckCircle2,
  Clock,
  Coffee,
  Moon,
  RotateCcw,
  Sun,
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
    appendEvent('Time In (Self-Logged)');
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
    appendEvent('Time Out (Server-Stamped)');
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
      label: 'Clocked In',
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
    <Card className="overflow-hidden rounded-[18px] shadow-[0_18px_40px_-24px_rgba(22,24,22,0.14)]">
      <CardContent className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Software Engineering OJT
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Asia/Manila interactive shift preview
            </p>
          </div>
          <span
            className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: currentStatus.bg, color: currentStatus.fg }}
          >
            {currentStatus.label}
          </span>
        </div>

        <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Elapsed work time</p>
              <p className="tabular-nums mt-1.5 text-[36px] font-semibold leading-none tracking-tight text-[var(--text-primary)]">
                {formatDuration(elapsedSeconds)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[var(--text-secondary)]">486h requirement</p>
              <p className="tabular-nums mt-1 text-sm font-semibold text-[var(--text-primary)]">
                216.0 / 486 hrs
              </p>
            </div>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div className="h-full w-[44.4%] rounded-full bg-[var(--accent-primary)]" />
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {state === 'idle' && (
            <Button onClick={handleTimeIn} className="h-12 flex-1 rounded-[12px]">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Time In
            </Button>
          )}

          {(state === 'working' || state === 'on_break') && (
            <>
              <Button
                variant="secondary"
                onClick={handleBreakToggle}
                className="h-12 flex-1 rounded-[12px]"
              >
                <Coffee className="h-4 w-4" aria-hidden="true" />
                {state === 'working' ? 'Start Break' : 'Resume Shift'}
              </Button>
              <Button onClick={handleTimeOut} className="h-12 flex-1 rounded-[12px]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Time Out
              </Button>
            </>
          )}

          {state === 'wrapped' && (
            <Button variant="secondary" onClick={handleReset} className="h-12 w-full rounded-[12px]">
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
                Private by default — ready whenever you export your weekly report.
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
            <span className="font-medium text-[var(--text-primary)]">Immutable audit log</span>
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
                  className="flex items-center justify-between rounded-[8px] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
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

const EDITORIAL_STEPS = [
  {
    num: '01',
    title: 'Five-second attendance',
    desc: 'Works offline on commutes, pairs overnight shifts cleanly, and never overwrites raw timestamps.',
  },
  {
    num: '02',
    title: 'Private daily journal',
    desc: 'Compressed proof screenshots and reflections stay private by default until you choose to share.',
  },
  {
    num: '03',
    title: 'Coordinator-ready DTRs',
    desc: 'Export vector CSC Form 48 PDFs, Excel-safe CSVs, or revocable read-only verification links.',
  },
] as const;

export function LandingPage() {
  const { user, isLoading } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();

  if (!isLoading && user) {
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="safe-top safe-bottom min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Minimal Edge-Aligned Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-[72px] max-w-[1180px] items-center justify-between px-4 sm:px-8">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-[15px] font-semibold tracking-tight">
            <BrandMark className="h-8 w-8" />
            <span>OJT Flow</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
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
              <Link to="/auth/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link to="/auth/register">Get started free</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-4 sm:px-8">
        {/* Editorial Ledger Hero */}
        <section className="grid items-center gap-10 py-12 lg:grid-cols-12 lg:gap-14 lg:py-16">
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <h1 className="font-display animate-editorial-in break-words text-[40px] font-medium leading-[1.06] tracking-[-0.025em] text-[var(--text-primary)] sm:text-[54px]">
              Every internship hour, recorded and provable.
            </h1>

            <p className="animate-editorial-delay-1 max-w-[460px] text-[17px] leading-relaxed text-[var(--text-secondary)]">
              Clock in offline in five seconds, keep private daily notes, and export clean
              Philippine CSC Form 48 DTRs.
            </p>

            <div className="animate-editorial-delay-2 flex flex-col gap-3 pt-1 sm:flex-row">
              <Button asChild className="h-11 px-6">
                <Link to="/auth/register">Start tracking free</Link>
              </Button>
              <Button variant="secondary" asChild className="h-11 px-6">
                <Link to="/auth/login">Sign in</Link>
              </Button>
            </div>

            {/* Real Product Facts Rule */}
            <dl className="grid grid-cols-3 gap-4 border-t border-[var(--border-hairline)] pt-5">
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Privacy model</dt>
                <dd className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  Private by default
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Export format</dt>
                <dd className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  CSC Form 48 PDF
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">Offline mode</dt>
                <dd className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  IndexedDB sync
                </dd>
              </div>
            </dl>
          </div>

          <div className="animate-editorial-delay-1 min-w-0 lg:col-span-6">
            <InteractiveShiftCard />
          </div>
        </section>

        {/* Numbered 01 / 02 / 03 Editorial Rule Strip */}
        <section
          aria-labelledby="workflow-heading"
          className="border-t border-[var(--border-hairline)] py-12"
        >
          <h2 id="workflow-heading" className="sr-only">
            How OJT Flow works
          </h2>
          <div className="grid gap-8 md:grid-cols-3">
            {EDITORIAL_STEPS.map((step) => (
              <div key={step.num} className="space-y-2">
                <p className="font-display tabular-nums text-[26px] leading-none text-[var(--accent-primary)]">
                  {step.num}
                </p>
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Real CSC Form 48 Miniature DTR Preview */}
        <section
          aria-labelledby="dtr-preview-heading"
          className="grid items-center gap-8 border-t border-[var(--border-hairline)] py-14 lg:grid-cols-12"
        >
          <div className="space-y-3 lg:col-span-5">
            <h2
              id="dtr-preview-heading"
              className="font-display text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-[var(--text-primary)]"
            >
              From daily punches to clean CSC Form 48 DTRs.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Generate vector PDFs, Excel-safe UTF-8 CSVs, or share a revocable verification link
              with your coordinator. Credited, pending, offline, and adjusted hours are always
              labeled honestly.
            </p>
            <div className="pt-2">
              <Button variant="secondary" asChild>
                <Link to="/auth/register">Try it with your placement</Link>
              </Button>
            </div>
          </div>

          <Card className="overflow-hidden rounded-[16px] lg:col-span-7">
            <CardContent className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-5 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Daily Time Record (OJT) sample preview
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    CSC Form 48 layout in Asia/Manila (UTC+08:00)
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
                  Reference preview — official when signed by supervisor.
                </span>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] py-8">
        <div className="mx-auto flex max-w-[1180px] flex-col items-center justify-between gap-4 px-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:px-8">
          <div className="flex items-center gap-2">
            <BrandMark className="h-5 w-5" />
            <span>OJT Flow</span>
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
