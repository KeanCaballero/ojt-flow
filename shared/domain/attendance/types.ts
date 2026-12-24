export const EVENT_TYPES = ['time_in', 'break_in', 'break_out', 'time_out'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const CAPTURE_METHODS = ['manual', 'qr_kiosk', 'qr_window', 'offline_manual'] as const;
export type CaptureMethod = (typeof CAPTURE_METHODS)[number];

export const BREAK_POLICIES = ['auto_deduct_fallback', 'explicit_only', 'fixed_always'] as const;
export type BreakPolicy = (typeof BREAK_POLICIES)[number];

export const ADJUSTMENT_TYPES = [
  'add_missing_event',
  'override_timestamp',
  'void_duplicate_event',
  'override_break_minutes',
] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

export const JOURNAL_VISIBILITIES = ['private', 'shareable'] as const;
export type JournalVisibility = (typeof JOURNAL_VISIBILITIES)[number];

export const ORG_ROLES = ['org_admin', 'supervisor', 'intern'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const VERIFICATION_BUCKETS = [
  'self_logged',
  'pre_org_self_logged',
  'approved',
  'pending_review',
  'flagged',
] as const;
export type VerificationBucket = (typeof VERIFICATION_BUCKETS)[number];

export const ANOMALY_FLAGS = [
  'sequence_conflict',
  'delayed_sync',
  'clock_skew',
  'duplicate_cooldown',
  'missing_prior_out',
  'excessive_duration',
] as const;
export type AnomalyFlag = (typeof ANOMALY_FLAGS)[number];

export const DAY_STATUSES = [
  'present',
  'late',
  'absent',
  'holiday',
  'rest_day',
  'incomplete',
  'needs_resolution',
] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];
