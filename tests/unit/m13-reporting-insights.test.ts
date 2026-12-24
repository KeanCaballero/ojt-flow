import { computeInternshipAnalytics, type DaySummary } from '@shared/domain';
import { describe, expect, it } from 'vitest';

function makeDay(overrides: Partial<DaySummary> & { businessDate: string }): DaySummary {
  return {
    dayStatus: 'present',
    verificationBucket: 'self_logged',
    approvalInvalidated: false,
    latestApprovalComment: null,
    sessions: [],
    effectiveEvents: [],
    rawEvents: [],
    adjustments: [],
    grossMinutes: 540,
    explicitBreakMinutes: 0,
    interSessionGapMinutes: 0,
    deductedBreakMinutes: 60,
    breakSource: 'none',
    netWorkedMinutes: 480,
    roundedNetMinutes: 480,
    scheduledDurationMinutes: 480,
    lateMinutes: 0,
    undertimeMinutes: 0,
    overtimeMinutes: 0,
    uncountedOvertimeMinutes: 0,
    cappedExcessMinutes: 0,
    creditableMinutes: 480,
    anomalyFlags: [],
    hasUnresolvedConflict: false,
    isHoliday: false,
    holidayName: null,
    isScheduledWorkday: true,
    ...overrides,
  };
}

describe('M13 Internship Analytics Engine', () => {
  it('computes weekly credited hours, punctuality %, avg daily hours, streak, and top skills', () => {
    const days: DaySummary[] = [
      makeDay({ businessDate: '2026-12-14', creditableMinutes: 480, lateMinutes: 0 }),
      makeDay({ businessDate: '2026-12-15', creditableMinutes: 480, lateMinutes: 12 }),
      makeDay({ businessDate: '2026-12-16', creditableMinutes: 480, lateMinutes: 0 }),
      makeDay({ businessDate: '2026-12-21', creditableMinutes: 480, lateMinutes: 0 }),
      makeDay({
        businessDate: '2026-12-22',
        dayStatus: 'holiday',
        isHoliday: true,
        creditableMinutes: 0,
      }),
      makeDay({ businessDate: '2026-12-23', creditableMinutes: 420, lateMinutes: 0 }),
    ];

    const result = computeInternshipAnalytics({
      days,
      journalEntries: [
        {
          entryDate: '2026-12-14',
          skillsLearned: ['TypeScript', 'SQL'],
          technologiesUsed: ['React', 'typescript'],
        },
        {
          entryDate: '2026-12-15',
          skillsLearned: ['Testing'],
          technologiesUsed: ['TypeScript', 'PostgreSQL'],
        },
      ],
    });

    expect(result.loggedDaysCount).toBe(5);
    expect(result.totalCreditedHours).toBe(39);
    expect(result.averageDailyHours).toBe(7.8);
    expect(result.punctualityRate).toBe(80); // 4 of 5 on time
    expect(result.currentStreakDays).toBe(5); // Holiday skipped without breaking streak
    expect(result.weeklyHours).toHaveLength(2);
    expect(result.weeklyHours[0]?.hours).toBe(24);
    expect(result.weeklyHours[1]?.hours).toBe(15);
    expect(result.topSkills[0]).toEqual({ name: 'TypeScript', count: 2 });
    expect(result.totalJournalEntries).toBe(2);
  });
});
