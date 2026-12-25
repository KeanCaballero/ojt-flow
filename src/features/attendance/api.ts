import {
  addDaysToDateString,
  calculatePlacementAttendance,
  DEFAULT_TIMEZONE,
  forecastCompletion,
  isPlacementInOrgMode,
  personalSelfAdjustmentSchema,
  toLocalDateString,
  type AttendanceAdjustmentInput,
  type CaptureMethod,
  type EventType,
  type ForecastResult,
  type HolidayInput,
  type PersonalSelfAdjustmentInput,
  type PlacementHoursSummary,
  type PlacementPolicyInput,
  type RawAttendanceEvent,
  type SupervisorApprovalInput,
  type AttendanceScheduleInput,
} from '@shared/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/app/auth-context';
import {
  enqueuePendingPunch,
  isLikelyNetworkError,
  listPendingPunches,
  OUTBOX_CHANGED_EVENT,
  type PendingPunchItem,
} from '@/features/offline/outbox';
import type { PlacementWithSchedule } from '@/features/placements/types';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

export type AttendanceEventRow = Database['public']['Tables']['attendance_events']['Row'];
export type AttendanceAdjustmentRow = Database['public']['Tables']['attendance_adjustments']['Row'];
export type SupervisorApprovalRow = Database['public']['Tables']['supervisor_approvals']['Row'];
export type AuditLogRow = Database['public']['Tables']['audit_logs']['Row'];
export type WorkScheduleRow = Database['public']['Tables']['work_schedules']['Row'];
export type HolidayRow = Database['public']['Tables']['holidays']['Row'];

export function mapPlacementToPolicy(placement: PlacementWithSchedule): PlacementPolicyInput {
  return {
    id: placement.id,
    organizationId: isPlacementInOrgMode(placement) ? placement.organization_id : null,
    requiredHours: Number(placement.required_hours),
    startDate: placement.start_date,
    expectedEndDate: placement.expected_end_date,
    timezone: placement.timezone || DEFAULT_TIMEZONE,
    linkedToOrgAt: placement.linked_to_org_at,
    includePreOrgInApproved: placement.include_pre_org_in_approved,
  };
}

export function mapScheduleRowToInput(row: WorkScheduleRow): AttendanceScheduleInput {
  return {
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    workDays: row.work_days,
    scheduledStartTime: row.scheduled_start_time,
    scheduledEndTime: row.scheduled_end_time,
    isOvernight: row.is_overnight,
    breakPolicy: row.break_policy as AttendanceScheduleInput['breakPolicy'],
    defaultBreakMinutes: row.default_break_minutes,
    autoBreakThresholdMinutes: row.auto_break_threshold_minutes,
    lateGraceMinutes: row.late_grace_minutes,
    roundingMinutes: row.rounding_minutes,
    countOvertime: row.count_overtime,
    maxCreditableMinutesPerDay: row.max_creditable_minutes_per_day,
  };
}

export function mapRawEventRow(row: AttendanceEventRow): RawAttendanceEvent {
  return {
    id: row.id,
    clientEventId: row.client_event_id,
    eventType: row.event_type as EventType,
    captureMethod: row.capture_method as CaptureMethod,
    clientRecordedAt: row.client_recorded_at,
    serverReceivedAt: row.server_received_at,
    capturedLocalDate: row.captured_local_date,
    isOfflineCaptured: row.is_offline_captured,
    syncDriftSeconds: row.sync_drift_seconds,
    anomalyFlags: row.anomaly_flags ?? [],
    notes: row.notes,
  };
}

export function mapAdjustmentRow(row: AttendanceAdjustmentRow): AttendanceAdjustmentInput {
  return {
    id: row.id,
    businessDate: row.business_date,
    targetEventId: row.target_event_id,
    adjustmentType: row.adjustment_type as AttendanceAdjustmentInput['adjustmentType'],
    effectiveEventType: row.effective_event_type as EventType | null,
    adjustedTimestamp: row.adjusted_timestamp,
    minutesDelta: row.minutes_delta,
    reason: row.reason,
    actorRole: row.actor_role as AttendanceAdjustmentInput['actorRole'],
    createdAt: row.created_at,
  };
}

export function mapApprovalRow(row: SupervisorApprovalRow): SupervisorApprovalInput {
  return {
    id: row.id,
    scopeType: row.scope_type as 'day' | 'week',
    periodStart: row.period_start,
    periodEnd: row.period_end,
    decision: row.decision as 'approved' | 'flagged',
    comment: row.comment,
    snapshotMinutes: row.snapshot_minutes,
    createdAt: row.created_at,
  };
}

export function mapHolidayRow(row: HolidayRow): HolidayInput {
  return {
    holidayDate: row.holiday_date,
    name: row.name,
    holidayType: row.holiday_type as HolidayInput['holidayType'],
  };
}

export interface PlacementAttendanceBundle {
  schedules: AttendanceScheduleInput[];
  rawEvents: RawAttendanceEvent[];
  adjustments: AttendanceAdjustmentInput[];
  approvals: SupervisorApprovalInput[];
  holidays: HolidayInput[];
  summary: PlacementHoursSummary;
  forecast: ForecastResult;
  todayLocalDate: string;
}

