import { DEFAULT_TIMEZONE, toLocalDateString } from '../time/manila';
import { calculatePlannedDailyMinutes } from '../schedule/planned';
import type { AnomalyFlag, DayStatus, EventType, VerificationBucket } from './types';
import type {
  AttendanceAdjustmentInput,
  BreakInterval,
  BreakSource,
  CalculatePlacementInput,
  DaySummary,
  EffectiveEvent,
  HolidayInput,
  PlacementHoursSummary,
  RawAttendanceEvent,
  ShiftState,
  SupervisorApprovalInput,
  AttendanceScheduleInput,
  WorkSession,
} from './engine-types';
import { MAX_SESSION_SECONDS } from './validator';

const EVENT_TYPE_PRIORITY: Record<EventType, number> = {
  time_in: 0,
  break_in: 1,
  break_out: 2,
  time_out: 3,
};

const KNOWN_ANOMALIES = new Set<string>([
  'sequence_conflict',
  'delayed_sync',
  'clock_skew',
  'duplicate_cooldown',
  'missing_prior_out',
  'excessive_duration',
]);

function parseTimeToSeconds(timeStr: string): number {
  const parts = timeStr.split(':');
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  const s = Number(parts[2] ?? 0);
  if (Number.isNaN(h) || Number.isNaN(m) || Number.isNaN(s)) {
    return 0;
  }
  return h * 3600 + m * 60 + s;
}

function getLocalSecondsOfDay(isoUtc: string, timezone: string): number {
  const parsed = new Date(isoUtc);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(parsed);

  let hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  if (hour === 24) {
    hour = 0;
  }
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const second = Number(parts.find((p) => p.type === 'second')?.value ?? '0');
  return hour * 3600 + minute * 60 + second;
}

