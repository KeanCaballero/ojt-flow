import type { BreakPolicy } from '../attendance/types';

export const PRESET_REQUIRED_HOURS = [200, 300, 400, 486, 500, 600, 720, 1000] as const;

export interface SchedulePreset {
  id: string;
  label: string;
  description: string;
  workDays: number[];
  scheduledStartTime: string;
  scheduledEndTime: string;
  isOvernight: boolean;
  breakPolicy: BreakPolicy;
  defaultBreakMinutes: number;
  autoBreakThresholdMinutes: number;
  maxCreditableMinutesPerDay: number | null;
}

export const SCHEDULE_PRESETS: readonly SchedulePreset[] = [
  {
    id: 'mon_fri_8_5',
    label: 'Mon–Fri 8–5',
    description: 'Standard 8h workday with 60m lunch',
    workDays: [1, 2, 3, 4, 5],
    scheduledStartTime: '08:00:00',
    scheduledEndTime: '17:00:00',
    isOvernight: false,
    breakPolicy: 'auto_deduct_fallback',
    defaultBreakMinutes: 60,
    autoBreakThresholdMinutes: 300,
    maxCreditableMinutesPerDay: 480,
  },
  {
    id: 'mon_sat_8_5',
    label: 'Mon–Sat 8–5',
    description: '6-day internship schedule with 60m lunch',
    workDays: [1, 2, 3, 4, 5, 6],
    scheduledStartTime: '08:00:00',
    scheduledEndTime: '17:00:00',
    isOvernight: false,
    breakPolicy: 'auto_deduct_fallback',
    defaultBreakMinutes: 60,
    autoBreakThresholdMinutes: 300,
    maxCreditableMinutesPerDay: 480,
  },
  {
    id: 'shift_12h_day',
    label: '12h Duty 7am–7pm',
    description: 'Extended clinical, hospitality, or site duty (60m break)',
    workDays: [1, 2, 3, 4, 5],
    scheduledStartTime: '07:00:00',
    scheduledEndTime: '19:00:00',
    isOvernight: false,
    breakPolicy: 'auto_deduct_fallback',
    defaultBreakMinutes: 60,
    autoBreakThresholdMinutes: 300,
    maxCreditableMinutesPerDay: 660,
  },
  {
    id: 'night_10_7',
    label: 'Night Shift 10pm–7am',
    description: 'Overnight hospital, hotel, or operations shift (+1d anchor)',
    workDays: [1, 2, 3, 4, 5],
    scheduledStartTime: '22:00:00',
    scheduledEndTime: '07:00:00',
    isOvernight: true,
    breakPolicy: 'auto_deduct_fallback',
    defaultBreakMinutes: 60,
    autoBreakThresholdMinutes: 300,
    maxCreditableMinutesPerDay: 480,
  },
] as const;

export interface PlannedDailyInput {
  scheduledStartTime: string;
  scheduledEndTime: string;
  isOvernight: boolean;
  breakPolicy: BreakPolicy;
  defaultBreakMinutes: number;
  autoBreakThresholdMinutes: number;
}

export interface PlannedDailyResult {
  plannedGrossMinutes: number;
  plannedNetMinutes: number;
  formatted: string;
}

function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.split(':');
  const hours = Number(parts[0] ?? 0);
  const minutes = Number(parts[1] ?? 0);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return 0;
  }
  return hours * 60 + minutes;
}

export function formatMinutesShort(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatTime12h(timeStr: string): string {
  const parts = timeStr.split(':');
  const h24 = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function calculatePlannedDailyMinutes(input: PlannedDailyInput): PlannedDailyResult {
  const start = parseTimeToMinutes(input.scheduledStartTime);
  let end = parseTimeToMinutes(input.scheduledEndTime);
  if (input.isOvernight || end <= start) {
    end += 1440;
  }
  const plannedGrossMinutes = Math.max(0, end - start);
  const shouldDeductBreak =
    input.breakPolicy !== 'explicit_only' &&
    plannedGrossMinutes > input.autoBreakThresholdMinutes;
  const plannedNetMinutes = shouldDeductBreak
    ? Math.max(0, plannedGrossMinutes - input.defaultBreakMinutes)
    : plannedGrossMinutes;

  return {
    plannedGrossMinutes,
    plannedNetMinutes,
    formatted: formatMinutesShort(plannedNetMinutes),
  };
}