export function usePlacementAttendance(
  placement: PlacementWithSchedule | null,
  options?: { rangeStart?: string; rangeEnd?: string },
) {
  const { user } = useAuth();
  const placementId = placement?.id ?? null;
  const [pendingPunches, setPendingPunches] = useState<PendingPunchItem[]>([]);

  useEffect(() => {
    if (!user || !placementId) {
      setPendingPunches([]);
      return;
    }
    let active = true;
    const load = () => {
      void listPendingPunches(user.id, placementId).then((rows) => {
        if (active) setPendingPunches(rows);
      });
    };
    load();
    window.addEventListener(OUTBOX_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(OUTBOX_CHANGED_EVENT, load);
    };
  }, [user, placementId]);

  const query = useQuery({
    queryKey: ['attendance', placementId],
    enabled: Boolean(user && placementId),
    staleTime: 15_000,
    queryFn: async () => {
      if (!placement) {
        return null;
      }
      const supabase = getSupabaseClient();
      const queryStart = addDaysToDateString(placement.start_date, -2);

      const [eventsRes, adjRes, apprRes, schedRes, holRes] = await Promise.all([
        supabase
          .from('attendance_events')
          .select('*')
          .eq('placement_id', placement.id)
          .gte('captured_local_date', queryStart)
          .order('server_received_at', { ascending: true }),
        supabase
          .from('attendance_adjustments')
          .select('*')
          .eq('placement_id', placement.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('supervisor_approvals')
          .select('*')
          .eq('placement_id', placement.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('work_schedules')
          .select('*')
          .eq('placement_id', placement.id)
          .order('effective_from', { ascending: true }),
        supabase
          .from('holidays')
          .select('*')
          .order('holiday_date', { ascending: true }),
      ]);

      if (eventsRes.error) throw eventsRes.error;
      if (adjRes.error) throw adjRes.error;
      if (apprRes.error) throw apprRes.error;
      if (schedRes.error) throw schedRes.error;
      if (holRes.error) throw holRes.error;

      return {
        rawEvents: (eventsRes.data ?? []).map(mapRawEventRow),
        adjustments: (adjRes.data ?? []).map(mapAdjustmentRow),
        approvals: (apprRes.data ?? []).map(mapApprovalRow),
        schedules: (schedRes.data ?? []).map(mapScheduleRowToInput),
        holidays: (holRes.data ?? []).map(mapHolidayRow),
      };
    },
  });

  const computed = useMemo<PlacementAttendanceBundle | null>(() => {
    if (!placement || !query.data) {
      return null;
    }
    const nowIso = new Date().toISOString();
    const tz = placement.timezone || DEFAULT_TIMEZONE;
    const todayLocalDate = toLocalDateString(nowIso, tz);

    const schedules =
      query.data.schedules.length > 0
        ? query.data.schedules
        : placement.activeSchedule
          ? [mapScheduleRowToInput(placement.activeSchedule)]
          : [];

    const policy = mapPlacementToPolicy(placement);
    const rangeStart = options?.rangeStart ?? placement.start_date;
    const rangeEnd = options?.rangeEnd ?? todayLocalDate;
    const effectiveEnd = rangeEnd >= rangeStart ? rangeEnd : rangeStart;

    const existingClientIds = new Set(query.data.rawEvents.map((e) => e.clientEventId));
    const optimisticOfflineEvents: RawAttendanceEvent[] = pendingPunches
      .filter((p) => !existingClientIds.has(p.clientEventId))
      .map((p) => ({
        id: `offline-${p.clientEventId}`,
        clientEventId: p.clientEventId,
        eventType: p.eventType,
        captureMethod: 'offline_manual',
        clientRecordedAt: p.clientRecordedAt,
        serverReceivedAt: p.clientRecordedAt,
        capturedLocalDate: p.capturedLocalDate,
        isOfflineCaptured: true,
        syncDriftSeconds: 0,
        anomalyFlags: [],
        notes: p.notes,
      }));
    const mergedRawEvents = [...query.data.rawEvents, ...optimisticOfflineEvents];

    const summary = calculatePlacementAttendance({
      placement: policy,
      schedules,
      rawEvents: mergedRawEvents,
      adjustments: query.data.adjustments,
      approvals: query.data.approvals,
      holidays: query.data.holidays,
      rangeStart,
      rangeEnd: effectiveEnd,
      nowIso,
    });

    const todaySummary = summary.daysByDate[todayLocalDate];
    const hasCompletedToday = Boolean(todaySummary && todaySummary.creditableMinutes > 0);
    const forecastStart = hasCompletedToday
      ? addDaysToDateString(todayLocalDate, 1)
      : todayLocalDate;

    const forecast = forecastCompletion({
      requiredHours: policy.requiredHours,
      progressCreditedMinutes: summary.progressCreditedMinutes,
      schedules,
      holidays: query.data.holidays,
      fromDate: forecastStart,
      completedWorkdays: summary.completedWorkdays,
    });

    return {
      ...query.data,
      rawEvents: mergedRawEvents,
      schedules,
      summary,
      forecast,
      todayLocalDate,
    };
  }, [placement, query.data, pendingPunches, options?.rangeStart, options?.rangeEnd]);

  return {
    ...query,
    data: computed,
  };
}

export function usePlacementAuditLogs(placementId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['audit-logs', placementId],
    enabled: Boolean(placementId && enabled),
    staleTime: 15_000,
    queryFn: async () => {
      if (!placementId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('placement_id', placementId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      return data ?? [];
    },
  });
}

interface SyncResponseItem {
  client_event_id: string;
  status: 'inserted' | 'duplicate_idempotent' | 'rejected' | 'queued_offline';
  reason?: string;
  anomaly_flags?: string[];
  flagged_prior_missing_out?: boolean;
  event?: AttendanceEventRow;
}

interface SyncResponsePayload {
  server_time: string;
  results: SyncResponseItem[];
}

const REJECTION_MESSAGES: Record<string, string> = {
  duplicate_cooldown: 'Duplicate punch ignored — please wait 2 minutes before repeating the same action.',
  already_clocked_in: 'You already have an active shift. Please Time Out first.',
  not_clocked_in: 'Please Time In first before recording this action.',
  already_on_break: 'You are already on break.',
  not_on_break: 'You are not currently on break.',
  placement_inactive: 'This placement is archived or detached and cannot accept new punches.',
  placement_not_found: 'Placement not found.',
};

export function useRecordPunchMutation(placementId: string | null, timezone = DEFAULT_TIMEZONE) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { eventType: EventType; notes?: string | null }) => {
      if (!placementId || !user) {
        throw new Error('No active placement selected.');
      }
      const clientEventId = crypto.randomUUID();
      const clientRecordedAt = new Date().toISOString();
      const capturedLocalDate = toLocalDateString(clientRecordedAt, timezone);

      const queueLocally = async (): Promise<SyncResponseItem> => {
        await enqueuePendingPunch({
          clientEventId,
          userId: user.id,
          placementId,
          eventType: input.eventType,
          clientRecordedAt,
          capturedLocalDate,
          notes: input.notes ?? null,
          queuedAt: new Date().toISOString(),
        });
        return {
          client_event_id: clientEventId,
          status: 'queued_offline',
        };
      };

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return queueLocally();
      }

      const supabase = getSupabaseClient();
      try {
        const { data, error } = await supabase.functions.invoke<SyncResponsePayload>(
          'sync-offline-events',
          {
            body: {
              events: [
                {
                  client_event_id: clientEventId,
                  placement_id: placementId,
                  event_type: input.eventType,
                  capture_method: 'manual',
                  client_recorded_at: clientRecordedAt,
                  is_offline_captured: false,
                  notes: input.notes ?? null,
                },
              ],
            },
          },
        );

        if (error) {
          if (isLikelyNetworkError(error)) {
            return queueLocally();
          }
          throw new Error(error.message || 'Failed to record punch. Please try again.');
        }

        const first = data?.results?.[0];
        if (!first) {
          throw new Error('Unexpected response from attendance server.');
        }
        if (first.status === 'rejected') {
          const friendly =
            (first.reason && REJECTION_MESSAGES[first.reason]) ||
            first.reason ||
            'Punch could not be recorded.';
          throw new Error(friendly);
        }

        return first;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          return queueLocally();
        }
        throw err;
      }
    },
    onSuccess: async () => {
      if (placementId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['attendance', placementId] }),
          queryClient.invalidateQueries({ queryKey: ['audit-logs', placementId] }),
        ]);
      }
    },
  });
}

