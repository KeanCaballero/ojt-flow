import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Cloud,
  Coffee,
  Lock,
  LogOut,
  Moon,
  Play,
  PlayCircle,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/components/ui/ThemeProvider';
import { PwaInstallPrompt } from '@/features/pwa/PwaInstallPrompt';
import { cn } from '@/lib/cn';
import { useReveal } from '@/lib/useReveal';

type SandboxState = 'idle' | 'working' | 'on_break' | 'wrapped';
type PreviewTab = 'shift' | 'journal' | 'dtr';

const RING_CIRCUMFERENCE = 2 * Math.PI * 32; // ~201.06

function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function InteractiveWorkspaceShowcase() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('shift');
  const [shiftState, setShiftState] = useState<SandboxState>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [ringAnimated, setRingAnimated] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setRingAnimated(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (shiftState !== 'working') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [shiftState]);

  const baseHours = 216.0 + elapsedSeconds / 3600;
  const pct = Math.min(100, (baseHours / 486) * 100);
  const ringOffset = ringAnimated
    ? RING_CIRCUMFERENCE * (1 - pct / 100)
    : RING_CIRCUMFERENCE;

  const statusMeta: Record<
    SandboxState,
    { label: string; badgeBg: string; badgeFg: string; dotColor: string; pulse: boolean }
  > = {
    idle: {
      label: 'Ready · Tap Time In to test',
      badgeBg: 'var(--bg-subtle)',
      badgeFg: 'var(--text-secondary)',
      dotColor: 'var(--text-muted)',
      pulse: false,
    },
    working: {
      label: 'Clocked In · Active shift',
      badgeBg: 'var(--status-approved-bg)',
      badgeFg: 'var(--status-approved-fg)',
      dotColor: 'var(--status-approved-fg)',
      pulse: true,
    },
    on_break: {
      label: 'On break · Paused',
      badgeBg: 'var(--status-pending-bg)',
      badgeFg: 'var(--status-pending-fg)',
      dotColor: 'var(--status-pending-fg)',
      pulse: false,
    },
    wrapped: {
      label: 'Shift Wrapped · Saved to DTR',
      badgeBg: 'var(--status-self-bg)',
      badgeFg: 'var(--status-self-fg)',
      dotColor: 'var(--status-self-fg)',
      pulse: false,
    },
  };

  const currentStatus = statusMeta[shiftState];

  return (
    <div
      id="preview"
      className="animate-hero-delay-4 overflow-hidden rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_20px_50px_-28px_rgba(24,24,27,0.16)]"
    >
      {/* Workspace Window Chrome + Interactive 3-Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-2.5 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-hairline)]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-hairline)]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-hairline)]" aria-hidden="true" />
          <span className="ml-2 text-xs font-medium text-[var(--text-secondary)]">
            ojt-flow.vercel.app · Personal Workspace
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Interactive product preview tabs"
          className="inline-flex items-center gap-1 rounded-[10px] bg-[var(--bg-canvas)]/60 p-1"
        >
          {(
            [
              { id: 'shift', label: 'Live Shift Timer' },
              { id: 'journal', label: 'Accomplishment Journal' },
              { id: 'dtr', label: 'Philippine DTR' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'pressable min-h-9 rounded-[8px] px-3 text-xs font-medium transition-colors duration-150',
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Panel 1: Live Shift Timer */}
      {activeTab === 'shift' && (
        <div
          key="pv-shift"
          className="animate-panel-in grid grid-cols-1 items-center gap-7 p-6 sm:p-8 lg:grid-cols-12"
        >
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150"
                style={{ backgroundColor: currentStatus.badgeBg, color: currentStatus.badgeFg }}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    currentStatus.pulse && 'animate-live-dot',
                  )}
                  style={{ backgroundColor: currentStatus.dotColor }}
                  aria-hidden="true"
                />
                {currentStatus.label}
              </span>
              <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                Asia/Manila · Metro Civic &amp; Operations PH
              </span>
            </div>

            <div className="tabular-nums text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[48px]">
              {formatDuration(elapsedSeconds)}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {shiftState === 'idle' && (
                <Button onClick={() => setShiftState('working')} className="px-5">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  Time In
                </Button>
              )}

              {(shiftState === 'working' || shiftState === 'on_break') && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setShiftState((prev) => (prev === 'working' ? 'on_break' : 'working'))
                    }
                  >
                    {shiftState === 'working' ? (
                      <>
                        <Coffee className="h-4 w-4" aria-hidden="true" />
                        Start break
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" aria-hidden="true" />
                        Resume shift
                      </>
                    )}
                  </Button>
                  <Button onClick={() => setShiftState('wrapped')}>
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Time Out
                  </Button>
                </>
              )}

              {shiftState === 'wrapped' && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShiftState('idle');
                    setElapsedSeconds(0);
                  }}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reset preview
                </Button>
              )}
            </div>
          </div>

          {/* Apple-Health-inspired Progress Ring Card */}
          <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-5 lg:col-span-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Required OJT Hours</p>
              <p className="tabular-nums text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {baseHours.toFixed(1)}h{' '}
                <span className="text-sm font-normal text-[var(--text-secondary)]">/ 486h</span>
              </p>
              <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                {Math.max(0, 486 - baseHours).toFixed(1)}h remaining · Expected completion: Feb 18
              </p>
            </div>

            <svg
              width="76"
              height="76"
              viewBox="0 0 76 76"
              className="shrink-0"
              aria-label={`${Math.round(pct)} percent completed`}
            >
              <circle
                cx="38"
                cy="38"
                r="32"
                fill="none"
                stroke="var(--border-hairline)"
                strokeWidth="6"
              />
              <circle
                cx="38"
                cy="38"
                r="32"
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="6"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
                transform="rotate(-90 38 38)"
                className="ring-progress"
              />
              <text
                x="38"
                y="42"
                textAnchor="middle"
                className="tabular-nums fill-[var(--text-primary)] text-[13px] font-semibold"
              >
                {Math.round(pct)}%
              </text>
            </svg>
          </div>
        </div>
      )}

      {/* Tab Panel 2: Accomplishment Journal */}
      {activeTab === 'journal' && (
        <div
          key="pv-journal"
          className="animate-panel-in grid grid-cols-1 items-start gap-6 p-6 sm:p-8 lg:grid-cols-12"
        >
          <div className="space-y-2.5 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                Thu, Dec 24, 2026
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-self-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--status-self-fg)]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Private entry
              </span>
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Completed weekly operations audit &amp; handover report
            </h3>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Assisted Supervisor Marco Reyes in reconciling weekly intake records, preparing the
              department summary sheet, and organizing shift handover documentation.
            </p>
          </div>

          <div className="space-y-2.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 lg:col-span-4">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Skills &amp; Tools Tagged
            </p>
            <div className="flex flex-wrap gap-1.5">
              {['Documentation', 'MS Excel', 'Reporting', 'Teamwork'].map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab Panel 3: Philippine DTR */}
      {activeTab === 'dtr' && (
        <div key="pv-dtr" className="animate-panel-in space-y-4 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Daily Time Record · Dec 16–31, 2026
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                CSC Form 48 Layout · Asia/Manila (UTC+8)
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print-ready A4 layout
            </span>
          </div>

          <div className="overflow-x-auto rounded-[10px] border border-[var(--border-hairline)]">
            <table className="tabular-nums w-full text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Time In</th>
                  <th className="px-4 py-2.5 font-medium">Break</th>
                  <th className="px-4 py-2.5 font-medium">Time Out</th>
                  <th className="px-4 py-2.5 text-right font-medium">Credited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                <tr>
                  <td className="px-4 py-2.5 font-medium">Dec 21 (Mon)</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">08:01 AM</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">60m</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">05:04 PM</td>
                  <td className="px-4 py-2.5 text-right font-semibold">8.00h</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium">Dec 22 (Tue)</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">07:58 AM</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">60m</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">05:01 PM</td>
                  <td className="px-4 py-2.5 text-right font-semibold">8.00h</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium">Dec 23 (Wed)</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">08:00 AM</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">60m Auto</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">05:00 PM</td>
                  <td className="px-4 py-2.5 text-right font-semibold">8.00h</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function LandingPage() {
  const { user, isLoading } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const featuresReveal = useReveal<HTMLElement>();
  const privacyReveal = useReveal<HTMLElement>();
  const ctaReveal = useReveal<HTMLElement>();

  if (!isLoading && user) {
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="safe-top safe-bottom flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Marketing Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold tracking-tight">
            <BrandMark className="h-8 w-8" />
            <span>OJT Flow</span>
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-7 md:flex">
            <a
              href="#features"
              className="text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Features
            </a>
            <a
              href="#dtr"
              className="text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Philippine DTR
            </a>
            <a
              href="#personal-mode"
              className="text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Personal Mode
            </a>
          </nav>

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
            <Button variant="secondary" asChild className="hidden sm:inline-flex">
              <Link to="/auth/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link to="/auth/register">Start tracking free</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Centered Hero + Interactive 3-Tab Live Workspace Showcase */}
        <section className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 pb-12 pt-10 sm:px-8 sm:pt-14">
          <div className="mx-auto flex max-w-[740px] flex-col items-center gap-4 text-center">
            <span className="animate-hero-in inline-flex items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-3 py-1 text-xs font-medium text-[var(--status-self-fg)]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Personal Mode · Private by default · Offline PWA
            </span>

            <h1 className="animate-hero-delay-1 text-balance text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[48px]">
              Your internship. Your hours. Your progress.
            </h1>

            <p className="animate-hero-delay-2 max-w-[600px] text-pretty text-[15px] leading-relaxed text-[var(--text-secondary)] sm:text-base">
              A calm personal companion for students and OJT interns to clock daily shifts,
              document accomplishments, and export clean Philippine Daily Time Records—without
              complicated HR software.
            </p>

            <div className="animate-hero-delay-3 flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Button asChild className="px-6">
                <Link to="/auth/register">
                  Start tracking free
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button variant="secondary" asChild className="px-6">
                <a href="#preview">
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  Try live workspace
                </a>
              </Button>
            </div>
          </div>

          <InteractiveWorkspaceShowcase />
        </section>

        {/* Built for Student Interns Strip */}
        <section className="border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] py-5">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 sm:px-8">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Built for all courses, internships &amp; practicum programs
            </span>
            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[var(--text-secondary)]">
              <span>200h – 1000h+ presets (All Courses)</span>
              <span>Asia/Manila (UTC+8)</span>
              <span>CSC Form 48 PDF &amp; CSV</span>
              <span>PH Holiday-aware forecast</span>
            </div>
          </div>
        </section>

        {/* Asymmetric 7/5 + 5/7 Bento Feature Grid */}
        <section
          id="features"
          ref={featuresReveal.ref}
          className={cn(
            'reveal-base mx-auto max-w-[1200px] space-y-8 px-4 py-14 sm:px-8',
            featuresReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="max-w-[640px] space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Everything your OJT requires, nothing you don&apos;t.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
              Designed with calm daily clarity, deterministic attendance rules, and transparent
              progress visibility.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Card 1 (7 cols): Attendance & Audit Trail */}
            <article className="bento-card flex flex-col justify-between gap-6 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--accent-primary)]">
                  Attendance &amp; Audit Trail
                </span>
                <h3 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  Every punch preserved. Never overwritten.
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Time In, Start Break, Resume, and Time Out are logged with exact timestamps. Need
                  a correction? Adjustments layer transparently beside the original raw punch.
                </p>
              </div>
              <div className="tabular-nums space-y-2 rounded-[10px] bg-[var(--bg-subtle)] p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--text-primary)]">08:02 AM · Time In</span>
                  <span className="text-[var(--text-secondary)]">Synced · Asia/Manila</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--text-primary)]">
                    12:00 PM – 01:00 PM · Lunch Break
                  </span>
                  <span className="text-[var(--text-secondary)]">60m deducted</span>
                </div>
              </div>
            </article>

            {/* Card 2 (5 cols): Offline-First PWA */}
            <article className="bento-card flex flex-col justify-between gap-6 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--accent-primary)]">
                  Offline-First PWA
                </span>
                <h3 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  Clock in even without Wi-Fi.
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Install OJT Flow on your phone or laptop. Punches and journal drafts queue safely
                  in IndexedDB and sync automatically the moment you reconnect.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-[10px] bg-[var(--status-pending-bg)] px-4 py-2.5 text-xs font-medium text-[var(--status-pending-fg)]">
                <Cloud className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Offline queue ready · Zero lost shifts</span>
              </div>
            </article>

            {/* Card 3 (5 cols): Accomplishment Journal */}
            <article className="bento-card flex flex-col justify-between gap-6 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-5">
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--accent-primary)]">
                  Accomplishment Journal
                </span>
                <h3 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  Turn daily notes into weekly reports.
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Tag skills learned, projects handled, and blockers solved—plus attach compressed
                  proof screenshots—then compile your weekly OJT report automatically.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['React', 'PostgreSQL', 'API Design', 'QA Testing'].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </article>

            {/* Card 4 (7 cols): Philippine OJT DTR Generator */}
            <article
              id="dtr"
              className="bento-card flex flex-col justify-between gap-6 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7"
            >
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--accent-primary)]">
                  Philippine OJT DTR Generator
                </span>
                <h3 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  Clean, submission-ready DTRs in one click.
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  Select any cut-off period, review credited hours, and export a crisp CSC Form
                  48-style PDF or Excel-safe CSV with signature lines for your adviser and
                  supervisor.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2.5 text-xs font-medium">
                <span className="text-[var(--text-secondary)]">
                  Includes &ldquo;Self-logged in OJT Flow Personal Mode&rdquo; attribution
                </span>
                <span className="text-[var(--accent-primary)]">PDF / CSV / Print Ready</span>
              </div>
            </article>
          </div>
        </section>

        {/* Personal Mode vs Optional Organization Link */}
        <section
          id="personal-mode"
          ref={privacyReveal.ref}
          className={cn(
            'reveal-base border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-14',
            privacyReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 px-4 sm:px-8 lg:grid-cols-2">
            <div className="space-y-4">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-3 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Privacy Architecture
              </span>
              <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Personal Mode first. Organizations are always optional.
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
                You never need a company account or supervisor invite to use OJT Flow. Your
                attendance, placements, and journal entries belong to you and remain private by
                default.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="bento-card space-y-3 rounded-[14px] border border-[var(--accent-primary)] bg-[var(--bg-canvas)] p-6">
                <span className="text-xs font-medium text-[var(--accent-primary)]">
                  Default · Always Free
                </span>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Personal Mode
                </h3>
                <ul className="space-y-1.5 text-sm text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span>Unlimited shift tracking &amp; placements</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span>Private accomplishment journal</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span>Printable DTR &amp; weekly reports</span>
                  </li>
                </ul>
              </div>

              <div className="bento-card space-y-3 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Optional · Invite Only
                </span>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Organization Link
                </h3>
                <ul className="space-y-1.5 text-sm text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span>Rotating HMAC QR kiosk check-in</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span>Streamlined supervisor verification</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span>Personal journal stays private</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section
          ref={ctaReveal.ref}
          className={cn(
            'reveal-base mx-auto max-w-[1200px] px-4 py-14 sm:px-8',
            ctaReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="flex flex-col items-center gap-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-10 text-center sm:px-10">
            <h2 className="text-[28px] font-semibold leading-tight tracking-tight text-[var(--text-primary)] sm:text-[36px]">
              Ready for a calmer OJT?
            </h2>
            <p className="max-w-[520px] text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
              Set up your first internship placement in under 60 seconds and keep every hour,
              skill, and DTR organized in one place.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <Button asChild className="px-6">
                <Link to="/auth/register">Create free personal workspace</Link>
              </Button>
              <Button variant="secondary" asChild className="px-6">
                <a
                  href="https://github.com/KeanCaballero/ojt-flow"
                  target="_blank"
                  rel="noreferrer"
                >
                  View on GitHub
                </a>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-7">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-secondary)] sm:px-8">
          <div className="flex items-center gap-2">
            <BrandMark className="h-6 w-6" />
            <span className="font-medium text-[var(--text-primary)]">
              OJT Flow · Your internship. Your hours. Your progress.
            </span>
          </div>
          <nav aria-label="Footer" className="flex items-center gap-5">
            <Link to="/privacy" className="transition-colors hover:text-[var(--text-primary)]">
              Privacy Policy
            </Link>
            <Link to="/terms" className="transition-colors hover:text-[var(--text-primary)]">
              Terms of Use
            </Link>
            <span>Asia/Manila (UTC+8)</span>
          </nav>
        </div>
      </footer>

      <PwaInstallPrompt placement="landing" />
    </div>
  );
}
