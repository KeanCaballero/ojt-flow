import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Cloud,
  Coffee,
  Eye,
  FileSpreadsheet,
  Lock,
  LogOut,
  Moon,
  Play,
  Printer,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  WifiOff,
} from 'lucide-react';
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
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

const PREVIEW_TABS: ReadonlyArray<{ id: PreviewTab; label: string }> = [
  { id: 'shift', label: 'Hours Ring' },
  { id: 'journal', label: 'Accomplishment Journal' },
  { id: 'dtr', label: 'Philippine DTR' },
];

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

  // Interactive 3-Tab Product Explorer states
  const [activeTab, setActiveTab] = useState<PreviewTab>('shift');
  const [targetPreset, setTargetPreset] = useState<486 | 600>(486);
  const [saturdayMakeup, setSaturdayMakeup] = useState(false);
  const [journalPrivate, setJournalPrivate] = useState(true);
  const [dtrShowVerifyStamp, setDtrShowVerifyStamp] = useState(false);

  // Scroll-aware header & reading progress
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeSection, setActiveSection] = useState<string>('');

  // Subtle fine-pointer 3D tilt on hero stage (GPU transform only)
  const heroStageRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const stepsReveal = useReveal();
  const showcaseReveal = useReveal();
  const privacyReveal = useReveal();
  const ctaReveal = useReveal();

  useEffect(() => {
    if (shiftState !== 'working') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [shiftState]);

  useEffect(() => {
    let rafId = 0;
    const updateScroll = () => {
      rafId = 0;
      const y = window.scrollY;
      setScrolled(y > 14);
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docHeight > 0 ? Math.min(1, Math.max(0, y / docHeight)) : 0);

      const sections = ['how-it-works', 'dtr', 'personal-mode'];
      let current = '';
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 160) current = id;
        }
      }
      setActiveSection(current);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  if (!isLoading && user) {
    return <Navigate to="/app" replace />;
  }

  const handleStagePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const el = heroStageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: nx * 6, y: ny * -5 });
  };

  const handleStagePointerLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = PREVIEW_TABS.findIndex((t) => t.id === activeTab);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = PREVIEW_TABS[(idx + 1) % PREVIEW_TABS.length];
      if (next) setActiveTab(next.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = PREVIEW_TABS[(idx - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length];
      if (prev) setActiveTab(prev.id);
    }
  };

  const wrappedBonusHours = shiftState === 'wrapped' ? 8 : 0;
  const baseHours = 216 + wrappedBonusHours + elapsedSeconds / 3600;
  const heroPct = Math.min(100, (baseHours / 486) * 100);
  const explorerPct = Math.min(100, (baseHours / targetPreset) * 100);
  const ringOffset = RING_CIRCUMFERENCE * (1 - explorerPct / 100);
  const activeTabIndex = PREVIEW_TABS.findIndex((t) => t.id === activeTab);

  const projectedDate =
    targetPreset === 486
      ? saturdayMakeup
        ? 'Feb 04'
        : 'Feb 18'
      : saturdayMakeup
        ? 'Mar 04'
        : 'Mar 20';

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Swiss Editorial Navigation with hairline reading progress */}
      <header
        className={cn(
          'sticky top-0 z-30 border-b transition-[background-color,border-color,box-shadow] duration-200 ease-[var(--ease-out)] backdrop-blur-md',
          scrolled
            ? 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 shadow-[0_6px_20px_-14px_rgba(24,24,27,0.22)]'
            : 'border-transparent bg-[var(--bg-canvas)]/75',
        )}
      >
        {/* GPU-only hairline scroll progress bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-left bg-[var(--accent-primary)]/85 transition-transform duration-100 ease-out"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />

        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link
            to="/"
            className="pressable inline-flex min-h-11 items-center gap-2.5 text-[15px] font-semibold tracking-tight"
          >
            <BrandMark className="h-8 w-8" />
            <span>OJT Flow</span>
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-1 md:flex">
            {[
              { id: 'how-it-works', label: 'How it works' },
              { id: 'dtr', label: 'Philippine DTR' },
              { id: 'personal-mode', label: 'Personal Mode' },
            ].map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={cn(
                    'rounded-[9px] px-3.5 py-2 text-sm font-medium transition-colors duration-150',
                    isActive
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {item.label}
                </a>
              );
            })}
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
            <Button asChild className="group">
              <Link to="/auth/register">
                Start free
                <ArrowRight className="cta-arrow hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* STYLE 2 · SWISS EDITORIAL ATELIER SPLIT HERO */}
        <section className="relative overflow-x-clip">
          {/* Atmospheric architectural dot grid & restrained studio glow */}
          <div
            aria-hidden="true"
            className="atelier-grid pointer-events-none absolute inset-0 opacity-70"
          />
          <div
            aria-hidden="true"
            className="atelier-glow pointer-events-none absolute inset-0"
          />

          <div className="relative mx-auto max-w-[1240px] px-4 pb-16 pt-10 sm:px-8 sm:pt-14 lg:pb-24 lg:pt-16">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
              {/* Left 6 cols: Editorial Headline + CTAs + Architectural Metric Bar */}
              <div className="space-y-6 lg:col-span-6">
                <div className="animate-hero-in inline-flex items-center gap-2 rounded-full border border-[var(--accent-primary)]/20 bg-[var(--status-self-bg)]/85 px-3.5 py-1.5 text-xs font-semibold text-[var(--status-self-fg)] shadow-[0_1px_2px_rgba(15,118,110,0.08)]">
                  <span className="animate-live-dot h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Personal Mode · Offline-First PWA
                </div>

                <h1 className="animate-hero-delay-1 text-[40px] font-bold leading-[1.03] tracking-[-0.036em] text-[var(--text-primary)] sm:text-[56px]">
                  Every internship hour,{' '}
                  <span className="font-serif font-medium italic tracking-[-0.02em] text-[var(--accent-primary)]">
                    documented cleanly.
                  </span>
                </h1>

                <p className="animate-hero-delay-2 max-w-[500px] text-[15.5px] leading-relaxed text-[var(--text-secondary)] sm:text-[16.5px]">
                  Built for Filipino student interns. Clock daily shifts in one tap from your phone,
                  keep private accomplishment reflections, and print crisp Philippine CSC Form 48
                  DTRs — without complicated HR software.
                </p>

                <div className="animate-hero-delay-3 flex flex-wrap items-center gap-3 pt-1">
                  <Button asChild className="group min-h-12 px-6 text-[14.5px] font-semibold">
                    <Link to="/auth/register">
                      Create free workspace
                      <ArrowRight className="cta-arrow h-4 w-4" aria-hidden="true" />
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
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      PH university presets
                    </p>
                  </div>
                  <div>
                    <p className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
                      CSC Form 48
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      A4 PDF &amp; Excel CSV
                    </p>
                  </div>
                  <div>
                    <p className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
                      100% Private
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      No company required
                    </p>
                  </div>
                </div>
              </div>

              {/* Right 6 cols: Signature Layered A4 CSC Form 48 Paper + Floating Interactive Phone */}
              <div
                ref={heroStageRef}
                onPointerMove={handleStagePointerMove}
                onPointerLeave={handleStagePointerLeave}
                className="animate-hero-delay-2 relative lg:col-span-6"
              >
                {/* Interactive curiosity cue above composition */}
                <div className="mb-3 flex items-center justify-center sm:justify-end">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] shadow-[var(--shadow-card)] backdrop-blur-sm">
                    <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                    {shiftState === 'idle'
                      ? 'Interactive preview — tap Time In to watch your DTR update live'
                      : shiftState === 'working'
                        ? 'Live shift running — synced directly to your CSC Form 48'
                        : shiftState === 'on_break'
                          ? 'Break paused — auto lunch deduction active'
                          : 'Shift logged! +8h 00m credited to your period total'}
                  </span>
                </div>

                {/* Background A4 Paper Document (Desktop & Tablet) — Reacts Live to Phone! */}
                <div
                  className="hidden rounded-[18px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-floating)] transition-transform duration-300 ease-[var(--ease-out)] sm:ml-14 sm:block"
                  style={{
                    transform: `translate3d(${tilt.x * -0.45}px, ${tilt.y * -0.45}px, 0)`,
                  }}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                    <div className="text-left">
                      <p className="text-xs font-bold tracking-wider text-[var(--text-primary)]">
                        DAILY TIME RECORD (OJT)
                      </p>
                      <p className="tabular-nums mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        CSC Form 48 Style · Dec 16–31, 2026 · Asia/Manila
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors duration-200',
                        shiftState === 'working'
                          ? 'bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]'
                          : shiftState === 'wrapped'
                            ? 'bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
                      )}
                    >
                      {shiftState === 'working' && (
                        <span className="animate-live-dot h-1.5 w-1.5 rounded-full bg-current" />
                      )}
                      {shiftState === 'working'
                        ? 'Live sync'
                        : shiftState === 'wrapped'
                          ? 'Updated'
                          : 'A4 Ready'}
                    </span>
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
                        <td className="px-2.5 py-2 text-right text-[var(--text-muted)]">
                          Excluded
                        </td>
                      </tr>

                      {/* Live reactive Today row synced with the phone sandbox */}
                      {shiftState === 'idle' ? (
                        <tr className="bg-[var(--bg-subtle)]/45">
                          <td className="px-2.5 py-2 font-medium text-[var(--text-muted)]">
                            Dec 25 · Today
                          </td>
                          <td
                            colSpan={2}
                            className="px-2.5 py-2 text-[11px] italic text-[var(--text-muted)]"
                          >
                            Waiting for Time In...
                          </td>
                          <td className="px-2.5 py-2 text-right text-[var(--text-muted)]">—</td>
                        </tr>
                      ) : (
                        <tr
                          key={shiftState}
                          className="animate-dtr-row bg-[var(--status-self-bg)]/45"
                        >
                          <td className="px-2.5 py-2 font-semibold text-[var(--text-primary)]">
                            Dec 25 · Today
                          </td>
                          <td className="px-2.5 py-2 font-medium text-[var(--text-primary)]">
                            08:00 AM
                          </td>
                          <td className="px-2.5 py-2 text-[var(--text-secondary)]">
                            {shiftState === 'wrapped'
                              ? '05:00 PM'
                              : shiftState === 'on_break'
                                ? 'On break'
                                : 'Active...'}
                          </td>
                          <td className="px-2.5 py-2 text-right font-bold text-[var(--accent-primary)]">
                            {shiftState === 'wrapped' ? '8h 00m' : formatElapsed(elapsedSeconds)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>

                  <div className="mt-3 flex items-center justify-between rounded-[10px] bg-[var(--bg-subtle)] px-3 py-2 text-[11.5px] font-semibold">
                    <span className="text-[var(--text-secondary)]">Total Period Credited</span>
                    <span className="tabular-nums text-[var(--accent-primary)]">
                      {baseHours.toFixed(1)}h / 486h
                    </span>
                  </div>
                </div>

                {/* Floating Interactive Dark-Bezel Phone Mockup (Live Shift Sandbox!) */}
                <div
                  className="relative mx-auto w-full max-w-[320px] rounded-[34px] bg-[#111315] p-3 text-[#F4F4F5] shadow-[0_32px_70px_-16px_rgba(15,23,42,0.5)] ring-1 ring-white/15 transition-transform duration-300 ease-[var(--ease-out)] sm:-mt-32 sm:ml-0 sm:max-w-[295px]"
                  style={{
                    transform:
                      tilt.x !== 0 || tilt.y !== 0
                        ? `translate3d(${tilt.x}px, ${tilt.y}px, 0)`
                        : undefined,
                  }}
                >
                  <div className="rounded-[25px] border border-[#2B3038] bg-[#181B1F] p-4">
                    {/* Realistic subtle phone top bar */}
                    <div className="mb-3 flex items-center justify-between px-1">
                      <span className="tabular-nums text-[10px] font-semibold text-[#71717A]">
                        08:00
                      </span>
                      <div className="h-4 w-16 rounded-full bg-[#0A0C0E]" aria-hidden="true" />
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#71717A]">
                        <WifiOff className="h-2.5 w-2.5 text-[#2DD4BF]" aria-hidden="true" />
                        PWA
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[#A1A1AA]">
                        NexusLabs PH
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors duration-200',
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

                    <p className="tabular-nums mt-2.5 text-[34px] font-bold leading-none tracking-tight text-white">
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
                          className="pressable animate-curiosity-ring inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#2DD4BF] px-3 text-xs font-semibold text-[#042F2E] transition-colors hover:bg-[#5EEAD4]"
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
                            className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] border border-[#2B3038] bg-[#22262C] px-2.5 text-xs font-semibold text-[#F4F4F5] transition-colors hover:bg-[#2B3038]"
                          >
                            <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                            Break
                          </button>
                          <button
                            type="button"
                            onClick={() => setShiftState('wrapped')}
                            className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] bg-[#2DD4BF] px-2.5 text-xs font-semibold text-[#042F2E] transition-colors hover:bg-[#5EEAD4]"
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
                            className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] bg-[#2DD4BF] px-2.5 text-xs font-semibold text-[#042F2E] transition-colors hover:bg-[#5EEAD4]"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            Resume
                          </button>
                          <button
                            type="button"
                            onClick={() => setShiftState('wrapped')}
                            className="pressable inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[10px] border border-[#2B3038] bg-[#22262C] px-2.5 text-xs font-semibold text-[#F4F4F5] transition-colors hover:bg-[#2B3038]"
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
                          className="pressable inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#2B3038] bg-[#22262C] px-3 text-xs font-semibold text-[#F4F4F5] transition-colors hover:bg-[#2B3038]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reset demo
                        </button>
                      )}
                    </div>

                    {/* Mini Progress Strip with visual progress bar */}
                    <div className="mt-3.5 space-y-2 rounded-[12px] border border-[#2B3038] bg-[#111315] px-3 py-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-medium text-[#71717A]">OJT PROGRESS</p>
                          <p className="tabular-nums text-xs font-semibold text-white">
                            {baseHours.toFixed(1)} / 486h
                          </p>
                        </div>
                        <span className="tabular-nums text-xs font-bold text-[#2DD4BF]">
                          {Math.round(heroPct)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#22262C]">
                        <div
                          className="h-full origin-left rounded-full bg-[#2DD4BF] transition-transform duration-300 ease-[var(--ease-out)]"
                          style={{ transform: `scaleX(${heroPct / 100})` }}
                        />
                      </div>
                    </div>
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
            'reveal-base scroll-mt-20 border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] py-16 lg:py-20',
            stepsReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="mx-auto max-w-[1240px] space-y-10 px-4 sm:px-8">
            <div className="max-w-[580px] space-y-2">
              <p className="text-xs font-semibold tracking-wide text-[var(--accent-primary)]">
                Simple from day one
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Three calm steps. Zero HR spreadsheet headaches.
              </h2>
            </div>

            <div className="relative grid gap-5 md:grid-cols-3">
              {/* Subtle architectural connector line on desktop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-[16%] right-[16%] top-11 hidden h-px border-t border-dashed border-[var(--border-hairline)] md:block"
              />

              {[
                {
                  num: '01',
                  icon: Clock,
                  title: 'Clock in from your phone',
                  desc: 'Tap Time In, Start Break, or Time Out in one second — even offline in a basement office or commute. Every punch syncs automatically.',
                  artifact: (
                    <div className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-verified-fg)]" />
                        08:00 AM · Time In
                      </span>
                      <span className="font-medium text-[var(--accent-primary)]">Auto-synced</span>
                    </div>
                  ),
                },
                {
                  num: '02',
                  icon: BookOpen,
                  title: 'Capture daily accomplishments',
                  desc: 'Jot down tasks, tag skills learned, and save privately by default. Made a wrong tap? Void or adjust any punch with a clear audit trail.',
                  artifact: (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--status-self-fg)]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Private log
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          React
                        </span>
                        <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          SQL
                        </span>
                      </div>
                    </div>
                  ),
                },
                {
                  num: '03',
                  icon: FileSpreadsheet,
                  title: 'Export submission-ready DTRs',
                  desc: 'Download a crisp Philippine CSC Form 48 PDF, Excel-safe CSV, or share a live read-only verification link with your OJT adviser.',
                  artifact: (
                    <div className="flex items-center justify-between rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[11px]">
                      <span className="font-medium text-[var(--text-primary)]">
                        CSC-Form-48.pdf
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-verified-fg)]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        A4 Print
                      </span>
                    </div>
                  ),
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <article
                    key={step.num}
                    className="stagger-card bento-card relative flex flex-col justify-between gap-5 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-[11px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="tabular-nums rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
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
                    </div>
                    {step.artifact}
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
            'reveal-base scroll-mt-20 mx-auto max-w-[1240px] space-y-6 px-4 py-16 sm:px-8 lg:py-20',
            showcaseReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[540px] space-y-1.5">
              <p className="text-xs font-semibold tracking-wide text-[var(--accent-primary)]">
                Interactive preview
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Built around the exact tools Filipino interns need.
              </h2>
            </div>

            {/* Sliding Pill Tablist (GPU translateX indicator + arrow-key nav) */}
            <div
              role="tablist"
              aria-label="Interactive product preview tabs"
              onKeyDown={handleTabKeyDown}
              className="relative grid w-full grid-cols-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-card)] sm:w-[510px]"
            >
              <div
                aria-hidden="true"
                className="tab-indicator pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-[9px] bg-[var(--accent-primary)] shadow-[var(--shadow-primary-btn)]"
                style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
              />
              {PREVIEW_TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`tab-${t.id}`}
                    aria-selected={active}
                    aria-controls={`panel-${t.id}`}
                    onClick={() => setActiveTab(t.id)}
                    className={cn(
                      'pressable relative z-10 min-h-10 rounded-[9px] px-2 py-1.5 text-[11px] font-medium leading-tight transition-colors duration-150 sm:text-xs',
                      active
                        ? 'text-[var(--accent-primary-fg)]'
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
              <div
                key="tab-shift"
                id="panel-shift"
                role="tabpanel"
                aria-labelledby="tab-shift"
                className="animate-panel-in grid items-center gap-8 lg:grid-cols-12"
              >
                <div className="space-y-4 lg:col-span-7">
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

                  {/* Interactive What-If Forecast Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <div className="inline-flex rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
                      {([486, 600] as const).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setTargetPreset(preset)}
                          className={cn(
                            'pressable rounded-[7px] px-2.5 py-1.5 text-xs font-semibold transition-colors',
                            targetPreset === preset
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          {preset}h preset
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSaturdayMakeup((v) => !v)}
                      className={cn(
                        'pressable inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-xs font-medium transition-colors',
                        saturdayMakeup
                          ? 'border-[var(--accent-primary)]/40 bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {saturdayMakeup ? 'Saturday make-up: ON (+8h/wk)' : '+ Simulate Saturday shift'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 lg:col-span-5">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      Required OJT Hours
                    </p>
                    <p className="tabular-nums text-2xl font-bold tracking-tight">
                      {baseHours.toFixed(1)}h{' '}
                      <span className="text-sm font-normal text-[var(--text-secondary)]">
                        / {targetPreset}h
                      </span>
                    </p>
                    <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                      {Math.max(0, targetPreset - baseHours).toFixed(1)}h remaining · Expected
                      completion:{' '}
                      <span className="font-semibold text-[var(--accent-primary)]">
                        {projectedDate}
                      </span>
                    </p>
                  </div>
                  <svg
                    width="82"
                    height="82"
                    viewBox="0 0 78 78"
                    className="shrink-0"
                    aria-hidden="true"
                  >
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
                      {Math.round(explorerPct)}%
                    </text>
                  </svg>
                </div>
              </div>
            )}

            {activeTab === 'journal' && (
              <div
                key="tab-journal"
                id="panel-journal"
                role="tabpanel"
                aria-labelledby="tab-journal"
                className="animate-panel-in grid items-start gap-6 lg:grid-cols-12"
              >
                <div className="space-y-3 lg:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                        Thu, Dec 24, 2026
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors duration-200',
                          journalPrivate
                            ? 'bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                            : 'bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]',
                        )}
                      >
                        {journalPrivate ? (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3 w-3" aria-hidden="true" />
                        )}
                        {journalPrivate ? 'Private entry' : 'Included in Weekly Report'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setJournalPrivate((v) => !v)}
                      className="pressable rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                    >
                      Toggle visibility
                    </button>
                  </div>

                  <h3 className="text-lg font-semibold tracking-tight">
                    Refactored DTR export query &amp; added unit tests
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Paired with Engr. Marco Reyes to optimize weekly attendance aggregation in
                    PostgreSQL and verified lunch-break deductions across split shifts.
                  </p>
                </div>

                <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 lg:col-span-4">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Skills &amp; Stack Tagged
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {['TypeScript', 'PostgreSQL', 'Testing'].map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <p className="border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                    {journalPrivate
                      ? 'Visible only to you — never exposed to host supervisors.'
                      : 'Formatted automatically into your end-of-week accomplishment summary.'}
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'dtr' && (
              <div
                key="tab-dtr"
                id="panel-dtr"
                role="tabpanel"
                aria-labelledby="tab-dtr"
                className="animate-panel-in space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold">Daily Time Record · Dec 16–31, 2026</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Maya Santos · PUP BSCS · NexusLabs PH
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDtrShowVerifyStamp((v) => !v)}
                      className={cn(
                        'pressable inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        dtrShowVerifyStamp
                          ? 'border-[var(--status-verified-fg)]/30 bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {dtrShowVerifyStamp ? 'Adviser Verify Hash: Shown' : 'Preview Verify Hash'}
                    </button>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]">
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      Print-ready A4 PDF &amp; CSV
                    </span>
                  </div>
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

                {dtrShowVerifyStamp && (
                  <div className="animate-dtr-row flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--status-verified-fg)]/25 bg-[var(--status-verified-bg)]/55 px-3.5 py-2 text-xs text-[var(--status-verified-fg)]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Tamper-evident read-only link ready for OJT coordinator review
                    </span>
                    <code className="tabular-nums font-mono text-[11px] opacity-90">
                      sha256:9f4a...c82e
                    </code>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Personal Mode vs Optional Organization Mode */}
        <section
          id="personal-mode"
          ref={privacyReveal.ref}
          className={cn(
            'reveal-base scroll-mt-20 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-16 lg:py-20',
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
              <div className="stagger-card bento-card relative overflow-hidden rounded-[16px] border-2 border-[var(--accent-primary)] bg-[var(--bg-canvas)] p-5 shadow-[var(--shadow-card)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[var(--accent-primary)]"
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--accent-primary)]">
                    Default · Always Free
                  </span>
                  <Lock className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                </div>
                <h3 className="mt-1.5 text-base font-semibold">Personal Mode</h3>
                <ul className="mt-3.5 space-y-2.5 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    Unlimited shift tracking &amp; placements
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    Private accomplishment journal
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    Printable PH CSC Form 48 PDF &amp; CSV
                  </li>
                </ul>
              </div>

              <div className="stagger-card bento-card rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Optional · Invite Only
                  </span>
                  <QrCode className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                </div>
                <h3 className="mt-1.5 text-base font-semibold">Organization Link</h3>
                <ul className="mt-3.5 space-y-2.5 text-xs text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    Rotating HMAC QR kiosk check-in
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    Supervisor shift review &amp; approvals
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    Personal journal stays strictly private
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Editorial Atelier Final CTA */}
        <section
          ref={ctaReveal.ref}
          className={cn(
            'reveal-base mx-auto max-w-[1240px] px-4 py-16 sm:px-8 lg:py-20',
            ctaReveal.visible ? 'reveal-visible' : 'reveal-hidden',
          )}
        >
          <div className="relative overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center shadow-[var(--shadow-card)] sm:p-14">
            <div
              aria-hidden="true"
              className="atelier-grid pointer-events-none absolute inset-0 opacity-55"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,color-mix(in_srgb,var(--accent-primary)_14%,transparent),transparent)]"
            />

            <div className="relative mx-auto flex max-w-[540px] flex-col items-center gap-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
                Ready in under 60 seconds
              </span>
              <h2 className="text-2xl font-bold tracking-tight sm:text-4xl">
                Ready for a{' '}
                <span className="font-serif font-medium italic text-[var(--accent-primary)]">
                  calmer OJT?
                </span>
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15.5px]">
                Set up your first internship placement in under 60 seconds and keep every hour,
                skill, and DTR organized in one place.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button asChild className="group min-h-12 px-6 font-semibold">
                  <Link to="/auth/register">
                    Create free personal workspace
                    <ArrowRight className="cta-arrow h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button variant="secondary" asChild className="min-h-12 px-6">
                  <Link to="/auth/login">Sign in or try Demo QA</Link>
                </Button>
              </div>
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