export function getIsoWeekday(dateStr: string): number {
  // 1=Mon .. 7=Sun (UTC noon avoids DST/boundary issues)
  const dt = new Date(`${dateStr}T12:00:00Z`);
  const day = dt.getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * Accepts both JS weekday convention (0=Sun..6=Sat, as stored by Onboarding & PlacementForm)
 * and ISO weekday convention (1=Mon..7=Sun).
 */
export function isWeekdayScheduled(workDays: readonly number[], isoWeekday: number): boolean {
  return workDays.includes(isoWeekday) || (isoWeekday === 7 && workDays.includes(0));
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resolveScheduleForDate(
  schedules: AttendanceScheduleInput[],
  businessDate: string,
): AttendanceScheduleInput | null {
  const matching = schedules
    .filter(
      (s) =>
        s.effectiveFrom <= businessDate &&
        (s.effectiveTo === null || s.effectiveTo >= businessDate),
    )
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  if (matching.length > 0) {
    return matching[0] ?? null;
  }
  // Fallback to earliest schedule if date precedes first effectiveFrom
  const sorted = [...schedules].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return sorted[0] ?? null;
}

function buildEffectiveEvents(
  rawEvents: RawAttendanceEvent[],
  adjustments: AttendanceAdjustmentInput[],
  timezone: string,
): EffectiveEvent[] {
  const effectiveByRawId = new Map<string, EffectiveEvent>();
  const allEffective: EffectiveEvent[] = [];

  for (const raw of rawEvents) {
    // Authoritative timestamp rule: online -> serverReceivedAt; offline -> clientRecordedAt
    const authTimestamp = raw.isOfflineCaptured ? raw.clientRecordedAt : raw.serverReceivedAt;
    const item: EffectiveEvent = {
      id: raw.id,
      rawEventId: raw.id,
      adjustmentId: null,
      eventType: raw.eventType,
      captureMethod: raw.captureMethod,
      effectiveTimestamp: authTimestamp,
      effectiveLocalDate: toLocalDateString(authTimestamp, timezone),
      originalTimestamp: authTimestamp,
      clientRecordedAt: raw.clientRecordedAt,
      serverReceivedAt: raw.serverReceivedAt,
      isOfflineCaptured: raw.isOfflineCaptured,
      syncDriftSeconds: raw.syncDriftSeconds,
      anomalyFlags: [...raw.anomalyFlags],
      isVoided: false,
      isOverridden: false,
      isSynthetic: false,
      notes: raw.notes,
    };
    effectiveByRawId.set(raw.id, item);
    allEffective.push(item);
  }

  const orderedAdjustments = [...adjustments].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );

  for (const adj of orderedAdjustments) {
    if (adj.adjustmentType === 'void_duplicate_event' && adj.targetEventId) {
      const target = effectiveByRawId.get(adj.targetEventId);
      if (target) {
        target.isVoided = true;
        target.adjustmentId = adj.id;
      }
    } else if (
      adj.adjustmentType === 'override_timestamp' &&
      adj.targetEventId &&
      adj.adjustedTimestamp
    ) {
      const target = effectiveByRawId.get(adj.targetEventId);
      if (target) {
        target.effectiveTimestamp = adj.adjustedTimestamp;
        target.effectiveLocalDate = toLocalDateString(adj.adjustedTimestamp, timezone);
        if (adj.effectiveEventType) {
          target.eventType = adj.effectiveEventType;
        }
        target.isOverridden = true;
        target.adjustmentId = adj.id;
      }
    } else if (
      adj.adjustmentType === 'add_missing_event' &&
      adj.effectiveEventType &&
      adj.adjustedTimestamp
    ) {
      allEffective.push({
        id: `synthetic-${adj.id}`,
        rawEventId: null,
        adjustmentId: adj.id,
        eventType: adj.effectiveEventType,
        captureMethod: 'adjustment',
        effectiveTimestamp: adj.adjustedTimestamp,
        effectiveLocalDate: toLocalDateString(adj.adjustedTimestamp, timezone),
        originalTimestamp: null,
        clientRecordedAt: null,
        serverReceivedAt: adj.createdAt,
        isOfflineCaptured: false,
        syncDriftSeconds: 0,
        anomalyFlags: [],
        isVoided: false,
        isOverridden: false,
        isSynthetic: true,
        notes: adj.reason,
      });
    }
  }

  allEffective.sort((a, b) => {
    const diff = Date.parse(a.effectiveTimestamp) - Date.parse(b.effectiveTimestamp);
    if (diff !== 0) {
      return diff;
    }
    const prioDiff = EVENT_TYPE_PRIORITY[a.eventType] - EVENT_TYPE_PRIORITY[b.eventType];
    if (prioDiff !== 0) {
      return prioDiff;
    }
    return a.id.localeCompare(b.id);
  });

  return allEffective;
}

interface PairedStreamResult {
  sessions: WorkSession[];
  conflictDates: Set<string>;
  currentShiftState: ShiftState;
}

function pairEffectiveEvents(
  allEffective: EffectiveEvent[],
  timezone: string,
  nowIso: string,
): PairedStreamResult {
  const activeEvents = allEffective.filter((e) => !e.isVoided);
  const sessions: WorkSession[] = [];
  const conflictDates = new Set<string>();
  const nowMs = Date.parse(nowIso);

  let openSession: WorkSession | null = null;
  let openBreak: BreakInterval | null = null;
  let lastEvent: EffectiveEvent | null = null;

  for (const ev of activeEvents) {
    lastEvent = ev;
    const evMs = Date.parse(ev.effectiveTimestamp);

    if (
      ev.anomalyFlags.includes('sequence_conflict') ||
      ev.anomalyFlags.includes('duplicate_cooldown')
    ) {
      conflictDates.add(openSession ? openSession.businessDate : ev.effectiveLocalDate);
    }

    if (ev.eventType === 'time_in') {
      if (openSession) {
        const openInMs = Date.parse(openSession.timeIn.effectiveTimestamp);
        if (evMs - openInMs > MAX_SESSION_SECONDS * 1000) {
          // Stale prior session (>18h) -> mark incomplete missing_prior_out & allow new shift
          openSession.isOpen = false;
          openSession.isMissingPriorOut = true;
          sessions.push(openSession);
          openSession = null;
          openBreak = null;
        } else {
          // Same-day / <18h duplicate time_in -> unresolved sequence conflict
          conflictDates.add(openSession.businessDate);
          conflictDates.add(ev.effectiveLocalDate);
          continue;
        }
      }

      openSession = {
        businessDate: ev.effectiveLocalDate,
        timeIn: ev,
        timeOut: null,
        timeOutNextDay: false,
        breaks: [],
        grossSeconds: 0,
        explicitBreakSeconds: 0,
        isOpen: true,
        isExcessiveDuration: false,
        isMissingPriorOut: false,
      };
      openBreak = null;
      continue;
    }

    if (ev.eventType === 'break_in') {
      if (!openSession || openBreak) {
        conflictDates.add(openSession ? openSession.businessDate : ev.effectiveLocalDate);
        continue;
      }
      openBreak = {
        breakIn: ev,
        breakOut: null,
        durationSeconds: 0,
        isImplicitClose: false,
      };
      openSession.breaks.push(openBreak);
      continue;
    }

    if (ev.eventType === 'break_out') {
      if (!openSession || !openBreak) {
        conflictDates.add(openSession ? openSession.businessDate : ev.effectiveLocalDate);
        continue;
      }
      const breakInMs = Date.parse(openBreak.breakIn.effectiveTimestamp);
      openBreak.breakOut = ev;
      openBreak.durationSeconds = Math.max(0, Math.floor((evMs - breakInMs) / 1000));
      openSession.explicitBreakSeconds += openBreak.durationSeconds;
      openBreak = null;
      continue;
    }

    // time_out
    if (!openSession) {
      conflictDates.add(ev.effectiveLocalDate);
      continue;
    }

    if (openBreak) {
      const breakInMs = Date.parse(openBreak.breakIn.effectiveTimestamp);
      openBreak.breakOut = ev;
      openBreak.durationSeconds = Math.max(0, Math.floor((evMs - breakInMs) / 1000));
      openBreak.isImplicitClose = true;
      openSession.explicitBreakSeconds += openBreak.durationSeconds;
      openBreak = null;
    }

    const inMs = Date.parse(openSession.timeIn.effectiveTimestamp);
    const grossSeconds = Math.max(0, Math.floor((evMs - inMs) / 1000));
    openSession.timeOut = ev;
    openSession.timeOutNextDay = toLocalDateString(ev.effectiveTimestamp, timezone) !== openSession.businessDate;
    openSession.grossSeconds = grossSeconds;
    openSession.isOpen = false;
    openSession.isExcessiveDuration = grossSeconds > MAX_SESSION_SECONDS;
    sessions.push(openSession);
    openSession = null;
  }

  let openSessionIsStale = false;
  if (openSession) {
    const inMs = Date.parse(openSession.timeIn.effectiveTimestamp);
    if (Number.isFinite(nowMs) && nowMs - inMs > MAX_SESSION_SECONDS * 1000) {
      openSession.isMissingPriorOut = true;
      openSessionIsStale = true;
    }
    sessions.push(openSession);
  }

  const currentShiftState: ShiftState = {
    status: openSession ? (openBreak ? 'on_break' : 'working') : 'idle',
    activeSession: openSession,
    activeTimeInIso: openSession ? openSession.timeIn.effectiveTimestamp : null,
    activeBreakInIso: openBreak ? openBreak.breakIn.effectiveTimestamp : null,
    lastEventIso: lastEvent ? lastEvent.effectiveTimestamp : null,
    lastEventType: lastEvent ? lastEvent.eventType : null,
    openSessionIsStale,
  };

  return { sessions, conflictDates, currentShiftState };
}

function collectDateRange(
  rangeStart: string | undefined,
  rangeEnd: string | undefined,
  sessions: WorkSession[],
  rawEvents: RawAttendanceEvent[],
  adjustments: AttendanceAdjustmentInput[],
  timezone: string,
): string[] {
  const dateSet = new Set<string>();

  if (rangeStart && rangeEnd && rangeStart <= rangeEnd) {
    let cursor = rangeStart;
    let safety = 0;
    while (cursor <= rangeEnd && safety < 2000) {
      dateSet.add(cursor);
      cursor = addDaysToDateString(cursor, 1);
      safety++;
    }
  } else {
    for (const s of sessions) {
      dateSet.add(s.businessDate);
    }
    for (const e of rawEvents) {
      const ts = e.isOfflineCaptured ? e.clientRecordedAt : e.serverReceivedAt;
      dateSet.add(toLocalDateString(ts, timezone));
    }
    for (const a of adjustments) {
      dateSet.add(a.businessDate);
    }
  }

  return Array.from(dateSet).sort((a, b) => a.localeCompare(b));
}

function resolveVerificationBucket(
  placement: CalculatePlacementInput['placement'],
  businessDate: string,
  dayRawEvents: RawAttendanceEvent[],
  dayAdjustments: AttendanceAdjustmentInput[],
  approvals: SupervisorApprovalInput[],
): {
  bucket: VerificationBucket;
  approvalInvalidated: boolean;
  latestApprovalComment: string | null;
} {
  if (!placement.organizationId) {
    return {
      bucket: 'self_logged',
      approvalInvalidated: false,
      latestApprovalComment: null,
    };
  }

  if (
    placement.linkedToOrgAt &&
    dayRawEvents.length > 0 &&
    dayRawEvents.every((e) => Date.parse(e.serverReceivedAt) < Date.parse(placement.linkedToOrgAt!))
  ) {
    return {
      bucket: 'pre_org_self_logged',
      approvalInvalidated: false,
      latestApprovalComment: null,
    };
  }

  const matchingApprovals = approvals
    .filter((a) => a.periodStart <= businessDate && a.periodEnd >= businessDate)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const latest = matchingApprovals[0];
  if (!latest) {
    return {
      bucket: 'pending_review',
      approvalInvalidated: false,
      latestApprovalComment: null,
    };
  }

  if (latest.decision === 'flagged') {
    return {
      bucket: 'flagged',
      approvalInvalidated: false,
      latestApprovalComment: latest.comment,
    };
  }

  // Post-approval invalidation check: ANY raw event server_received_at > approval.createdAt
  // OR ANY adjustment createdAt > approval.createdAt reverts approved -> pending_review
  const approvalMs = Date.parse(latest.createdAt);
  const mutatedAfterApproval =
    dayRawEvents.some((e) => Date.parse(e.serverReceivedAt) > approvalMs) ||
    dayAdjustments.some((a) => Date.parse(a.createdAt) > approvalMs);

  if (mutatedAfterApproval) {
    return {
      bucket: 'pending_review',
      approvalInvalidated: true,
      latestApprovalComment: latest.comment,
    };
  }

  return {
    bucket: 'approved',
    approvalInvalidated: false,
    latestApprovalComment: latest.comment,
  };
}

export function calculatePlacementAttendance(
  input: CalculatePlacementInput,
): PlacementHoursSummary {
  const timezone = input.placement.timezone || DEFAULT_TIMEZONE;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const todayLocalDate = toLocalDateString(nowIso, timezone);

  const allEffective = buildEffectiveEvents(input.rawEvents, input.adjustments, timezone);
  const { sessions, conflictDates, currentShiftState } = pairEffectiveEvents(
    allEffective,
    timezone,
    nowIso,
  );

  const holidayMap = new Map<string, HolidayInput>();
  for (const h of input.holidays) {
    holidayMap.set(h.holidayDate, h);
  }

  const dates = collectDateRange(
    input.rangeStart,
    input.rangeEnd,
    sessions,
    input.rawEvents,
    input.adjustments,
    timezone,
  );

  // Map each session's events to its anchored businessDate so overnight time_out belongs to time_in's day
  const sessionsByDate = new Map<string, WorkSession[]>();
  const eventIdToAnchoredDate = new Map<string, string>();
  for (const session of sessions) {
    const list = sessionsByDate.get(session.businessDate) ?? [];
    list.push(session);
    sessionsByDate.set(session.businessDate, list);

    eventIdToAnchoredDate.set(session.timeIn.id, session.businessDate);
    if (session.timeOut) {
      eventIdToAnchoredDate.set(session.timeOut.id, session.businessDate);
    }
    for (const br of session.breaks) {
      eventIdToAnchoredDate.set(br.breakIn.id, session.businessDate);
      if (br.breakOut) {
        eventIdToAnchoredDate.set(br.breakOut.id, session.businessDate);
      }
    }
  }

  const daysByDate: Record<string, DaySummary> = {};
  const days: DaySummary[] = [];

  let totalRenderedMinutes = 0;
  let selfLoggedMinutes = 0;
  let preOrgSelfLoggedMinutes = 0;
  let approvedMinutes = 0;
  let pendingReviewMinutes = 0;
  let flaggedMinutes = 0;
  let completedWorkdays = 0;

  for (const businessDate of dates) {
    const schedule = resolveScheduleForDate(input.schedules, businessDate);
    const holiday = holidayMap.get(businessDate) ?? null;
    const isHoliday = holiday !== null;
    const weekday = getIsoWeekday(businessDate);
    const isScheduledWorkday = schedule ? isWeekdayScheduled(schedule.workDays, weekday) : false;

    const scheduledDurationMinutes = schedule
      ? calculatePlannedDailyMinutes({
          scheduledStartTime: schedule.scheduledStartTime,
          scheduledEndTime: schedule.scheduledEndTime,
          isOvernight: schedule.isOvernight,
          breakPolicy: schedule.breakPolicy,
          defaultBreakMinutes: schedule.defaultBreakMinutes,
          autoBreakThresholdMinutes: schedule.autoBreakThresholdMinutes,
        }).plannedNetMinutes
      : 480;

    const daySessions = sessionsByDate.get(businessDate) ?? [];
    const dayEffectiveEvents = allEffective.filter((ev) => {
      const anchored = eventIdToAnchoredDate.get(ev.id);
      return anchored ? anchored === businessDate : ev.effectiveLocalDate === businessDate;
    });
    const dayRawIds = new Set(
      dayEffectiveEvents.map((e) => e.rawEventId).filter((id): id is string => Boolean(id)),
    );
    const dayRawEvents = input.rawEvents.filter((r) => dayRawIds.has(r.id));
    const dayAdjustments = input.adjustments.filter((a) => a.businessDate === businessDate);

    const anomalySet = new Set<AnomalyFlag>();
    for (const ev of dayEffectiveEvents) {
      if (ev.isVoided) {
        continue;
      }
      for (const flag of ev.anomalyFlags) {
        if (KNOWN_ANOMALIES.has(flag)) {
          anomalySet.add(flag as AnomalyFlag);
        }
      }
    }

    const hasMissingPriorOut = daySessions.some((s) => s.isMissingPriorOut);
    const hasExcessiveDuration = daySessions.some((s) => s.isExcessiveDuration);
    if (hasMissingPriorOut) {
      anomalySet.add('missing_prior_out');
    }
    if (hasExcessiveDuration) {
      anomalySet.add('excessive_duration');
    }

    const hasUnresolvedConflict =
      conflictDates.has(businessDate) ||
      dayEffectiveEvents.some(
        (ev) =>
          !ev.isVoided &&
          (ev.anomalyFlags.includes('sequence_conflict') ||
            ev.anomalyFlags.includes('duplicate_cooldown')),
      );

    const closedValidSessions = daySessions.filter(
      (s) => !s.isOpen && !s.isMissingPriorOut && !s.isExcessiveDuration,
    );

    const totalGrossSeconds = closedValidSessions.reduce((sum, s) => sum + s.grossSeconds, 0);
    const totalExplicitBreakSeconds = closedValidSessions.reduce(
      (sum, s) => sum + s.explicitBreakSeconds,
      0,
    );

    let interSessionGapSeconds = 0;
    for (let i = 1; i < closedValidSessions.length; i++) {
      const prev = closedValidSessions[i - 1]!;
      const curr = closedValidSessions[i]!;
      if (prev.timeOut) {
        const gap = Math.floor(
          (Date.parse(curr.timeIn.effectiveTimestamp) - Date.parse(prev.timeOut.effectiveTimestamp)) /
            1000,
        );
        if (gap > 0) {
          interSessionGapSeconds += gap;
        }
      }
    }

    const grossMinutes = Math.floor(totalGrossSeconds / 60);
    const explicitBreakMinutes = Math.floor(totalExplicitBreakSeconds / 60);
    const interSessionGapMinutes = Math.floor(interSessionGapSeconds / 60);

    // Break deduction policy
    let deductedBreakMinutes = 0;
    let breakSource: BreakSource = 'none';

    const breakOverrideAdj = [...dayAdjustments]
      .filter((a) => a.adjustmentType === 'override_break_minutes' && a.minutesDelta !== null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .pop();

    if (breakOverrideAdj && breakOverrideAdj.minutesDelta !== null) {
      deductedBreakMinutes = Math.max(0, breakOverrideAdj.minutesDelta);
      breakSource = 'adjusted';
    } else if (closedValidSessions.length > 0 && schedule) {
      if (schedule.breakPolicy === 'explicit_only') {
        deductedBreakMinutes = explicitBreakMinutes;
        breakSource = explicitBreakMinutes > 0 ? 'explicit' : 'none';
      } else if (schedule.breakPolicy === 'auto_deduct_fallback') {
        if (explicitBreakMinutes > 0) {
          deductedBreakMinutes = explicitBreakMinutes;
          breakSource = 'explicit';
        } else if (grossMinutes > schedule.autoBreakThresholdMinutes) {
          const remainingAutoBreak = Math.max(
            0,
            schedule.defaultBreakMinutes - interSessionGapMinutes,
          );
          deductedBreakMinutes = remainingAutoBreak;
          breakSource = remainingAutoBreak > 0 ? 'auto_deducted' : 'inter_session_gap';
        } else {
          deductedBreakMinutes = 0;
          breakSource = 'none';
        }
      } else {
        // fixed_always
        if (grossMinutes > schedule.autoBreakThresholdMinutes) {
          const extraBreak = Math.max(
            0,
            schedule.defaultBreakMinutes - explicitBreakMinutes - interSessionGapMinutes,
          );
          deductedBreakMinutes = explicitBreakMinutes + extraBreak;
          breakSource = 'fixed_always';
        } else {
          deductedBreakMinutes = explicitBreakMinutes;
          breakSource = explicitBreakMinutes > 0 ? 'explicit' : 'none';
        }
      }
    }

    const netWorkedMinutes = Math.max(0, grossMinutes - deductedBreakMinutes);
    const rounding = schedule && schedule.roundingMinutes > 1 ? schedule.roundingMinutes : 1;
    const roundedNetMinutes =
      rounding > 1 ? Math.floor(netWorkedMinutes / rounding) * rounding : netWorkedMinutes;

    // Late check (second precision) on scheduled non-holiday workdays
    let lateMinutes = 0;
    const firstSession = daySessions[0];
    if (schedule && isScheduledWorkday && !isHoliday && firstSession) {
      const scheduledStartSeconds = parseTimeToSeconds(schedule.scheduledStartTime);
      const firstInSeconds = getLocalSecondsOfDay(firstSession.timeIn.effectiveTimestamp, timezone);
      let lateSeconds = firstInSeconds - scheduledStartSeconds;
      // Handle overnight shift where first clock-in is slightly after midnight (e.g. 00:05 for 22:00 start)
      if (schedule.isOvernight && lateSeconds < -43200) {
        lateSeconds += 86400;
      }
      if (lateSeconds > schedule.lateGraceMinutes * 60) {
        lateMinutes = Math.ceil(lateSeconds / 60);
      }
    }

    // Undertime, OT & daily cap
    let undertimeMinutes = 0;
    let overtimeMinutes = 0;
    let uncountedOvertimeMinutes = 0;
    let cappedExcessMinutes = 0;
    let creditableMinutes = 0;

    const isInvalidDay = hasUnresolvedConflict || hasMissingPriorOut || hasExcessiveDuration;

    if (!isInvalidDay && closedValidSessions.length > 0) {
      if (isScheduledWorkday && !isHoliday) {
        undertimeMinutes = Math.max(0, scheduledDurationMinutes - roundedNetMinutes);
      }

      let preCapCreditable = roundedNetMinutes;
      if (schedule && !schedule.countOvertime) {
        if (isScheduledWorkday && !isHoliday) {
          uncountedOvertimeMinutes = Math.max(0, roundedNetMinutes - scheduledDurationMinutes);
          preCapCreditable = Math.min(roundedNetMinutes, scheduledDurationMinutes);
        } else {
          preCapCreditable = roundedNetMinutes;
        }
      } else if (schedule && schedule.countOvertime) {
        if (isScheduledWorkday && !isHoliday) {
          overtimeMinutes = Math.max(0, roundedNetMinutes - scheduledDurationMinutes);
        }
        preCapCreditable = roundedNetMinutes;
      }

      if (schedule && schedule.maxCreditableMinutesPerDay !== null) {
        creditableMinutes = Math.min(preCapCreditable, schedule.maxCreditableMinutesPerDay);
        cappedExcessMinutes = Math.max(0, preCapCreditable - creditableMinutes);
      } else {
        creditableMinutes = preCapCreditable;
      }
    }

    // Day status
    let dayStatus: DayStatus;
    if (hasUnresolvedConflict) {
      dayStatus = 'needs_resolution';
    } else if (hasMissingPriorOut || hasExcessiveDuration) {
      dayStatus = 'incomplete';
    } else if (closedValidSessions.length > 0) {
      dayStatus = lateMinutes > 0 ? 'late' : 'present';
    } else if (daySessions.some((s) => s.isOpen)) {
      dayStatus = lateMinutes > 0 ? 'late' : 'present';
    } else if (isHoliday) {
      dayStatus = 'holiday';
    } else if (!isScheduledWorkday) {
      dayStatus = 'rest_day';
    } else if (businessDate < todayLocalDate && businessDate >= input.placement.startDate) {
      dayStatus = 'absent';
    } else {
      dayStatus = 'rest_day';
    }

    const { bucket, approvalInvalidated, latestApprovalComment } = resolveVerificationBucket(
      input.placement,
      businessDate,
      dayRawEvents,
      dayAdjustments,
      input.approvals,
    );

    if (creditableMinutes > 0) {
      totalRenderedMinutes += creditableMinutes;
      completedWorkdays += 1;
      switch (bucket) {
        case 'self_logged':
          selfLoggedMinutes += creditableMinutes;
          break;
        case 'pre_org_self_logged':
          preOrgSelfLoggedMinutes += creditableMinutes;
          break;
        case 'approved':
          approvedMinutes += creditableMinutes;
          break;
        case 'pending_review':
          pendingReviewMinutes += creditableMinutes;
          break;
        case 'flagged':
          flaggedMinutes += creditableMinutes;
          break;
      }
    }

    const summary: DaySummary = {
      businessDate,
      dayStatus,
      verificationBucket: bucket,
      approvalInvalidated,
      latestApprovalComment,
      sessions: daySessions,
      effectiveEvents: dayEffectiveEvents,
      rawEvents: dayRawEvents,
      adjustments: dayAdjustments,
      grossMinutes,
      explicitBreakMinutes,
      interSessionGapMinutes,
      deductedBreakMinutes,
      breakSource,
      netWorkedMinutes,
      roundedNetMinutes,
      scheduledDurationMinutes,
      lateMinutes,
      undertimeMinutes,
      overtimeMinutes,
      uncountedOvertimeMinutes,
      cappedExcessMinutes,
      creditableMinutes,
      anomalyFlags: Array.from(anomalySet),
      hasUnresolvedConflict,
      isHoliday,
      holidayName: holiday?.name ?? null,
      isScheduledWorkday,
    };

    daysByDate[businessDate] = summary;
    days.push(summary);
  }

  const progressCreditedMinutes = input.placement.organizationId
    ? approvedMinutes + (input.placement.includePreOrgInApproved ? preOrgSelfLoggedMinutes : 0)
    : selfLoggedMinutes;

  const requiredMinutes = Math.max(0, Math.round(input.placement.requiredHours * 60));
  const remainingMinutes = Math.max(0, requiredMinutes - progressCreditedMinutes);
  const completionPercent =
    requiredMinutes > 0
      ? Math.min(100, Math.round((progressCreditedMinutes / requiredMinutes) * 1000) / 10)
      : 100;

  return {
    daysByDate,
    days,
    totalRenderedMinutes,
    progressCreditedMinutes,
    selfLoggedMinutes,
    preOrgSelfLoggedMinutes,
    approvedMinutes,
    pendingReviewMinutes,
    flaggedMinutes,
    completedWorkdays,
    remainingMinutes,
    completionPercent,
    currentShiftState,
  };
}
