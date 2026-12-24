import type { Database } from '@/lib/database.types';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type PlacementRow = Database['public']['Tables']['ojt_placements']['Row'];
export type WorkScheduleRow = Database['public']['Tables']['work_schedules']['Row'];
export type HolidayRow = Database['public']['Tables']['holidays']['Row'];

export interface PlacementWithSchedule extends PlacementRow {
  activeSchedule: WorkScheduleRow | null;
}

export interface OnboardingPayload {
  profile: {
    fullName: string;
    timezone: string;
    schoolName?: string | null;
    courseProgram?: string | null;
    studentIdNumber?: string | null;
  };
  placement: {
    companyName: string;
    title: string;
    department?: string | null;
    companyAddress?: string | null;
    supervisorName?: string | null;
    supervisorEmail?: string | null;
    supervisorTitle?: string | null;
    requiredHours: number;
    startDate: string;
    expectedEndDate?: string | null;
    timezone: string;
  };
  schedule: {
    workDays: number[];
    scheduledStartTime: string;
    scheduledEndTime: string;
    isOvernight: boolean;
    breakPolicy: 'auto_deduct_fallback' | 'explicit_only' | 'fixed_always';
    defaultBreakMinutes: number;
    autoBreakThresholdMinutes: number;
    lateGraceMinutes: number;
    countOvertime: boolean;
    maxCreditableMinutesPerDay: number | null;
    roundingMinutes: number;
  };
}
