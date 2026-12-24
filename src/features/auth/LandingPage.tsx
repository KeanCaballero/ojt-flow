import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Cloud,
  Coffee,
  FileSpreadsheet,
  Lock,
  LogOut,
  Moon,
  Play,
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

const RING_CIRCUMFERENCE = 2 * Math.PI * 32;

function formatElapsed(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function LandingPage() {
  const { user, isLoading } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();

  // Interactive Hero Phone Shift Sandbox
  const [shiftState, setShiftState] = useState<SandboxState>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeTab, setActiveTab] = useState<PreviewTab>('shift');

  const stepsReveal = useReveal();
  const showcaseReveal = useReveal();
  const privacyReveal = useReveal();

  useEffect(() => {
    if (shiftState !== 'working') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [shiftState]);

  if (!isLoading && user) {
    return <Navigate to="/app" replace />;
  }

  const baseHours = 216 + elapsedSeconds / 3600;
  const pct = Math.min(100, (baseHours / 486) * 100);
  const ringOffset = RING_CIRCUMFERENCE * (1 - pct / 100);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Swiss Editorial Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-[15px] font-semibold tracking-tight">
            <BrandMark className="h-8 w-8" />
            <span>OJT Flow</span>
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-8 md:flex">
            <a
              href="#how-it-works"
              className="text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              How it works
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
              <Link to="/auth/register">Start free</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* STYLE 2 · SWISS EDITORIAL ATELIER SPLIT HERO */}
        <section className="mx-auto max-w-[1240px] px-4 pb-16 pt-10 sm:px-8 sm:pt-14 lg:pb-24 lg:pt-16">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left 6 cols: Editorial Headline + CTAs + Architectural Metric Bar */}
            <div className="space-y-6 lg:col-span-6">
              <span className="animate-hero-in inline-flex items-center gap-2 rounded-full bg-[var(--status-self-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--status-self-fg)]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Personal Mode · Offline-First PWA
              </span>

              <h1 className="animate-hero-delay-1 text-[40px] font-bold leading-[1.04] tracking-[-0.036em] text-[var(--text-primary)] sm:text-[56px]">
                Every internship hour,{' '}
                <span className="text-[var(--accent-primary)]">documented cleanly.</span>
              </h1>

              <p className="animate-hero-delay-2 max-w-[500px] text-[15.5px] leading-relaxed text-[var(--text-secondary)] sm:text-[16.5px]">
                Built for Filipino student interns. Clock daily shifts in one tap from your phone,
                keep private accomplishment reflections, and print crisp Philippine CSC Form 48
                DTRs — without complicated HR software.
              </p>

              <div className="animate-hero-delay-3 flex flex-wrap items-center gap-3 pt-1">
                <Button asChild className="min-h-12 px-6 text-[14.5px] font-semibold">
                  <Link to="/auth/register">
                    Create free workspace
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button variant="secondary" asChild className="min-h-12 px-5 text-[14.5px]">
                  <Link to="/auth/login">Try Demo QA Account</Link>
                </Button>
              </div>

              {/* Architectural 3-Column Metric Bar */}
              <div className="animate-hero-delay-4 grid grid-cols-3 gap-4 border-t border-[var(--border-hairline)] pt-6">
                <div>
                  <p className="tabular-nums text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
                    486h / 600h
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">PH university presets</p>
                </div>
                <div>
                  <p className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
                    CSC Form 48
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">A4 PDF &amp; Excel CSV</p>
                </div>
                <div>
                  <p className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
                    100% Private
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">No company required</p>
                </div>
              </div>
            </div>

            {/* Right 6 cols: Signature Layered A4 CSC Form 48 Paper + Floating Interactive Phone */}
            <div className="animate-hero-delay-2 relative lg:col-span-6">
              {/* Background A4 Paper Document (Desktop & Tablet) */}
              <div className="hidden rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-floating)] sm:ml-14 sm:block">
                <div className="border-b border-[var(--border-hairline)] pb-3 text-center">
                  <p className="text-xs font-bold tracking-wider text-[var(--text-primary)]">
                    DAILY TIME RECORD (OJT)
                  </p>
                  <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    CSC Form 48 Style · Dec 16–31, 2026 · Asia/Manila
                  </p>
                </div>
                <table className="mt-3 w-full border-collapse text-left text-[11.5px] tabular-nums">
                  <thead>
                    <tr className="bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]">
                      <th className="rounded-l-[6px] px-2.5 py-1.5 font-semibold">Date</th>
                      <th className="px-2.5 py-1.5 font-semibold">AM In</th>
                      <th className="px-2.5 py-1.5 font-semibold">PM Out</th>
                      <th className="rounded-r-[6px] px-2.5 py-1.5 text-right font-semibold">
                        Credited
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    <tr>
                      <td className="px-2.5 py-2 font-medium">Dec 21 · Mon</td>
                      <td className="px-2.5 py-2 text-[var(--text-secondary)]">08:00 AM</td>
                      <td className="px-2.5 py-2 text-[var(--text-secondary)]">05:01 PM</td>
                      <td className="px-2.5 py-2 text-right font-semibold text-[var(--accent-primary)]">
                        8h 00m
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-2 font-medium">Dec 22 · Tue</td>
                      <td className="px-2.5 py-2 text-[var(--text-secondary)]">08:02 AM</td>
                      <td className="px-2.5 py-2 text-[var(--text-secondary)]">05:00 PM</td>
                      <td className="px-2.5 py-2 text-right font-semibold text-[var(--accent-primary)]">
                        7h 58m
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-2 font-medium">Dec 23 · Wed</td>
                      <td className="px-2.5 py-2 text-[var(--text-secondary)]">07:59 AM</td>
                      <td className="px-2.5 py-2 text-[var(--text-secondary)]">05:03 PM</td>
                      <td className="px-2.5 py-2 text-right font-semibold text-[var(--accent-primary)]">
                        8h 00m
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-2 font-medium">Dec 24 · Thu</td>
                      <td className="px-2.5 py-2 text-[var(--text-muted)]">Holiday</td>
                      <td className="px-2.5 py-2 text-[var(--text-muted)]">Christmas Eve</td>
                      <td className="px-2.5 py-2 text-right text-[var(--text-muted)]">Excluded</td>
                    </tr>
                  </tbody>
                </table>
                <div className="mt-3 flex items-center justify-between rounded-[10px] bg-[var(--bg-subtle)] px-3 py-2 text-[11.5px] font-semibold">
                  <span className="text-[var(--text-secondary)]">Total Period Credited</span>
                  <span className="tabular-nums text-[var(--accent-primary)]">216.0h / 486h</span>
                </div>
              </div>

              {/* Floating Interactive Dark-Bezel Phone Mockup (Live Shift Sandbox!) */}
              <div className="relative mx-auto w-full max-w-[320px] rounded-[34px] bg-[#111315] p-3 text-[#F4F4F5] shadow-[0_32px_70px_-16px_rgba(15,23,42,0.45)] ring-1 ring-white/12 transition-transform duration-300 ease-out hover:-translate-y-1 sm:-mt-28 sm:ml-0 sm:max-w-[295px]">
                <div className="rounded-[25px] border border-[#2B3038] bg-[#181B1F] p-4">
                  <div className="mx-auto mb-3 h-4 w-16 rounded-full bg-[#0A0C0E]" aria-hidden="true" />

                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-[#A1A1AA]">NexusLabs PH</span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                        shiftState === 'working'
                          ? 'bg-[#052E16] text-[#4ADE80]'
                          : shiftState === 'on_break'
                            ? 'bg-[#451A03] text-[#FBBF24]'
                            : shiftState === 'wrapped'
                              ? 'bg-[#042F2E] text-[#2DD4BF]'
                              : 'bg-[#22262C] text-[#A1A1AA]',
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          shiftState === 'working'
                            ? 'animate-live-dot bg-[#4ADE80]'
                            : shiftState === 'on_break'
                              ? 'bg-[#FBBF24]'
                              : 'bg-[#2DD4BF]',
                        )}
                      />
                      {shiftState === 'working'
                        ? 'Clocked in'
                        : shiftState === 'on_break'
                          ? 'On break'
                          : shiftState === 'wrapped'
                            ? 'Shift wrapped'
                            : 'Tap to test'}
                    </span>
                  </div>

                  <p className="tabular-nums mt-2 text-[34px] font-bold leading-none tracking-tight text-white">
                    {formatElapsed(elapsedSeconds)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#71717A]">
                    08:00 AM – 05:00 PM · Auto 60m break
                  </p>

                  {/* Interactive Sandbox Buttons */}
                  <div className="mt-4 flex gap-2">
                    {shiftState === 'idle' && (
                      <button
                        type="button"
                        onClick={() => setShiftState('working')}
                        className="pressable inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#2DD4BF] px-3 text-xs font-semibold text-[#042F2E]"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Time In
                      </button>
                    )}

                    {shiftState === 'working' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShiftState('on_break')}
                          className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] border border-[#2B3038] bg-[#22262C] px-2.5 text-xs font-semibold text-[#F4F4F5]"
                        >
                          <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                          Break
                        </button>
                        <button
                          type="button"
                          onClick={() => setShiftState('wrapped')}
                          className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] bg-[#2DD4BF] px-2.5 text-xs font-semibold text-[#042F2E]"
                        >
                          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                          Time Out
                        </button>
                      </>
                    )}

                    {shiftState === 'on_break' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShiftState('working')}
                          className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] bg-[#2DD4BF] px-2.5 text-xs font-semibold text-[#042F2E]"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Resume
                        </button>
                        <button
                          type="button"
                          onClick={() => setShiftState('wrapped')}
                          className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] border border-[#2B3038] bg-[#22262C] px-2.5 text-xs font-semibold text-[#F4F4F5]"
                        >
                          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                          Time Out
                        </button>
                      </>
                    )}

                    {shiftState === 'wrapped' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShiftState('idle');
                          setElapsedSeconds(0);
                        }}
                        className="pressable inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#2B3038] bg-[#22262C] px-3 text-xs font-semibold text-[#F4F4F5]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset demo
                      </button>
                    )}
                  </div>

                  {/* Mini Progress Strip */}
                  <div className="mt-3.5 flex items-center justify-between rounded-[12px] border border-[#2B3038] bg-[#111315] px-3 py-2.5">
                    <div>
                      <p className="text-[10px] font-medium text-[#71717A]">OJT PROGRESS</p>
                      <p className="tabular-nums text-xs font-semibold text-white">
                        {baseHours.toFixed(1)} / 486h
                      </p>
                    </div>
                    <span className="tabular-nums text-xs font-bold text-[#2DD4BF]">
                      {Math.round(pct)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Visual "How OJT Flow Works" Section (Zero Confusion from Day 1) */}
        <section
          id="how-it-works"
          ref={stepsReveal.ref}
          className={cn(
            'reveal-base border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] py-16',
            stepsReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="mx-auto max-w-[1240px] space-y-10 px-4 sm:px-8">
            <div className="max-w-[580px] space-y-2">
              <p className="text-xs font-semibold text-[var(--accent-primary)]">
                Simple from day one
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Three calm steps. Zero HR spreadsheet headaches.
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {[
                {
                  num: '01',
                  icon: Clock,
                  title: 'Clock in from your phone',
                  desc: 'Tap Time In, Start Break, or Time Out in one second — even offline in a basement office or commute. Every punch syncs automatically.',
                },
                {
                  num: '02',
                  icon: BookOpen,
                  title: 'Capture daily accomplishments',
                  desc: 'Jot down tasks, tag skills learned, and save privately by default. Made a wrong tap? Void or adjust any punch with a clear audit trail.',
                },
                {
                  num: '03',
                  icon: FileSpreadsheet,
                  title: 'Export submission-ready DTRs',
                  desc: 'Download a crisp Philippine CSC Form 48 PDF, Excel-safe CSV, or share a live read-only verification link with your OJT adviser.',
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <article
                    key={step.num}
                    className="bento-card flex flex-col justify-between gap-4 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-[11px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="tabular-nums text-xs font-bold text-[var(--text-muted)]">
                        {step.num}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                        {step.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        {step.desc}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive 3-Tab Product Explorer */}
        <section
          id="dtr"
          ref={showcaseReveal.ref}
          className={cn(
            'reveal-base mx-auto max-w-[1240px] space-y-6 px-4 py-16 sm:px-8',
            showcaseReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[540px] space-y-1.5">
              <p className="text-xs font-semibold text-[var(--accent-primary)]">
                Interactive preview
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Built around the exact tools Filipino interns need.
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Interactive product preview tabs"
              className="grid w-full grid-cols-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 sm:inline-flex sm:w-auto"
            >
              {(
                [
                  { id: 'shift', label: 'Hours Ring' },
                  { id: 'journal', label: 'Accomplishment Journal' },
                  { id: 'dtr', label: 'Philippine DTR' },
                ] as const
              ).map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(t.id)}
                    className={cn(
                      'pressable min-h-10 rounded-[9px] px-3.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] shadow-[var(--shadow-primary-btn)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
            {activeTab === 'shift' && (
              <div key="tab-shift" className="animate-panel-in grid items-center gap-8 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-3 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                    <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                    Offline-first PWA · PH Holiday-aware forecast
                  </span>
                  <h3 className="text-xl font-semibold tracking-tight">
                    Always know your exact completion date.
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Automatically skips Philippine regular and special non-working holidays, deducts
                    lunch breaks fairly, and lets you simulate weekend or make-up shifts with
                    What-If Forecast.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-4 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 lg:col-span-5">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      Required OJT Hours
                    </p>
                    <p className="tabular-nums text-2xl font-bold tracking-tight">
                      {baseHours.toFixed(1)}h{' '}
                      <span className="text-sm font-normal text-[var(--text-secondary)]">/ 486h</span>
                    </p>
                    <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                      {Math.max(0, 486 - baseHours).toFixed(1)}h remaining · Expected completion:
                      Feb 18
                    </p>
                  </div>
                  <svg width="78" height="78" viewBox="0 0 78 78" className="shrink-0" aria-hidden="true">
                    <circle
                      cx="39"
                      cy="39"
                      r="32"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="6"
                      className="text-[var(--border-hairline)]"
                    />
                    <circle
                      cx="39"
                      cy="39"
                      r="32"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="6"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                      transform="rotate(-90 39 39)"
                      className="ring-progress text-[var(--accent-primary)]"
                    />
                    <text
                      x="39"
                      y="43"
                      textAnchor="middle"
                      className="tabular-nums fill-[var(--text-primary)] text-[13px] font-semibold"
                    >
                      {Math.round(pct)}%
                    </text>
                  </svg>
                </div>
              </div>
            )}

            {activeTab === 'journal' && (
              <div key="tab-journal" className="animate-panel-in grid items-start gap-6 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                      Thu, Dec 24, 2026
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-self-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--status-self-fg)]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Private entry
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight">
                    Refactored DTR export query &amp; added unit tests
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Paired with Engr. Marco Reyes to optimize weekly attendance aggregation in
                    PostgreSQL and verified lunch-break deductions across split shifts.
                  </p>
                </div>
                <div className="space-y-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 lg:col-span-4">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Skills &amp; Stack Tagged
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {['TypeScript', 'PostgreSQL', 'Testing'].map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'dtr' && (
              <div key="tab-dtr" className="animate-panel-in space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold">Daily Time Record · Dec 16–31, 2026</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Maya Santos · PUP BSCS · NexusLabs PH
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]">
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Print-ready A4 PDF &amp; CSV
                  </span>
                </div>
                <div className="overflow-x-auto rounded-[10px] border border-[var(--border-hairline)]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] font-medium">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Time In</th>
                        <th className="px-4 py-2.5">Break</th>
                        <th className="px-4 py-2.5">Time Out</th>
                        <th className="px-4 py-2.5 text-right">Credited</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      <tr>
                        <td className="px-4 py-2.5">Dec 21 (Mon)</td>
                        <td className="px-4 py-2.5">08:01 AM</td>
                        <td className="px-4 py-2.5">60m</td>
                        <td className="px-4 py-2.5">05:04 PM</td>
                        <td className="px-4 py-2.5 text-right font-semibold">8.00h</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5">Dec 22 (Tue)</td>
                        <td className="px-4 py-2.5">07:58 AM</td>
                        <td className="px-4 py-2.5">60m</td>
                        <td className="px-4 py-2.5">05:01 PM</td>
                        <td className="px-4 py-2.5 text-right font-semibold">8.00h</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Personal Mode vs Optional Organization Mode */}
        <section
          id="personal-mode"
          ref={privacyReveal.ref}
          className={cn(
            'reveal-base border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-16',
            privacyReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-10 px-4 sm:px-8 lg:grid-cols-2">
            <div className="space-y-4">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-3 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Privacy Architecture
              </span>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Personal Mode first. Organizations are always optional.
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
                Most interns only ever need Personal Mode — zero company approval required. Connect
                to a host organization later only if your supervisor sends you an invite link.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-[14px] border-2 border-[var(--accent-primary)] bg-[var(--bg-canvas)] p-5">
                <span className="text-xs font-semibold text-[var(--accent-primary)]">
                  Default · Always Free
                </span>
                <h3 className="mt-1 text-base font-semibold">Personal Mode</h3>
                <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    Unlimited shift tracking &amp; placements
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    Private accomplishment journal
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                    Printable PH CSC Form 48 PDF &amp; CSV
                  </li>
                </ul>
              </div>

              <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Optional · Invite Only
                </span>
                <h3 className="mt-1 text-base font-semibold">Organization Link</h3>
                <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    Rotating HMAC QR kiosk check-in
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    Supervisor shift review &amp; approvals
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    Personal journal stays strictly private
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-[1240px] px-4 py-16 sm:px-8">
          <div className="flex flex-col items-center gap-4 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center shadow-[var(--shadow-card)] sm:p-12">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Ready for a calmer OJT?
            </h2>
            <p className="max-w-[500px] text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
              Set up your first internship placement in under 60 seconds and keep every hour, skill,
              and DTR organized in one place.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Button asChild className="min-h-12 px-6">
                <Link to="/auth/register">Create free personal workspace</Link>
              </Button>
              <Button variant="secondary" asChild className="min-h-12 px-6">
                <Link to="/auth/login">Sign in or try Demo QA</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-7">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-secondary)] sm:px-8">
          <div className="flex items-center gap-2">
            <BrandMark className="h-6 w-6" />
            <span className="font-medium text-[var(--text-primary)]">
              OJT Flow · Every internship hour, documented cleanly.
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
