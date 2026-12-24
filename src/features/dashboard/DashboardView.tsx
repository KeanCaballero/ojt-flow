import {
  calculatePlannedDailyMinutes,
  DEFAULT_TIMEZONE,
  formatTime12h,
} from '@shared/domain';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Pencil,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import type { HolidayRow, PlacementWithSchedule } from '@/features/placements/types';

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
}

export function DashboardView({
  fullName,
  activePlacement,
  upcomingHolidays,
}: DashboardViewProps) {
  const timezone = activePlacement?.timezone ?? DEFAULT_TIMEZONE;
  const [clock, setClock] = useState(() => formatLiveClock(timezone));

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
        breakPolicy: schedule.break_policy,
        defaultBreakMinutes: schedule.default_break_minutes,
        autoBreakThresholdMinutes: schedule.auto_break_threshold_minutes,
      })
    : null;

  const scheduleSummary = schedule
    ? `${formatTime12h(schedule.scheduled_start_time)} – ${formatTime12h(schedule.scheduled_end_time)}${
        schedule.is_overnight ? ' (+1d)' : ''
      } • ${
        schedule.break_policy === 'explicit_only'
          ? 'Explicit breaks'
          : `Auto ${schedule.default_break_minutes}m break`
      }`
    : 'No work schedule configured yet';

  const renderedHours = 0;
  const requiredHours = Number(activePlacement.required_hours);
  const remainingHours = Math.max(0, requiredHours - renderedHours);
  const pct = requiredHours > 0 ? Math.min(100, (renderedHours / requiredHours) * 100) : 0;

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

      {/* Bento Grid: Above-the-fold Shift Card + Progress */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Shift Status Card (always above the fold on 375x812) */}
        <Card className="lg:col-span-7">
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-[var(--text-primary)]">
                  {activePlacement.company_name}
                </p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {activePlacement.title}
                  {activePlacement.department ? ` • ${activePlacement.department}` : ''}
                </p>
              </div>
              <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                Self-Logged
              </span>
            </div>

            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-4">
              <p className="text-xs text-[var(--text-secondary)]">Current local time ({timezone})</p>
              <p className="tabular-nums mt-1 text-[32px] font-semibold leading-9 tracking-tight">
                {clock.time}
              </p>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{scheduleSummary}</p>
            </div>

            <Button disabled className="w-full">
              <Clock className="h-4 w-4" aria-hidden="true" />
              Live punching activates in M3
            </Button>
          </CardContent>
        </Card>

        {/* OJT Hours Progress Card */}
        <Card className="lg:col-span-5">
          <CardContent className="flex h-full flex-col justify-between space-y-4 p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--text-secondary)]">OJT Hours Progress</p>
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
                  <p className="text-[var(--text-secondary)]">Start date</p>
                  <p className="tabular-nums mt-0.5 font-semibold text-[var(--text-primary)]">
                    {activePlacement.start_date}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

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
    </div>
  );
}
