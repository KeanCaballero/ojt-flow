import { describe, expect, it } from 'vitest';
import {
  forecastCompletion,
  simulateCompletion,
  type AttendanceScheduleInput,
  type HolidayInput,
} from '../../shared/domain/attendance';

const baseSchedule: AttendanceScheduleInput = {
  effectiveFrom: '2026-01-01',
  effectiveTo: null,
  workDays: [1, 2, 3, 4, 5],
  scheduledStartTime: '08:00:00',
  scheduledEndTime: '17:00:00',
  isOvernight: false,
  breakPolicy: 'auto_deduct_fallback',
  defaultBreakMinutes: 60,
  autoBreakThresholdMinutes: 300,
  lateGraceMinutes: 5,
  roundingMinutes: 1,
  countOvertime: false,
  maxCreditableMinutesPerDay: 480,
};

const holidays: HolidayInput[] = [
  { holidayDate: '2026-04-02', name: 'Maundy Thursday', holidayType: 'regular' },
  { holidayDate: '2026-04-03', name: 'Good Friday', holidayType: 'regular' },
];

describe('M9 What-If Completion Simulator', () => {
  it('projects earlier completion date when adding Saturdays or increasing daily hours while still skipping PH holidays', () => {
    const baseInput = {
      requiredHours: 80, // 10 days @ 8h
      progressCreditedMinutes: 0,
      schedules: [baseSchedule],
      holidays,
      fromDate: '2026-04-01',
    };

    const baseline = forecastCompletion(baseInput);
    const withSaturday = simulateCompletion(baseInput, { extraWorkDays: [6] });
    const withTenHours = simulateCompletion(baseInput, { dailyMinutesOverride: 600 });

    expect(baseline.status).toBe('projected');
    expect(baseline.skippedHolidaysCount).toBe(2);
    expect(withSaturday.estimatedCompletionDate).toBeDefined();
    expect(withSaturday.estimatedCompletionDate! < baseline.estimatedCompletionDate!).toBe(true);
    expect(withTenHours.estimatedWorkdaysRemaining).toBe(8);
    expect(withTenHours.estimatedCompletionDate! < baseline.estimatedCompletionDate!).toBe(true);
  });
});