export function useCreatePersonalAdjustmentMutation(placementId: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: PersonalSelfAdjustmentInput) => {
      if (!user || !placementId) {
        throw new Error('Authentication and active placement are required.');
      }

      const parsed = personalSelfAdjustmentSchema.safeParse(input);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid adjustment fields.';
        throw new Error(firstIssue);
      }

      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('attendance_adjustments')
        .insert({
          placement_id: parsed.data.placement_id,
          user_id: user.id,
          business_date: parsed.data.business_date,
          target_event_id: parsed.data.target_event_id ?? null,
          correction_request_id: null,
          adjustment_type: parsed.data.adjustment_type,
          effective_event_type: parsed.data.effective_event_type ?? null,
          adjusted_timestamp: parsed.data.adjusted_timestamp ?? null,
          minutes_delta: parsed.data.minutes_delta ?? null,
          reason: parsed.data.reason,
          applied_by: user.id,
          actor_role: 'intern_self',
        })
        .select('*')
        .single();

      if (error) {
        throw new Error(error.message || 'Failed to save adjustment.');
      }

      return data;
    },
    onSuccess: async () => {
      if (placementId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['attendance', placementId] }),
          queryClient.invalidateQueries({ queryKey: ['audit-logs', placementId] }),
        ]);
      }
    },
  });
}
