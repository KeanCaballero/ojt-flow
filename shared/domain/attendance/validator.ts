import { z } from 'zod';
import {
  ADJUSTMENT_TYPES,
  CAPTURE_METHODS,
  EVENT_TYPES,
  type AnomalyFlag,
  type EventType,
} from './types';
import type { ShiftState } from './engine-types';

export const DUPLICATE_COOLDOWN_SECONDS = 120;
export const SHORT_SHIFT_CONFIRM_SECONDS = 300; // 5 minutes (Q2)
export const MAX_SESSION_HOURS = 18;
export const MAX_SESSION_SECONDS = MAX_SESSION_HOURS * 3600;
export const DELAYED_SYNC_THRESHOLD_SECONDS = 900; // 15 minutes
export const CLOCK_SKEW_THRESHOLD_SECONDS = -120; // 2 minutes in future

export interface PunchTransitionOptions {
  isOfflineCaptured?: boolean;
  clientRecordedAt?: string;
}

export interface PunchTransitionResult {
  allowed: boolean;
  blockedReason:
    | 'duplicate_cooldown'
    | 'already_clocked_in'
    | 'not_clocked_in'
    | 'already_on_break'
    | 'not_on_break'
    | null;
  anomalyFlags: AnomalyFlag[];
  syncDriftSeconds: number;
  implicitBreakClose: boolean;
  flaggedPriorMissingOut: boolean;
}

export function evaluatePunchTransition(
  state: ShiftState,
  nextEventType: EventType,
  serverNowIso: string,
  options: PunchTransitionOptions = {},
): PunchTransitionResult {
  const isOffline = Boolean(options.isOfflineCaptured);
  const serverMs = Date.parse(serverNowIso);
  const clientMs = options.clientRecordedAt ? Date.parse(options.clientRecordedAt) : serverMs;
  const syncDriftSeconds = Number.isFinite(serverMs) && Number.isFinite(clientMs)
    ? Math.round((serverMs - clientMs) / 1000)
    : 0;

  const anomalyFlags: AnomalyFlag[] = [];
  if (isOffline) {
    if (syncDriftSeconds > DELAYED_SYNC_THRESHOLD_SECONDS) {
      anomalyFlags.push('delayed_sync');
    }
    if (syncDriftSeconds < CLOCK_SKEW_THRESHOLD_SECONDS) {
      anomalyFlags.push('clock_skew');
    }
  }

  // 120-second duplicate cooldown for same event_type
  if (state.lastEventType === nextEventType && state.lastEventIso) {
    const lastMs = Date.parse(state.lastEventIso);
    const effectiveMs = isOffline ? clientMs : serverMs;
    if (Number.isFinite(lastMs) && Math.abs(effectiveMs - lastMs) < DUPLICATE_COOLDOWN_SECONDS * 1000) {
      if (isOffline) {
        anomalyFlags.push('duplicate_cooldown');
        return {
          allowed: true,
          blockedReason: null,
          anomalyFlags,
          syncDriftSeconds,
          implicitBreakClose: false,
          flaggedPriorMissingOut: false,
        };
      }
      return {
        allowed: false,
        blockedReason: 'duplicate_cooldown',
        anomalyFlags: ['duplicate_cooldown'],
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: false,
      };
    }
  }

  if (nextEventType === 'time_in') {
    if (state.status === 'idle') {
      return {
        allowed: true,
        blockedReason: null,
        anomalyFlags,
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: false,
      };
    }
    // Prior session > 18h old? Allow new shift & flag prior missing out
    if (state.openSessionIsStale) {
      return {
        allowed: true,
        blockedReason: null,
        anomalyFlags,
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: true,
      };
    }
    if (isOffline) {
      anomalyFlags.push('sequence_conflict');
      return {
        allowed: true,
        blockedReason: null,
        anomalyFlags,
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: false,
      };
    }
    return {
      allowed: false,
      blockedReason: 'already_clocked_in',
      anomalyFlags: ['sequence_conflict'],
      syncDriftSeconds,
      implicitBreakClose: false,
      flaggedPriorMissingOut: false,
    };
  }

  if (nextEventType === 'break_in') {
    if (state.status === 'working') {
      return {
        allowed: true,
        blockedReason: null,
        anomalyFlags,
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: false,
      };
    }
    if (isOffline) {
      anomalyFlags.push('sequence_conflict');
      return {
        allowed: true,
        blockedReason: null,
        anomalyFlags,
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: false,
      };
    }
    return {
      allowed: false,
      blockedReason: state.status === 'on_break' ? 'already_on_break' : 'not_clocked_in',
      anomalyFlags: ['sequence_conflict'],
      syncDriftSeconds,
      implicitBreakClose: false,
      flaggedPriorMissingOut: false,
    };
  }

  if (nextEventType === 'break_out') {
    if (state.status === 'on_break') {
      return {
        allowed: true,
        blockedReason: null,
        anomalyFlags,
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: false,
      };
    }
    if (isOffline) {
      anomalyFlags.push('sequence_conflict');
      return {
        allowed: true,
        blockedReason: null,
        anomalyFlags,
        syncDriftSeconds,
        implicitBreakClose: false,
        flaggedPriorMissingOut: false,
      };
    }
    return {
      allowed: false,
      blockedReason: 'not_on_break',
      anomalyFlags: ['sequence_conflict'],
      syncDriftSeconds,
      implicitBreakClose: false,
      flaggedPriorMissingOut: false,
    };
  }

  // time_out
  if (state.status === 'working') {
    return {
      allowed: true,
      blockedReason: null,
      anomalyFlags,
      syncDriftSeconds,
      implicitBreakClose: false,
      flaggedPriorMissingOut: false,
    };
  }
  if (state.status === 'on_break') {
    return {
      allowed: true,
      blockedReason: null,
      anomalyFlags,
      syncDriftSeconds,
      implicitBreakClose: true,
      flaggedPriorMissingOut: false,
    };
  }
  if (isOffline) {
    anomalyFlags.push('sequence_conflict');
    return {
      allowed: true,
      blockedReason: null,
      anomalyFlags,
      syncDriftSeconds,
      implicitBreakClose: false,
      flaggedPriorMissingOut: false,
    };
  }
  return {
    allowed: false,
    blockedReason: 'not_clocked_in',
    anomalyFlags: ['sequence_conflict'],
    syncDriftSeconds,
    implicitBreakClose: false,
    flaggedPriorMissingOut: false,
  };
}

