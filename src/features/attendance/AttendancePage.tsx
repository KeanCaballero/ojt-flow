import {
  DEFAULT_TIMEZONE,
  formatLocalTimeShort,
  formatMinutesShort,
  type DayStatus,
  type DaySummary,
} from '@shared/domain';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSearch,
  Flag,
  History,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { usePlacements } from '@/features/placements/api';
import { mapPlacementToPolicy, usePlacementAttendance } from './api';
import { AuditTimelineDrawer } from './AuditTimelineDrawer';
import { ShiftCard } from './ShiftCard';

type AttendanceTab = 'today' | 'history' | 'calendar';
type HistoryFilter = 'all' | 'attention' | 'adjusted';

const STATUS_BADGE: Record<
  DayStatus,
  { label: string; short: string; className: string }
> = {
  present: {
    label: 'Present',
    short: 'OK',
    className: 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]',
  },
  late: {
    label: 'Late',
    short: 'Late',
    className: 'bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]',
  },
  incomplete: {
    label: 'Incomplete',
    short: 'Inc',
    className: 'bg-[var(--status-flagged-bg)] text-[var(--status-flagged-fg)]',
  },
  needs_resolution: {
    label: 'Needs Fix',
    short: 'Fix',
    className: 'bg-[var(--status-flagged-bg)] text-[var(--status-flagged-fg)]',
  },
  holiday: {
    label: 'Holiday',
    short: 'Hol',
    className: 'bg-[var(--status-self-bg)] text-[var(--status-self-fg)]',
  },
  absent: {
    label: 'Absent',
    short: 'Abs',
    className: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
  },
  rest_day: {
    label: 'Rest',
    short: '—',
    className: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
  },
};

function formatHumanDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function getMonthBounds(year: number, monthIndex0: number): { start: string; end: string; label: string } {
  const first = new Date(Date.UTC(year, monthIndex0, 1));
  const last = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(first);
  return { start: fmt(first), end: fmt(last), label };
}

