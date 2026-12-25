import {
  calculatePlannedDailyMinutes,
  DEFAULT_TIMEZONE,
  type BreakPolicy,
} from '@shared/domain';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Pencil,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import type { PlacementAttendanceBundle } from '@/features/attendance/api';
import { ShiftCard } from '@/features/attendance/ShiftCard';
import type { HolidayRow, PlacementWithSchedule } from '@/features/placements/types';
import { CompletionSimulatorModal } from './CompletionSimulatorModal';

const RING_RADIUS = 38;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatLiveClock(timezone: string): { time: string; date: string; greeting: string } {
  const now = new Date();
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(now);
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(now);
  const hour24 = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      hour12: false,
    }).format(now),
  );
  const greeting =
    hour24 < 12 ? 'Good morning' : hour24 < 18 ? 'Good afternoon' : 'Good evening';
  return { time, date, greeting };
}

function formatHolidayParts(isoDate: string): { month: string; day: string; weekday: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return { month: '—', day: '—', weekday: '' };
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    month: new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(dt),
    day: String(d).padStart(2, '0'),
    weekday: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(dt),
  };
}

function formatCompletionDateFriendly(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export interface DashboardViewProps {
  fullName: string;
  activePlacement: PlacementWithSchedule | null;
  upcomingHolidays: HolidayRow[];
  attendanceBundle?: PlacementAttendanceBundle | null;
  attendanceLoading?: boolean;
  hasTodayJournal?: boolean;
}

export function DashboardView({
  fullName,
  activePlacement,
  upcomingHolidays,
  attendanceBundle = null,
  attendanceLoading = false,
  hasTodayJournal = false,
}: DashboardViewProps) {
  const timezone = activePlacement?.timezone ?? DEFAULT_TIMEZONE;
  const [clock, setClock] = useState(() => formatLiveClock(timezone));
  const [simOpen, setSimOpen] = useState(false);
  const [ringReady, setRingReady] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setRingReady(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    setClock(formatLiveClock(timezone));
    const timer = window.setInterval(() => {
      setClock(formatLiveClock(timezone));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timezone]);

  const firstName = fullName.trim().split(/\s+/)[0] || 'Intern';

  if (!activePlacement) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="text-xs text-[var(--text-secondary)]">{clock.date}</p>
          <h1 className="text-[22px] font-semibold tracking-tight">Welcome, {firstName}</h1>
        </div>

        <Card>
          <CardContent className="space-y-4 p-6 text-center sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="mx-auto max-w-md space-y-1.5">
              <h2 className="text-lg font-semibold">Set up your first OJT placement</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Configure your host company or site, required hours (e.g., 300h, 486h, or 600h), and
                daily work schedule in under 60 seconds.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-2.5 sm:flex-row">
              <Button asChild className="group">
                <Link to="/onboarding">
                  Start 60-second setup
                  <ArrowRight className="cta-arrow h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link to="/app/placements/new">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add placement manually
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const schedule = activePlacement.activeSchedule;
  const planned = schedule
    ? calculatePlannedDailyMinutes({
        scheduledStartTime: schedule.scheduled_start_time,
        scheduledEndTime: schedule.scheduled_end_time,
        isOvernight: schedule.is_overnight,
        breakPolicy: schedule.break_policy as BreakPolicy,
        defaultBreakMinutes: schedule.default_break_minutes,
        autoBreakThresholdMinutes: schedule.auto_break_threshold_minutes,
      })
    : null;

  const renderedMinutes = attendanceBundle?.summary.progressCreditedMinutes ?? 0;
  const renderedHours = renderedMinutes / 60;
  const requiredHours = Number(activePlacement.required_hours);
  const remainingHours = Math.max(0, (attendanceBundle?.summary.remainingMinutes ?? requiredHours * 60) / 60);
  const pct = attendanceBundle
    ? attendanceBundle.summary.completionPercent
    : requiredHours > 0
      ? Math.min(100, (renderedHours / requiredHours) * 100)
      : 0;
  const todaySummary = attendanceBundle
    ? (attendanceBundle.summary.daysByDate[attendanceBundle.todayLocalDate] ?? null)
    : null;
  const expectedCompletionDate =
    attendanceBundle?.forecast.status === 'completed'
      ? 'Completed!'
      : attendanceBundle?.forecast.estimatedCompletionDate ?? activePlacement.expected_end_date ?? '—';

  const animatedPct = ringReady ? Math.min(100, Math.max(0, pct)) : 0;
  const ringOffset = RING_CIRCUMFERENCE * (1 - animatedPct / 100);

  return (
    <div className="app-stagger space-y-4 sm:space-y-5">
      {/* Greeting */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--text-secondary)]">{clock.date}</p>
          <h1 className="mt-0.5 truncate text-[22px] font-semibold tracking-tight text-[var(--text-primary)] sm:text-[24px]">
            {clock.greeting}, {firstName}
          </h1>
        </div>
        <Button variant="secondary" size="sm" asChild className="min-h-10 shrink-0 px-3">
          <Link to={`/app/placements/${activePlacement.id}/edit`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Edit placement</span>
            <span className="sm:hidden">Edit</span>
          </Link>
        </Button>
      </div>

      {/* Bento Grid: Above-the-fold Live Shift Card + Apple Health-inspired Progress Ring */}
      <div className="grid gap-3.5 sm:gap-4 lg:grid-cols-12">
        <div data-tour="shift-card" className="lg:col-span-7">
          <ShiftCard
            placement={activePlacement}
            shiftState={attendanceBundle?.summary.currentShiftState ?? null}
            todaySummary={todaySummary}
            isLoading={attendanceLoading}
          />
        </div>

        {/* OJT Hours Progress Card */}
        <Card data-tour="progress-card" className="card-interactive lg:col-span-5">
          <CardContent className="flex h-full flex-col justify-between gap-4 p-4 sm:gap-5 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    OJT Hours Progress
                  </p>
                  {attendanceBundle && (
                    <button
                      type="button"
                      onClick={() => setSimOpen(true)}
                      className="pressable inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--status-self-bg)] px-3 py-1 text-[11px] font-medium text-[var(--status-self-fg)] transition-opacity hover:opacity-90"
                    >
                      <Calculator className="h-3 w-3" aria-hidden="true" />
                      What-If Forecast
                    </button>
                  )}
                </div>
                <p className="tabular-nums text-[26px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
                  {renderedHours.toFixed(1)} / {requiredHours} hrs
                </p>
                <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                  {remainingHours.toFixed(1)} hrs remaining
                </p>
              </div>

              {/* Animated SVG Progress Ring */}
              <svg
                width="88"
                height="88"
                viewBox="0 0 88 88"
                className="shrink-0"
                aria-label={`${pct.toFixed(1)} percent completed`}
              >
                <circle
                  cx="44"
                  cy="44"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-[var(--bg-subtle)]"
                />
                <circle
                  cx="44"
                  cy="44"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 44 44)"
                  className="ring-progress text-[var(--accent-primary)]"
                />
                <text
                  x="44"
                  y="48"
                  textAnchor="middle"
                  className="tabular-nums fill-[var(--text-primary)] text-[14px] font-semibold"
                >
                  {Math.round(pct)}%
                </text>
              </svg>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                <p className="text-[var(--text-secondary)]">Planned / day</p>
                <p className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {planned ? planned.formatted : '—'}
                </p>
              </div>
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                <p className="text-[var(--text-secondary)]">Expected Completion</p>
                <p className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {formatCompletionDateFriendly(expectedCompletionDate)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Compact Today's Journal Nudge */}
      <Card className="card-interactive">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] ${
                hasTodayJournal
                  ? 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]'
                  : 'bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
              }`}
            >
              {hasTodayJournal ? (
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              ) : (
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {hasTodayJournal ? "Today's journal is logged" : "Log today's accomplishments"}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {hasTodayJournal
                  ? 'Private by default — add proof screenshots or reflections anytime.'
                  : 'Capture tasks, skills learned, and proof screenshots while fresh.'}
              </p>
            </div>
          </div>
          <Button variant={hasTodayJournal ? 'secondary' : 'primary'} size="sm" asChild className="group">
            <Link to="/app/journal">
              {hasTodayJournal ? 'View / Edit Entry' : 'Write Entry'}
              <ArrowRight className="cta-arrow h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Upcoming PH Holidays */}
      <Card>
        <CardContent className="space-y-3 p-4 sm:space-y-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Upcoming Philippine Holidays
              </h2>
            </div>
            <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              Excluded from forecast
            </span>
          </div>

          {upcomingHolidays.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Holiday calendar loads automatically once connected to your Supabase database.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {upcomingHolidays.map((h) => {
                const parts = formatHolidayParts(h.holiday_date);
                return (
                  <li
                    key={h.id}
                    className="flex items-center justify-between gap-3 rounded-[10px] px-1.5 py-2.5 transition-colors duration-150 hover-surface"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] leading-none">
                        <span className="text-[9px] font-semibold uppercase text-[var(--accent-primary)]">
                          {parts.month}
                        </span>
                        <span className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                          {parts.day}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">{h.name}</p>
                        <p className="text-xs capitalize text-[var(--text-secondary)]">
                          {parts.weekday ? `${parts.weekday} • ` : ''}
                          {h.holiday_type.replace('_', ' ')} holiday
                        </p>
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                      {h.holiday_date}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      {attendanceBundle && (
        <CompletionSimulatorModal
          open={simOpen}
          onOpenChange={setSimOpen}
          baseInput={{
            requiredHours,
            progressCreditedMinutes: renderedMinutes,
            schedules: attendanceBundle.schedules,
            holidays: attendanceBundle.holidays,
            fromDate: attendanceBundle.todayLocalDate,
            completedWorkdays: attendanceBundle.summary.completedWorkdays,
          }}
          baselineDate={attendanceBundle.forecast.estimatedCompletionDate}
        />
      )}
    </div>
  );
}
