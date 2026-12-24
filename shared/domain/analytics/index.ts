import type { DaySummary } from '../attendance';

export interface WeeklyHoursPoint {
  weekStart: string;
  weekLabel: string;
  hours: number;
  daysLogged: number;
}

export interface SkillRankItem {
  name: string;
  count: number;
}

export interface InternshipAnalyticsSummary {
  weeklyHours: WeeklyHoursPoint[];
  punctualityRate: number; // 0..100
  averageDailyHours: number;
  currentStreakDays: number;
  loggedDaysCount: number;
  totalCreditedHours: number;
  topSkills: SkillRankItem[];
  totalJournalEntries: number;
}

export interface AnalyticsJournalInput {
  entryDate: string;
  skillsLearned: string[];
  technologiesUsed: string[];
}

function getMondayIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - diffToMon);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate(),
  ).padStart(2, '0')}`;
}

function formatShortMonthDay(isoDate: string): string {
  const [, m, d] = isoDate.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!m || !d) return isoDate;
  return `${months[m - 1] ?? 'Jan'} ${d}`;
}

/**
 * Pure internship analytics engine for M13 Reporting & Insights.
 */
export function computeInternshipAnalytics(params: {
  days: DaySummary[];
  journalEntries: AnalyticsJournalInput[];
}): InternshipAnalyticsSummary {
  const loggedDays = params.days
    .filter((d) => d.creditableMinutes > 0)
    .sort((a, b) => a.businessDate.localeCompare(b.businessDate));

  const totalCreditedMinutes = loggedDays.reduce((acc, d) => acc + d.creditableMinutes, 0);
  const totalCreditedHours = Math.round((totalCreditedMinutes / 60) * 10) / 10;
  const loggedDaysCount = loggedDays.length;
  const averageDailyHours =
    loggedDaysCount > 0 ? Math.round((totalCreditedMinutes / 60 / loggedDaysCount) * 10) / 10 : 0;

  // On-time punctuality rate across logged scheduled days
  const onTimeDays = loggedDays.filter((d) => d.lateMinutes === 0).length;
  const punctualityRate =
    loggedDaysCount > 0 ? Math.round((onTimeDays / loggedDaysCount) * 100) : 100;

  // Consecutive logged workday streak (ignoring rest_day & holiday gaps)
  const chronological = [...params.days].sort((a, b) => a.businessDate.localeCompare(b.businessDate));
  let streak = 0;
  for (let i = chronological.length - 1; i >= 0; i--) {
    const day = chronological[i];
    if (!day) continue;
    if (day.creditableMinutes > 0) {
      streak += 1;
    } else if (day.dayStatus === 'rest_day' || day.dayStatus === 'holiday') {
      continue;
    } else if (streak > 0) {
      break;
    }
  }

  // Group credited hours by ISO week (Monday start), keep latest 8 weeks
  const weekMap = new Map<string, { minutes: number; days: number }>();
  for (const d of loggedDays) {
    const monday = getMondayIsoDate(d.businessDate);
    const prev = weekMap.get(monday) ?? { minutes: 0, days: 0 };
    weekMap.set(monday, { minutes: prev.minutes + d.creditableMinutes, days: prev.days + 1 });
  }
  const weeklyHours: WeeklyHoursPoint[] = Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8)
    .map(([weekStart, stats]) => ({
      weekStart,
      weekLabel: formatShortMonthDay(weekStart),
      hours: Math.round((stats.minutes / 60) * 10) / 10,
      daysLogged: stats.days,
    }));

  // Top skills & technologies across journal entries (case-insensitive merge)
  const skillCounts = new Map<string, { label: string; count: number }>();
  for (const entry of params.journalEntries) {
    const uniqueInEntry = new Set<string>();
    for (const raw of [...entry.skillsLearned, ...entry.technologiesUsed]) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (uniqueInEntry.has(key)) continue;
      uniqueInEntry.add(key);
      const prev = skillCounts.get(key);
      skillCounts.set(key, { label: prev?.label ?? trimmed, count: (prev?.count ?? 0) + 1 });
    }
  }

  const topSkills: SkillRankItem[] = Array.from(skillCounts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 8)
    .map((x) => ({ name: x.label, count: x.count }));

  return {
    weeklyHours,
    punctualityRate,
    averageDailyHours,
    currentStreakDays: streak,
    loggedDaysCount,
    totalCreditedHours,
    topSkills,
    totalJournalEntries: params.journalEntries.length,
  };
}