export function AttendancePage() {
  const { data: placements, isLoading: placementsLoading } = usePlacements();
  const activePlacement =
    placements?.find((p) => p.is_primary && p.status !== 'archived') ??
    placements?.find((p) => p.status !== 'archived') ??
    null;

  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<AttendanceTab>(() => {
    const t = searchParams.get('tab');
    return t === 'history' || t === 'calendar' ? t : 'today';
  });

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'today' || t === 'history' || t === 'calendar') {
      setActiveTab(t);
    }
  }, [searchParams]);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getUTCFullYear());
  const [calMonth, setCalMonth] = useState(now.getUTCMonth());

  const monthBounds = useMemo(() => getMonthBounds(calYear, calMonth), [calYear, calMonth]);

  const rangeStart =
    activePlacement && monthBounds.start < activePlacement.start_date
      ? monthBounds.start
      : activePlacement?.start_date;
  const rangeEnd = monthBounds.end;

  const { data: bundle, isLoading: attendanceLoading } = usePlacementAttendance(activePlacement, {
    rangeStart,
    rangeEnd,
  });

  const timezone = activePlacement?.timezone || DEFAULT_TIMEZONE;

  const historyDays = useMemo(() => {
    if (!bundle) return [];
    return [...bundle.summary.days]
      .filter((d) => d.rawEvents.length > 0 || d.adjustments.length > 0)
      .filter((d) => {
        if (historyFilter === 'attention') {
          return (
            d.dayStatus === 'incomplete' ||
            d.dayStatus === 'needs_resolution' ||
            d.anomalyFlags.length > 0
          );
        }
        if (historyFilter === 'adjusted') {
          return d.adjustments.length > 0;
        }
        return true;
      })
      .reverse();
  }, [bundle, historyFilter]);

  const calendarCells = useMemo(() => {
    const firstUtc = new Date(Date.UTC(calYear, calMonth, 1));
    const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
    // Monday-first grid (0=Mon .. 6=Sun)
    const startPad = (firstUtc.getUTCDay() + 6) % 7;
    const cells: Array<{ date: string | null; dayNum: number | null; summary: DaySummary | null }> =
      [];

    for (let i = 0; i < startPad; i++) {
      cells.push({ date: null, dayNum: null, summary: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(
        2,
        '0',
      )}`;
      cells.push({
        date: dateStr,
        dayNum: d,
        summary: bundle?.summary.daysByDate[dateStr] ?? null,
      });
    }
    return cells;
  }, [calYear, calMonth, bundle]);

  const monthStats = useMemo(() => {
    let workedDays = 0;
    let totalMinutes = 0;
    let holidaysCount = 0;
    let attentionCount = 0;
    for (const cell of calendarCells) {
      const d = cell.summary;
      if (!d) continue;
      if (d.creditableMinutes > 0 || d.dayStatus === 'present' || d.dayStatus === 'late') {
        workedDays += 1;
        totalMinutes += d.creditableMinutes;
      }
      if (d.dayStatus === 'holiday') holidaysCount += 1;
      if (d.dayStatus === 'incomplete' || d.dayStatus === 'needs_resolution') {
        attentionCount += 1;
      }
    }
    return { workedDays, totalMinutes, holidaysCount, attentionCount };
  }, [calendarCells]);

  if (placementsLoading) {
    return (
      <div className="space-y-4">
        <div className="skeleton-shimmer h-10 w-56 rounded-[10px] bg-[var(--bg-subtle)]" />
        <div className="skeleton-shimmer h-56 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  if (!activePlacement) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
          <h1 className="text-lg font-semibold">No active placement yet</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Create an OJT placement first to start logging shifts and viewing your attendance ledger.
          </p>
          <Button asChild>
            <Link to="/onboarding">Set up placement</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const todaySummary = bundle ? (bundle.summary.daysByDate[bundle.todayLocalDate] ?? null) : null;
  const selectedDay =
    selectedDate && bundle ? (bundle.summary.daysByDate[selectedDate] ?? null) : null;

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(calYear, calMonth + delta, 1));
    setCalYear(next.getUTCFullYear());
    setCalMonth(next.getUTCMonth());
  };

  return (
    <div className="space-y-5">
      {/* Header + Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Attendance</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {activePlacement.company_name} • {timezone}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Attendance view"
          className="grid w-full grid-cols-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 sm:inline-flex sm:w-auto"
        >
          {(
            [
              { id: 'today', label: 'Today', icon: Clock },
              { id: 'history', label: 'History', icon: History },
              { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`pressable inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[9px] px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] shadow-[var(--shadow-primary-btn)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TODAY TAB */}
      {activeTab === 'today' && (
        <div key="tab-today" className="animate-panel-in grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ShiftCard
              placement={activePlacement}
              shiftState={bundle?.summary.currentShiftState ?? null}
              todaySummary={todaySummary}
              isLoading={attendanceLoading}
            />
          </div>

          <Card className="lg:col-span-5">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Today&apos;s Summary</h2>
                {todaySummary && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedDate(todaySummary.businessDate)}
                  >
                    <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                    Fix Punch / Make-Up
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                  <p className="text-[var(--text-secondary)]">Credited</p>
                  <p className="tabular-nums mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                    {formatMinutesShort(todaySummary?.creditableMinutes ?? 0)}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                  <p className="text-[var(--text-secondary)]">Break</p>
                  <p className="tabular-nums mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                    {todaySummary?.deductedBreakMinutes ?? 0}m
                  </p>
                </div>
              </div>

              {todaySummary && todaySummary.effectiveEvents.length > 0 ? (
                <ul className="divide-y divide-[var(--border-hairline)] text-xs">
                  {todaySummary.effectiveEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className={`flex items-center justify-between py-2.5 ${
                        ev.isVoided ? 'opacity-50 line-through' : ''
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium capitalize text-[var(--text-primary)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
                        {ev.eventType.replace('_', ' ')}
                      </span>
                      <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                        {formatLocalTimeShort(ev.effectiveTimestamp, timezone)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-[12px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-5 text-center">
                  <p className="text-xs text-[var(--text-secondary)]">
                    No punches logged today yet. Tap <strong>Time In</strong> to begin your shift.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* HISTORY TAB */}
      {activeTab === 'history' && (
        <Card key="tab-history" className="animate-panel-in">
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Attendance Ledger</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Tap any shift row to inspect raw timestamps or add audited adjustments.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'attention', label: 'Needs Attention' },
                    { id: 'adjusted', label: 'Adjusted' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`pressable rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      historyFilter === f.id
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {historyDays.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-10 text-center">
                <History className="mx-auto h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                  No matching attendance records
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Logged shifts for this filter will appear here with full audit details.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {historyDays.map((day) => {
                  const badge = STATUS_BADGE[day.dayStatus];
                  const firstIn = day.sessions[0]?.timeIn.effectiveTimestamp;
                  const lastSession = day.sessions[day.sessions.length - 1];
                  const lastOut = lastSession?.timeOut?.effectiveTimestamp;
                  const isOvernightOut = Boolean(lastSession?.timeOutNextDay);

                  return (
                    <li key={day.businessDate}>
                      <button
                        type="button"
                        onClick={() => setSelectedDate(day.businessDate)}
                        className="pressable hover-surface flex w-full items-center justify-between gap-3 rounded-[10px] px-2.5 py-3 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                              {formatHumanDate(day.businessDate)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            {day.adjustments.length > 0 && (
                              <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                Adjusted
                              </span>
                            )}
                          </div>
                          <p className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
                            {firstIn ? formatLocalTimeShort(firstIn, timezone) : '—'} →{' '}
                            {lastOut ? formatLocalTimeShort(lastOut, timezone) : 'Open'}
                            {isOvernightOut ? ' (+1d)' : ''}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                            {formatMinutesShort(day.creditableMinutes)}
                          </p>
                          <p className="text-[11px] font-medium text-[var(--accent-primary)]">
                            Inspect
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* CALENDAR TAB */}
      {activeTab === 'calendar' && (
        <div key="tab-calendar" className="animate-panel-in space-y-3.5 sm:space-y-4">
          {/* Monthly KPI Strip (Compact 4-up bar on mobile so full calendar fits above fold) */}
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            <Card>
              <CardContent className="p-2.5 text-center sm:p-3.5 sm:text-left">
                <p className="truncate text-[10px] font-medium text-[var(--text-secondary)] sm:text-[11px]">
                  <span className="sm:hidden">Worked</span>
                  <span className="hidden sm:inline">Days Worked</span>
                </p>
                <p className="tabular-nums mt-0.5 text-base font-semibold text-[var(--text-primary)] sm:mt-1 sm:text-xl">
                  {monthStats.workedDays}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-2.5 text-center sm:p-3.5 sm:text-left">
                <p className="truncate text-[10px] font-medium text-[var(--text-secondary)] sm:text-[11px]">
                  <span className="sm:hidden">Hours</span>
                  <span className="hidden sm:inline">Credited Hours</span>
                </p>
                <p className="tabular-nums mt-0.5 text-base font-semibold text-[var(--accent-primary)] sm:mt-1 sm:text-xl">
                  {(monthStats.totalMinutes / 60).toFixed(1)}h
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-2.5 text-center sm:p-3.5 sm:text-left">
                <p className="truncate text-[10px] font-medium text-[var(--text-secondary)] sm:text-[11px]">
                  <span className="sm:hidden">Holidays</span>
                  <span className="hidden sm:inline">PH Holidays</span>
                </p>
                <p className="tabular-nums mt-0.5 text-base font-semibold text-[var(--text-primary)] sm:mt-1 sm:text-xl">
                  {monthStats.holidaysCount}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-2.5 text-center sm:p-3.5 sm:text-left">
                <p className="truncate text-[10px] font-medium text-[var(--text-secondary)] sm:text-[11px]">
                  <span className="sm:hidden">Alerts</span>
                  <span className="hidden sm:inline">Needs Attention</span>
                </p>
                <p
                  className={`tabular-nums mt-0.5 text-base font-semibold sm:mt-1 sm:text-xl ${
                    monthStats.attentionCount > 0
                      ? 'text-[var(--status-flagged-fg)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {monthStats.attentionCount}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="space-y-3 p-3.5 sm:space-y-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">{monthBounds.label}</h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Tap any date to inspect punches, void a wrong tap, or add make-up hours.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {bundle?.forecast.estimatedCompletionDate && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const [y, m] = bundle.forecast.estimatedCompletionDate!.split('-').map(Number);
                        if (y && m) {
                          setCalYear(y);
                          setCalMonth(m - 1);
                        }
                      }}
                      className="hidden text-[var(--accent-primary)] sm:inline-flex"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      Target: {bundle.forecast.estimatedCompletionDate}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const d = new Date();
                      setCalYear(d.getUTCFullYear());
                      setCalMonth(d.getUTCMonth());
                    }}
                  >
                    Today
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Previous month"
                    onClick={() => shiftMonth(-1)}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Next month"
                    onClick={() => shiftMonth(1)}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>

              {/* Compact Per-Month Summary Pill Strip */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {(() => {
                  const monthDays = calendarCells
                    .map((c) => c.summary)
                    .filter((s): s is DaySummary => Boolean(s));
                  const monthCreditedMin = monthDays.reduce((acc, d) => acc + d.creditableMinutes, 0);
                  const monthLoggedDays = monthDays.filter((d) => d.creditableMinutes > 0).length;
                  const monthHolidays = monthDays.filter((d) => d.dayStatus === 'holiday').length;
                  return (
                    <>
                      <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)]">
                        {formatMinutesShort(monthCreditedMin)} credited
                      </span>
                      <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-medium text-[var(--text-secondary)]">
                        {monthLoggedDays} {monthLoggedDays === 1 ? 'day' : 'days'} logged
                      </span>
                      {monthHolidays > 0 && (
                        <span className="tabular-nums rounded-full bg-[var(--status-self-bg)]/70 px-2.5 py-1 font-medium text-[var(--status-self-fg)]">
                          {monthHolidays} PH {monthHolidays === 1 ? 'holiday' : 'holidays'}
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--text-muted)] sm:gap-1.5">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div
                key={`${calYear}-${calMonth}`}
                className="animate-panel-in grid grid-cols-7 gap-1 sm:gap-1.5"
              >
                {calendarCells.map((cell, idx) => {
                  if (!cell.date || !cell.dayNum) {
                    return <div key={`empty-${idx}`} className="h-13 sm:h-16" />;
                  }
                  const day = cell.summary;
                  const badge = day ? STATUS_BADGE[day.dayStatus] : null;
                  const isToday = cell.date === bundle?.todayLocalDate;
                  const isTargetEnd = cell.date === bundle?.forecast.estimatedCompletionDate;
                  const hasWarning =
                    day?.dayStatus === 'incomplete' || day?.dayStatus === 'needs_resolution';
                  const isQuietDay =
                    !day || day.dayStatus === 'rest_day' || (day.dayStatus === 'absent' && day.creditableMinutes === 0);

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setSelectedDate(cell.date)}
                      className={`pressable relative flex h-13 flex-col items-center justify-between rounded-[10px] border px-0.5 py-1.5 text-xs transition-[border-color,background-color,transform] duration-150 sm:h-16 sm:rounded-[11px] sm:p-1.5 ${
                        isToday
                          ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)]/25 ring-1 ring-[var(--accent-primary)]/40'
                          : isTargetEnd
                            ? 'border-[var(--accent-primary)]/70 bg-[var(--status-self-bg)]/35'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/45'
                      }`}
                    >
                      <span
                        className={`tabular-nums inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium ${
                          isToday
                            ? 'bg-[var(--accent-primary)] font-semibold text-[var(--accent-primary-fg)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>

                      {isTargetEnd ? (
                        <span className="inline-flex max-w-full items-center gap-0.5 truncate rounded-full bg-[var(--accent-primary)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent-primary-fg)] sm:text-[10px]">
                          <Flag className="hidden h-2.5 w-2.5 sm:inline" aria-hidden="true" />
                          Finish
                        </span>
                      ) : day && badge && !isQuietDay ? (
                        <span
                          className={`inline-flex max-w-full items-center gap-0.5 truncate rounded-full px-1 py-0.5 text-[9px] font-semibold sm:px-1.5 sm:text-[10px] ${badge.className}`}
                        >
                          {hasWarning ? (
                            <AlertCircle className="hidden h-2.5 w-2.5 sm:inline" aria-hidden="true" />
                          ) : day.dayStatus === 'present' ? (
                            <CheckCircle2 className="hidden h-2.5 w-2.5 sm:inline" aria-hidden="true" />
                          ) : null}
                          {day.creditableMinutes >= 6
                            ? `${(day.creditableMinutes / 60).toFixed(1)}h`
                            : day.creditableMinutes > 0
                              ? `${day.creditableMinutes}m`
                              : badge.short}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[var(--text-muted)]/70">
                          {day?.dayStatus === 'absent' ? 'Abs' : '·'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--status-approved-fg)]" aria-hidden="true" />
                  Present
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--status-pending-fg)]" aria-hidden="true" />
                  Late
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
                  PH Holiday / Finish Target
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--status-flagged-fg)]" aria-hidden="true" />
                  Incomplete / Fix
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tamper-Evident Audit Timeline Drawer */}
      {bundle && (
        <AuditTimelineDrawer
          open={Boolean(selectedDay)}
          onOpenChange={(isOpen) => {
            if (!isOpen) setSelectedDate(null);
          }}
          day={selectedDay}
          placement={mapPlacementToPolicy(activePlacement)}
          schedules={bundle.schedules}
          rawEvents={bundle.rawEvents}
          adjustments={bundle.adjustments}
          approvals={bundle.approvals}
          holidays={bundle.holidays}
        />
      )}
    </div>
  );
}
