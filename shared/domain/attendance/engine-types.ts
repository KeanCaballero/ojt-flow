import type {
  AdjustmentType,
  AnomalyFlag,
  BreakPolicy,
  CaptureMethod,
  DayStatus,
  EventType,
  VerificationBucket,
} from './types';

export interface PlacementPolicyInput {
  id: string;
  organizationId: string | null;
  requiredHours: number;
  startDate: string;
  expectedEndDate: string | null;
  timezone: string;
  linkedToOrgAt: string | null;
  includePreOrgInApproved: boolean;
}

export interface AttendanceScheduleInput {
  effectiveFrom: string;
  effectiveTo: string | null;
  workDays: number[]; // 1=Mon .. 7=Sun
  scheduledStartTime: string; // HH:MM or HH:MM:SS
  scheduledEndTime: string;
  isOvernight: boolean;
  breakPolicy: BreakPolicy;
  defaultBreakMinutes: number;
  autoBreakThresholdMinutes: number;
  lateGraceMinutes: number;
  roundingMinutes: number;
  countOvertime: boolean;
  maxCreditableMinutesPerDay: number | null;
}

export interface RawAttendanceEvent {
  id: string;
  clientEventId: string;
  eventType: EventType;
  captureMethod: CaptureMethod;
  clientRecordedAt: string;
  serverReceivedAt: string;
  capturedLocalDate: string;
  isOfflineCaptured: boolean;
  syncDriftSeconds: number;
  anomalyFlags: string[];
  notes: string | null;
}

export interface AttendanceAdjustmentInput {
  id: string;
  businessDate: string;
  targetEventId: string | null;
  adjustmentType: AdjustmentType;
  effectiveEventType: EventType | null;
  adjustedTimestamp: string | null;
  minutesDelta: number | null;
  reason: string;
  actorRole: 'intern_self' | 'supervisor' | 'org_admin';
  createdAt: string;
}

export interface SupervisorApprovalInput {
  id: string;
  scopeType: 'day' | 'week';
  periodStart: string;
  periodEnd: string;
  decision: 'approved' | 'flagged';
  comment: string | null;
  snapshotMinutes: number;
  createdAt: string;
}

export interface HolidayInput {
  holidayDate: string;
  name: string;
  holidayType: 'regular' | 'special_non_working' | 'company_holiday';
}

export interface EffectiveEvent {
  id: string;
  rawEventId: string | null;
  adjustmentId: string | null;
  eventType: EventType;
  captureMethod: CaptureMethod | 'adjustment';
  effectiveTimestamp: string;
  effectiveLocalDate: string;
  originalTimestamp: string | null;
  clientRecordedAt: string | null;
  serverReceivedAt: string | null;
  isOfflineCaptured: boolean;
  syncDriftSeconds: number;
  anomalyFlags: string[];
  isVoided: boolean;
  isOverridden: boolean;
  isSynthetic: boolean;
  notes: string | null;
}

export interface BreakInterval {
  breakIn: EffectiveEvent;
  breakOut: EffectiveEvent | null;
  durationSeconds: number;
  isImplicitClose: boolean;
}

export interface WorkSession {
  businessDate: string;
  timeIn: EffectiveEvent;
  timeOut: EffectiveEvent | null;
  timeOutNextDay: boolean;
  breaks: BreakInterval[];
  grossSeconds: number;
  explicitBreakSeconds: number;
  isOpen: boolean;
  isExcessiveDuration: boolean;
  isMissingPriorOut: boolean;
}

export type BreakSource =
  | 'explicit'
  | 'auto_deducted'
  | 'inter_session_gap'
  | 'fixed_always'
  | 'adjusted'
  | 'none';

export interface DaySummary {
  businessDate: string;
  dayStatus: DayStatus;
  verificationBucket: VerificationBucket;
  approvalInvalidated: boolean;
  latestApprovalComment: string | null;
  sessions: WorkSession[];
  effectiveEvents: EffectiveEvent[];
  rawEvents: RawAttendanceEvent[];
  adjustments: AttendanceAdjustmentInput[];
  grossMinutes: number;
  explicitBreakMinutes: number;
  interSessionGapMinutes: number;
  deductedBreakMinutes: number;
  breakSource: BreakSource;
  netWorkedMinutes: number;
  roundedNetMinutes: number;
  scheduledDurationMinutes: number;
  lateMinutes: number;
  undertimeMinutes: number;
  overtimeMinutes: number;
  uncountedOvertimeMinutes: number;
  cappedExcessMinutes: number;
  creditableMinutes: number;
  anomalyFlags: AnomalyFlag[];
  hasUnresolvedConflict: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  isScheduledWorkday: boolean;
}

export interface ShiftState {
  status: 'idle' | 'working' | 'on_break';
  activeSession: WorkSession | null;
  activeTimeInIso: string | null;
  activeBreakInIso: string | null;
  lastEventIso: string | null;
  lastEventType: EventType | null;
  openSessionIsStale: boolean;
}

export interface PlacementHoursSummary {
  daysByDate: Record<string, DaySummary>;
  days: DaySummary[];
  totalRenderedMinutes: number;
  progressCreditedMinutes: number;
  selfLoggedMinutes: number;
  preOrgSelfLoggedMinutes: number;
  approvedMinutes: number;
  pendingReviewMinutes: number;
  flaggedMinutes: number;
  completedWorkdays: number;
  remainingMinutes: number;
  completionPercent: number;
  currentShiftState: ShiftState;
}

export interface CalculatePlacementInput {
  placement: PlacementPolicyInput;
  schedules: AttendanceScheduleInput[];
  rawEvents: RawAttendanceEvent[];
  adjustments: AttendanceAdjustmentInput[];
  approvals: SupervisorApprovalInput[];
  holidays: HolidayInput[];
  rangeStart?: string;
  rangeEnd?: string;
  nowIso?: string;
}

export interface ForecastInput {
  requiredHours: number;
  progressCreditedMinutes: number;
  schedules: AttendanceScheduleInput[];
  holidays: HolidayInput[];
  fromDate: string;
  completedWorkdays?: number;
  useActualAveragePace?: boolean;
  dailyMinutesOverride?: number | null;
  extraWorkDays?: number[];
}

export interface ForecastResult {
  status: 'completed' | 'projected' | 'unschedulable';
  remainingMinutes: number;
  dailyPaceMinutes: number;
  paceSource: 'schedule' | 'actual_average' | 'override';
  estimatedWorkdaysRemaining: number;
  estimatedCompletionDate: string | null;
  skippedHolidaysCount: number;
}
