import { calculatePlannedDailyMinutes } from '../schedule/planned';
import {
  addDaysToDateString,
  getIsoWeekday,
  isWeekdayScheduled,
  resolveScheduleForDate,
} from './calculator';
import type { ForecastInput, ForecastResult } from './engine-types';

const MAX_FORECAST_CALENDAR_DAYS = 1460; // 4 years safety ceiling

export function forecastCompletion(input: ForecastInput): ForecastResult {
  const requiredMinutes = Math.max(0, Math.round(input.requiredHours * 60));
  const remainingMinutes = Math.max(0, requiredMinutes - Math.max(0, input.progressCreditedMinutes));

  const baseSchedule = resolveScheduleForDate(input.schedules, input.fromDate);
  const plannedDaily = baseSchedule
    ? calculatePlannedDailyMinutes({
        scheduledStartTime: baseSchedule.scheduledStartTime,
        scheduledEndTime: baseSchedule.scheduledEndTime,
        isOvernight: baseSchedule.isOvernight,
        breakPolicy: baseSchedule.breakPolicy,
        defaultBreakMinutes: baseSchedule.defaultBreakMinutes,
        autoBreakThresholdMinutes: baseSchedule.autoBreakThresholdMinutes,
      }).plannedNetMinutes
    : 480;

  let dailyPaceMinutes = plannedDaily;
  let paceSource: ForecastResult['paceSource'] = 'schedule';

  if (input.dailyMinutesOverride && input.dailyMinutesOverride > 0) {
    dailyPaceMinutes = Math.round(input.dailyMinutesOverride);
    paceSource = 'override';
  } else if (
    input.useActualAveragePace &&
    input.completedWorkdays &&
    input.completedWorkdays >= 3 &&
    input.progressCreditedMinutes > 0
  ) {
    dailyPaceMinutes = Math.max(
      1,
      Math.round(input.progressCreditedMinutes / input.completedWorkdays),
    );
    paceSource = 'actual_average';
  }

  if (remainingMinutes === 0) {
    return {
      status: 'completed',
      remainingMinutes: 0,
      dailyPaceMinutes,
      paceSource,
      estimatedWorkdaysRemaining: 0,
      estimatedCompletionDate: input.fromDate,
      skippedHolidaysCount: 0,
    };
  }

  if (dailyPaceMinutes <= 0 || !baseSchedule || baseSchedule.workDays.length === 0) {
    return {
      status: 'unschedulable',
      remainingMinutes,
      dailyPaceMinutes,
      paceSource,
      estimatedWorkdaysRemaining: 0,
      estimatedCompletionDate: null,
      skippedHolidaysCount: 0,
    };
  }

  const holidayDates = new Set(input.holidays.map((h) => h.holidayDate));
  const extraWorkDays = new Set(input.extraWorkDays ?? []);

  let left = remainingMinutes;
  let cursor = input.fromDate;
  let workdaysCount = 0;
  let skippedHolidaysCount = 0;
  let lastWorkDate: string | null = null;

  for (let i = 0; i < MAX_FORECAST_CALENDAR_DAYS && left > 0; i++) {
    const sched = resolveScheduleForDate(input.schedules, cursor) ?? baseSchedule;
    const weekday = getIsoWeekday(cursor);
    const isWorkDay =
      isWeekdayScheduled(sched.workDays, weekday) ||
      extraWorkDays.has(weekday) ||
      (weekday === 7 && extraWorkDays.has(0));

    if (isWorkDay) {
      if (holidayDates.has(cursor)) {
        skippedHolidaysCount += 1;
      } else {
        workdaysCount += 1;
        left -= dailyPaceMinutes;
        lastWorkDate = cursor;
      }
    }

    if (left > 0) {
      cursor = addDaysToDateString(cursor, 1);
    }
  }

  if (left > 0 || !lastWorkDate) {
    return {
      status: 'unschedulable',
      remainingMinutes,
      dailyPaceMinutes,
      paceSource,
      estimatedWorkdaysRemaining: workdaysCount,
      estimatedCompletionDate: null,
      skippedHolidaysCount,
    };
  }

  return {
    status: 'projected',
    remainingMinutes,
    dailyPaceMinutes,
    paceSource,
    estimatedWorkdaysRemaining: workdaysCount,
    estimatedCompletionDate: lastWorkDate,
    skippedHolidaysCount,
  };
}

export function simulateCompletion(
  baseInput: ForecastInput,
  overrides: { extraWorkDays?: number[]; dailyMinutesOverride?: number | null },
): ForecastResult {
  return forecastCompletion({
    ...baseInput,
    extraWorkDays: overrides.extraWorkDays ?? baseInput.extraWorkDays,
    dailyMinutesOverride: overrides.dailyMinutesOverride ?? baseInput.dailyMinutesOverride,
  });
}