export interface ClockOutConfirmDecision {
  needsConfirmation: boolean;
  reason: 'on_break' | 'short_shift' | null;
  elapsedSeconds: number;
}

/**
 * Q2 confirmation rule:
 * Time In & Break stay instant 1-tap.
 * Show quick confirmation ONLY when:
 *   (a) clocking out while currently On Break, or
 *   (b) clocking out < 5 minutes after Time In.
 */
export function shouldConfirmClockOut(state: ShiftState, nowIso: string): ClockOutConfirmDecision {
  const nowMs = Date.parse(nowIso);
  const inMs = state.activeTimeInIso ? Date.parse(state.activeTimeInIso) : Number.NaN;
  const elapsedSeconds =
    Number.isFinite(nowMs) && Number.isFinite(inMs) ? Math.max(0, Math.floor((nowMs - inMs) / 1000)) : 0;

  if (state.status === 'on_break') {
    return {
      needsConfirmation: true,
      reason: 'on_break',
      elapsedSeconds,
    };
  }

  if (state.status === 'working' && elapsedSeconds < SHORT_SHIFT_CONFIRM_SECONDS) {
    return {
      needsConfirmation: true,
      reason: 'short_shift',
      elapsedSeconds,
    };
  }

  return {
    needsConfirmation: false,
    reason: null,
    elapsedSeconds,
  };
}

export const syncEventItemSchema = z.object({
  client_event_id: z.string().uuid(),
  placement_id: z.string().uuid(),
  event_type: z.enum(EVENT_TYPES),
  capture_method: z.enum(CAPTURE_METHODS).default('manual'),
  client_recorded_at: z.string().datetime({ offset: true }),
  is_offline_captured: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const syncOfflineEventsBatchSchema = z.object({
  events: z.array(syncEventItemSchema).min(1).max(50),
});

export type SyncEventItemInput = z.infer<typeof syncEventItemSchema>;
export type SyncOfflineEventsBatchInput = z.infer<typeof syncOfflineEventsBatchSchema>;

export const personalSelfAdjustmentSchema = z
  .object({
    placement_id: z.string().uuid(),
    business_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
    adjustment_type: z.enum(ADJUSTMENT_TYPES),
    target_event_id: z.string().uuid().nullable().optional(),
    effective_event_type: z.enum(EVENT_TYPES).nullable().optional(),
    adjusted_timestamp: z.string().datetime({ offset: true }).nullable().optional(),
    minutes_delta: z.number().int().min(0).max(480).nullable().optional(),
    reason: z.string().trim().min(10, 'Please provide at least 10 characters explaining this adjustment').max(500),
  })
  .superRefine((val, ctx) => {
    if (val.adjustment_type === 'add_missing_event') {
      if (!val.effective_event_type) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['effective_event_type'],
          message: 'Select the missing punch type',
        });
      }
      if (!val.adjusted_timestamp) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adjusted_timestamp'],
          message: 'Provide the missing punch timestamp',
        });
      }
    }
    if (val.adjustment_type === 'override_timestamp') {
      if (!val.target_event_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target_event_id'],
          message: 'Select the punch to adjust',
        });
      }
      if (!val.adjusted_timestamp) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['adjusted_timestamp'],
          message: 'Provide the corrected timestamp',
        });
      }
    }
    if (val.adjustment_type === 'void_duplicate_event' && !val.target_event_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['target_event_id'],
        message: 'Select the duplicate punch to void',
      });
    }
    if (val.adjustment_type === 'override_break_minutes' && (val.minutes_delta === null || val.minutes_delta === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minutes_delta'],
        message: 'Enter the total break minutes for this day',
      });
    }
  });

export type PersonalSelfAdjustmentInput = z.infer<typeof personalSelfAdjustmentSchema>;
