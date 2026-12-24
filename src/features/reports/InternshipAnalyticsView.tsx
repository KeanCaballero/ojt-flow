import { computeInternshipAnalytics, type DaySummary } from '@shared/domain';
import { Award, BarChart3, Clock, Flame, Sparkles, TrendingUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent } from '@/components/ui/Card';

interface InternshipAnalyticsViewProps {
  days: DaySummary[];
  journalEntries: Array<{
    entryDate: string;
    skillsLearned: string[];
    technologiesUsed: string[];
  }>;
  requiredHours: number;
}

export function InternshipAnalyticsView({
  days,
  journalEntries,
  requiredHours,
}: InternshipAnalyticsViewProps) {
  const [barsReady, setBarsReady] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setBarsReady(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const analytics = useMemo(
    () => computeInternshipAnalytics({ days, journalEntries }),
    [days, journalEntries],
  );

  const maxWeekHours = Math.max(
    8,
    ...analytics.weeklyHours.map((w) => w.hours),
  );
  const maxSkillCount = Math.max(1, ...analytics.topSkills.map((s) => s.count));

  return (
    <div className="app-stagger space-y-4">
      {/* KPI Bento Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: 'On-Time Punctuality',
            value: `${analytics.punctualityRate}%`,
            sub: `Across ${analytics.loggedDaysCount} logged days`,
            icon: Award,
          },
          {
            label: 'Avg Daily Hours',
            value: `${analytics.averageDailyHours.toFixed(1)}h`,
            sub: `${analytics.totalCreditedHours.toFixed(1)}h / ${requiredHours}h goal`,
            icon: Clock,
          },
          {
            label: 'Active Workday Streak',
            value: `${analytics.currentStreakDays}d`,
            sub: 'Consecutive logged shifts',
            icon: Flame,
          },
          {
            label: 'Journal Reflections',
            value: `${analytics.totalJournalEntries}`,
            sub: `${analytics.topSkills.length} top skills tagged`,
            icon: Sparkles,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="card-interactive">
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {kpi.label}
                  </span>
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <p className="tabular-nums text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">{kpi.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Grid: Weekly Hours Bar Chart + Top Skills Ranked Bars */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="card-interactive lg:col-span-7">
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold">Weekly Credited Hours</h2>
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">Last 8 active weeks</span>
            </div>

            {analytics.weeklyHours.length === 0 ? (
              <p className="rounded-[12px] bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
                Log your first shift to see weekly credited hours trends here.
              </p>
            ) : (
              <div
                className="grid h-48 items-end gap-3 pt-4"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(4, analytics.weeklyHours.length)}, minmax(0, 1fr))`,
                }}
              >
                {analytics.weeklyHours.map((week, idx) => {
                  const pct = Math.max(8, Math.round((week.hours / maxWeekHours) * 100));
                  return (
                    <div
                      key={week.weekStart}
                      className="group flex h-full flex-col items-center justify-end gap-1.5"
                    >
                      <span className="tabular-nums text-[10px] font-semibold text-[var(--text-secondary)] transition-colors group-hover:text-[var(--accent-primary)]">
                        {week.hours.toFixed(0)}h
                      </span>
                      <div className="relative flex h-full w-full items-end overflow-hidden rounded-[8px] bg-[var(--bg-subtle)]/70">
                        <div
                          className="w-full origin-bottom rounded-[8px] bg-[var(--accent-primary)] transition-transform duration-500 ease-[var(--ease-out)]"
                          style={{
                            height: `${pct}%`,
                            transform: barsReady ? 'scaleY(1)' : 'scaleY(0.08)',
                            transitionDelay: `${idx * 45}ms`,
                          }}
                          title={`${week.weekLabel}: ${week.hours}h across ${week.daysLogged}d`}
                        />
                      </div>
                      <span className="truncate text-[10px] text-[var(--text-muted)]">
                        {week.weekLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="card-interactive lg:col-span-5">
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold">Top Skills &amp; Stack</h2>
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">From Journal</span>
            </div>

            {analytics.topSkills.length === 0 ? (
              <p className="rounded-[12px] bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
                Tag skills and tools in your daily journal entries to track your growth here.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {analytics.topSkills.map((skill, idx) => {
                  const pct = Math.max(12, Math.round((skill.count / maxSkillCount) * 100));
                  return (
                    <li key={skill.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {skill.name}
                        </span>
                        <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                          {skill.count} {skill.count === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full origin-left rounded-full bg-[var(--accent-primary)] transition-transform duration-500 ease-[var(--ease-out)]"
                          style={{
                            width: `${pct}%`,
                            transform: barsReady ? 'scaleX(1)' : 'scaleX(0.05)',
                            transitionDelay: `${idx * 45}ms`,
                          }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
