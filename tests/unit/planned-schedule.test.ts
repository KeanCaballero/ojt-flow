import { describe, expect, it } from 'vitest';
import {
  ALL_PROGRAM_OPTIONS,
  calculatePlannedDailyMinutes,
  findProgramOption,
  formatMinutesShort,
  PRESET_REQUIRED_HOURS,
  PROGRAM_CATEGORIES,
  SCHEDULE_PRESETS,
} from '@shared/domain';

describe('shared/domain planned daily hours calculator (M2)', () => {
  it('computes 8h 00m net for standard 08:00-17:00 with auto_deduct_fallback 60m break', () => {
    const res = calculatePlannedDailyMinutes({
      scheduledStartTime: '08:00:00',
      scheduledEndTime: '17:00:00',
      isOvernight: false,
      breakPolicy: 'auto_deduct_fallback',
      defaultBreakMinutes: 60,
      autoBreakThresholdMinutes: 300,
    });
    expect(res.plannedGrossMinutes).toBe(540);
    expect(res.plannedNetMinutes).toBe(480);
    expect(res.formatted).toBe('8h 00m');
  });

  it('does not auto-deduct break on half-day shifts at or below threshold', () => {
    const res = calculatePlannedDailyMinutes({
      scheduledStartTime: '08:00:00',
      scheduledEndTime: '12:00:00',
      isOvernight: false,
      breakPolicy: 'auto_deduct_fallback',
      defaultBreakMinutes: 60,
      autoBreakThresholdMinutes: 300,
    });
    expect(res.plannedGrossMinutes).toBe(240);
    expect(res.plannedNetMinutes).toBe(240);
    expect(res.formatted).toBe('4h 00m');
  });

  it('keeps gross duration when breakPolicy is explicit_only', () => {
    const res = calculatePlannedDailyMinutes({
      scheduledStartTime: '08:00:00',
      scheduledEndTime: '17:00:00',
      isOvernight: false,
      breakPolicy: 'explicit_only',
      defaultBreakMinutes: 60,
      autoBreakThresholdMinutes: 300,
    });
    expect(res.plannedNetMinutes).toBe(540);
    expect(res.formatted).toBe('9h 00m');
  });

  it('computes overnight shift crossing midnight accurately (22:00 -> 07:00)', () => {
    const res = calculatePlannedDailyMinutes({
      scheduledStartTime: '22:00:00',
      scheduledEndTime: '07:00:00',
      isOvernight: true,
      breakPolicy: 'auto_deduct_fallback',
      defaultBreakMinutes: 60,
      autoBreakThresholdMinutes: 300,
    });
    expect(res.plannedGrossMinutes).toBe(540);
    expect(res.plannedNetMinutes).toBe(480);
    expect(res.formatted).toBe('8h 00m');
  });

  it('exposes universal required hours presets, schedule presets, and course catalog cleanly', () => {
    expect(PRESET_REQUIRED_HOURS).toEqual([200, 300, 400, 486, 500, 600, 720, 1000]);
    expect(SCHEDULE_PRESETS.length).toBeGreaterThanOrEqual(4);
    expect(formatMinutesShort(495)).toBe('8h 15m');
    expect(PROGRAM_CATEGORIES.length).toBeGreaterThanOrEqual(8);
    expect(ALL_PROGRAM_OPTIONS.length).toBeGreaterThanOrEqual(30);
    expect(findProgramOption('BS Nursing (BSN)')?.suggestedHours).toBe(1000);
    expect(findProgramOption('BS Accountancy (BSA)')?.suggestedHours).toBe(400);
  });
});
