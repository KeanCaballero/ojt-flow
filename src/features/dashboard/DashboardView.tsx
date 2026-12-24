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

function formatLiveClock(timezone: string): { time: string; date: string } {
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
  return { time, date };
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
                Configure your host company, required hours (e.g., 486h or 600h), and daily work
                schedule in under 60 seconds.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-2.5 sm:flex-row">
              <Button asChild>
                <Link to="/onboarding">
                  Start 60-second setup
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
  const etaDate =
    attendanceBundle?.forecast.status === 'completed'
      ? 'Completed!'
      : attendanceBundle?.forecast.estimatedCompletionDate ?? activePlacement.expected_end_date ?? '—';

  return (
    <div className="space-y-5">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs text-[var(--text-secondary)]">{clock.date}</p>
          <h1 className="text-[22px] font-semibold tracking-tight">Good day, {firstName}</h1>
        </div>
        <Button variant="ghost" size="sm" asChild className="min-h-11">
          <Link to={`/app/placements/${activePlacement.id}/edit`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit placement
          </Link>
        </Button>
      </div>

      {/* Bento Grid: Above-the-fold Live Shift Card + Progress */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ShiftCard
            placement={activePlacement}
            shiftState={attendanceBundle?.summary.currentShiftState ?? null}
            todaySummary={todaySummary}
            isLoading={attendanceLoading}
          />
        </div>

        {/* OJT Hours Progress Card */}
        <Card className="lg:col-span-5">
          <CardContent className="flex h-full flex-col justify-between space-y-4 p-5">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--text-secondary)]">OJT Hours Progress</p>
                {attendanceBundle && (
                  <button
                    type="button"
                    onClick={() => setSimOpen(true)}
                    className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--status-self-bg)]"
                  >
                    <Calculator className="h-3 w-3" aria-hidden="true" />
                    What-If ETA
                  </button>
                )}
              </div>
              <p className="tabular-nums text-2xl font-semibold tracking-tight">
                {renderedHours.toFixed(1)} / {requiredHours} hrs
              </p>
              <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                {pct.toFixed(1)}% completed • {remainingHours.toFixed(1)} hrs remaining
              </p>
            </div>

            <div className="space-y-3">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-[10px] bg-[var(--bg-subtle)] px-3 py-2.5">
                  <p className="text-[var(--text-secondary)]">Planned / day</p>
                  <p className="tabular-nums mt-0.5 font-semibold text-[var(--text-primary)]">
                    {planned ? planned.formatted : '—'}
                  </p>
                </div>
                <div className="rounded-[10px] bg-[var(--bg-subtle)] px-3 py-2.5">
                  <p className="text-[var(--text-secondary)]">Estimated ETA</p>
                  <p className="tabular-nums mt-0.5 font-semibold text-[var(--text-primary)]">
                    {etaDate}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Q4 Compact Today's Journal Nudge (cleanly below above-the-fold Shift Card + Progress) */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${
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
          <Button variant={hasTodayJournal ? 'secondary' : 'primary'} size="sm" asChild>
            <Link to="/app/journal">
              {hasTodayJournal ? 'View / Edit Entry' : 'Write Entry'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Upcoming PH Holidays */}
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Upcoming Philippine Holidays</h2>
            </div>
            <span className="text-xs text-[var(--text-muted)]">Excluded from ETA</span>
          </div>

          {upcomingHolidays.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Holiday calendar loads automatically once connected to your Supabase database.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {upcomingHolidays.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{h.name}</span>
                  <span className="tabular-nums shrink-0 text-[var(--text-secondary)]">
                    {h.holiday_date}
                  </span>
                </li>
              ))}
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
