import { describe, expect, it } from 'vitest';
import {
  calculatePlacementAttendance,
  evaluatePunchTransition,
  forecastCompletion,
  shouldConfirmClockOut,
  type AttendanceAdjustmentInput,
  type HolidayInput,
  type PlacementPolicyInput,
  type RawAttendanceEvent,
  type SupervisorApprovalInput,
  type AttendanceScheduleInput,
} from '../../shared/domain/attendance';

function makePlacement(overrides: Partial<PlacementPolicyInput> = {}): PlacementPolicyInput {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    organizationId: null,
    requiredHours: 486,
    startDate: '2026-03-01',
    expectedEndDate: '2026-07-01',
    timezone: 'Asia/Manila',
    linkedToOrgAt: null,
    includePreOrgInApproved: false,
    ...overrides,
  };
}

function makeSchedule(overrides: Partial<AttendanceScheduleInput> = {}): AttendanceScheduleInput {
  return {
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
    ...overrides,
  };
}

let eventCounter = 1;
function makeEvent(
  eventType: RawAttendanceEvent['eventType'],
  manilaIso: string,
  overrides: Partial<RawAttendanceEvent> = {},
): RawAttendanceEvent {
  const n = eventCounter++;
  const utcIso = new Date(manilaIso).toISOString();
  const localDate = manilaIso.slice(0, 10);
  return {
    id: `evt-${n}`,
    clientEventId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    eventType,
    captureMethod: 'manual',
    clientRecordedAt: utcIso,
    serverReceivedAt: utcIso,
    capturedLocalDate: localDate,
    isOfflineCaptured: false,
    syncDriftSeconds: 0,
    anomalyFlags: [],
    notes: null,
    ...overrides,
  };
}

describe('Attendance Engine — 20 Mandatory Deterministic Scenarios', () => {
  it('1. Standard 8–5 day with auto_deduct_fallback deducts 60m and labels auto_deducted', () => {
    const result = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    });

    const day = result.daysByDate['2026-03-09'];
    expect(day).toBeDefined();
    expect(day?.grossMinutes).toBe(540);
    expect(day?.deductedBreakMinutes).toBe(60);
    expect(day?.breakSource).toBe('auto_deducted');
    expect(day?.netWorkedMinutes).toBe(480);
    expect(day?.creditableMinutes).toBe(480);
    expect(day?.lateMinutes).toBe(0);
    expect(day?.undertimeMinutes).toBe(0);
    expect(day?.dayStatus).toBe('present');
  });

  it('2. Explicit break punches override auto_deduct_fallback (shorter 30m and longer 90m)', () => {
    const shortBreak = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule({ maxCreditableMinutesPerDay: null, countOvertime: true })],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('break_in', '2026-03-09T12:00:00+08:00'),
        makeEvent('break_out', '2026-03-09T12:30:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(shortBreak?.deductedBreakMinutes).toBe(30);
    expect(shortBreak?.breakSource).toBe('explicit');
    expect(shortBreak?.netWorkedMinutes).toBe(510);

    const longBreak = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-10T08:04:00+08:00'),
        makeEvent('break_in', '2026-03-10T12:00:00+08:00'),
        makeEvent('break_out', '2026-03-10T13:30:00+08:00'),
        makeEvent('time_out', '2026-03-10T17:04:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-10',
      rangeEnd: '2026-03-10',
      nowIso: '2026-03-10T18:00:00+08:00',
    }).daysByDate['2026-03-10'];

    expect(longBreak?.deductedBreakMinutes).toBe(90);
    expect(longBreak?.breakSource).toBe('explicit');
    expect(longBreak?.netWorkedMinutes).toBe(450);
    expect(longBreak?.lateMinutes).toBe(0);
    expect(longBreak?.undertimeMinutes).toBe(30);
  });

  it('3. Multi-session day with >=60m lunch gap does not double-deduct auto-lunch', () => {
    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T12:00:00+08:00'),
        makeEvent('time_in', '2026-03-09T13:30:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:30:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(day?.grossMinutes).toBe(480);
    expect(day?.interSessionGapMinutes).toBe(90);
    expect(day?.deductedBreakMinutes).toBe(0);
    expect(day?.breakSource).toBe('inter_session_gap');
    expect(day?.creditableMinutes).toBe(480);
  });

  it('4. Half-day below auto_break_threshold_minutes deducts 0m', () => {
    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T12:30:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(day?.grossMinutes).toBe(270);
    expect(day?.deductedBreakMinutes).toBe(0);
    expect(day?.breakSource).toBe('none');
    expect(day?.creditableMinutes).toBe(270);
    expect(day?.undertimeMinutes).toBe(210);
  });

  it('5. explicit_only with no break punches deducts 0m even on a 9h shift', () => {
    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule({ breakPolicy: 'explicit_only', maxCreditableMinutesPerDay: null })],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(day?.deductedBreakMinutes).toBe(0);
    expect(day?.breakSource).toBe('none');
    expect(day?.netWorkedMinutes).toBe(540);
    expect(day?.creditableMinutes).toBe(540);
  });

  it('6. fixed_always deducts max(explicit, default_break) when over threshold', () => {
    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule({ breakPolicy: 'fixed_always' })],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('break_in', '2026-03-09T12:00:00+08:00'),
        makeEvent('break_out', '2026-03-09T12:20:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(day?.explicitBreakMinutes).toBe(20);
    expect(day?.deductedBreakMinutes).toBe(60);
    expect(day?.breakSource).toBe('fixed_always');
    expect(day?.netWorkedMinutes).toBe(480);
  });

  it('7. Overnight shift anchors 100% to time_in local date across year-end rollover', () => {
    const result = calculatePlacementAttendance({
      placement: makePlacement({ startDate: '2026-12-01' }),
      schedules: [
        makeSchedule({
          scheduledStartTime: '22:00:00',
          scheduledEndTime: '07:00:00',
          isOvernight: true,
        }),
      ],
      rawEvents: [
        makeEvent('time_in', '2026-12-31T22:00:00+08:00'),
        makeEvent('time_out', '2027-01-01T07:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-12-31',
      rangeEnd: '2027-01-01',
      nowIso: '2027-01-01T10:00:00+08:00',
    });

    const dec31 = result.daysByDate['2026-12-31'];
    const jan01 = result.daysByDate['2027-01-01'];
    expect(dec31?.sessions).toHaveLength(1);
    expect(dec31?.sessions[0]?.timeOutNextDay).toBe(true);
    expect(dec31?.creditableMinutes).toBe(480);
    expect(jan01?.sessions).toHaveLength(0);
    expect(jan01?.creditableMinutes).toBe(0);
  });

  it('8. Late grace boundary: 08:05:00 = 0m late; 08:05:01 and 08:06:00 = 6m late', () => {
    const onBoundary = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:05:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:05:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];
    expect(onBoundary?.lateMinutes).toBe(0);
    expect(onBoundary?.dayStatus).toBe('present');

    const oneSecondOver = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-10T08:05:01+08:00'),
        makeEvent('time_out', '2026-03-10T17:10:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-10',
      rangeEnd: '2026-03-10',
      nowIso: '2026-03-10T18:00:00+08:00',
    }).daysByDate['2026-03-10'];
    expect(oneSecondOver?.lateMinutes).toBe(6);
    expect(oneSecondOver?.dayStatus).toBe('late');

    const sixMinLate = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-11T08:06:00+08:00'),
        makeEvent('time_out', '2026-03-11T17:10:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-11',
      rangeEnd: '2026-03-11',
      nowIso: '2026-03-11T18:00:00+08:00',
    }).daysByDate['2026-03-11'];
    expect(sixMinLate?.lateMinutes).toBe(6);
  });

  it('9. count_overtime=false tracks uncountedOvertimeMinutes; count_overtime=true credits OT up to cap', () => {
    const noOt = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule({ countOvertime: false, maxCreditableMinutesPerDay: 600 })],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T19:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T20:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(noOt?.netWorkedMinutes).toBe(600);
    expect(noOt?.uncountedOvertimeMinutes).toBe(120);
    expect(noOt?.overtimeMinutes).toBe(0);
    expect(noOt?.creditableMinutes).toBe(480);

    const withOt = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule({ countOvertime: true, maxCreditableMinutesPerDay: 540 })],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T19:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T20:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(withOt?.overtimeMinutes).toBe(120);
    expect(withOt?.creditableMinutes).toBe(540);
    expect(withOt?.cappedExcessMinutes).toBe(60);
  });

  it('10. Daily cap (480m) caps credited time even on a 10h shift with OT enabled', () => {
    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule({ countOvertime: true, maxCreditableMinutesPerDay: 480 })],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T19:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T20:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(day?.netWorkedMinutes).toBe(600);
    expect(day?.creditableMinutes).toBe(480);
    expect(day?.cappedExcessMinutes).toBe(120);
  });

  it('11. Missing time_out flags day incomplete (0m) until add_missing_event adjustment is applied', () => {
    const rawEvents = [makeEvent('time_in', '2026-03-09T08:00:00+08:00')];

    const incompleteDay = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents,
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-10T09:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(incompleteDay?.dayStatus).toBe('incomplete');
    expect(incompleteDay?.creditableMinutes).toBe(0);

    const fixAdjustment: AttendanceAdjustmentInput = {
      id: 'adj-1',
      businessDate: '2026-03-09',
      targetEventId: null,
      adjustmentType: 'add_missing_event',
      effectiveEventType: 'time_out',
      adjustedTimestamp: new Date('2026-03-09T17:00:00+08:00').toISOString(),
      minutesDelta: null,
      reason: 'Forgot to tap time out before leaving office',
      actorRole: 'intern_self',
      createdAt: new Date('2026-03-10T09:05:00+08:00').toISOString(),
    };

    const fixedDay = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents,
      adjustments: [fixAdjustment],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-10T09:10:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(fixedDay?.dayStatus).toBe('present');
    expect(fixedDay?.creditableMinutes).toBe(480);
  });

  it('12. void_duplicate_event excludes duplicate punch while retaining it in audit trail', () => {
    const dupEvent = makeEvent('time_in', '2026-03-09T08:01:00+08:00', {
      anomalyFlags: ['duplicate_cooldown'],
    });
    const rawEvents = [
      makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
      dupEvent,
      makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
    ];

    const voidAdj: AttendanceAdjustmentInput = {
      id: 'adj-void-1',
      businessDate: '2026-03-09',
      targetEventId: dupEvent.id,
      adjustmentType: 'void_duplicate_event',
      effectiveEventType: null,
      adjustedTimestamp: null,
      minutesDelta: null,
      reason: 'Accidental double tap while offline',
      actorRole: 'intern_self',
      createdAt: new Date('2026-03-09T17:05:00+08:00').toISOString(),
    };

    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents,
      adjustments: [voidAdj],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(day?.dayStatus).toBe('present');
    expect(day?.creditableMinutes).toBe(480);
    expect(day?.effectiveEvents.find((e) => e.rawEventId === dupEvent.id)?.isVoided).toBe(true);
    expect(day?.rawEvents).toHaveLength(3);
  });

  it('13. override_timestamp replaces effective time without mutating raw event object', () => {
    const rawIn = makeEvent('time_in', '2026-03-09T08:30:00+08:00');
    const originalServerTs = rawIn.serverReceivedAt;
    const rawOut = makeEvent('time_out', '2026-03-09T17:00:00+08:00');

    const overrideAdj: AttendanceAdjustmentInput = {
      id: 'adj-ovr-1',
      businessDate: '2026-03-09',
      targetEventId: rawIn.id,
      adjustmentType: 'override_timestamp',
      effectiveEventType: 'time_in',
      adjustedTimestamp: new Date('2026-03-09T08:00:00+08:00').toISOString(),
      minutesDelta: null,
      reason: 'Arrived at 8:00 AM, phone battery was dead until 8:30 AM',
      actorRole: 'intern_self',
      createdAt: new Date('2026-03-09T17:05:00+08:00').toISOString(),
    };

    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [rawIn, rawOut],
      adjustments: [overrideAdj],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(rawIn.serverReceivedAt).toBe(originalServerTs);
    expect(day?.creditableMinutes).toBe(480);
    expect(day?.lateMinutes).toBe(0);
    expect(day?.effectiveEvents.find((e) => e.rawEventId === rawIn.id)?.isOverridden).toBe(true);
  });

  it('14. Adjustment OR delayed offline punch synced after supervisor approval invalidates approval back to pending_review', () => {
    const orgPlacement = makePlacement({
      organizationId: '00000000-0000-4000-8000-000000000099',
      linkedToOrgAt: '2026-03-01T00:00:00.000Z',
    });

    const approval: SupervisorApprovalInput = {
      id: 'appr-1',
      scopeType: 'day',
      periodStart: '2026-03-09',
      periodEnd: '2026-03-09',
      decision: 'approved',
      comment: 'Verified',
      snapshotMinutes: 480,
      createdAt: '2026-03-09T18:00:00+08:00',
    };

    const baseEvents = [
      makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
      makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
    ];

    const postApprovalAdj: AttendanceAdjustmentInput = {
      id: 'adj-post-1',
      businessDate: '2026-03-09',
      targetEventId: null,
      adjustmentType: 'override_break_minutes',
      effectiveEventType: null,
      adjustedTimestamp: null,
      minutesDelta: 30,
      reason: 'Shortened lunch break after supervisor approval',
      actorRole: 'supervisor',
      createdAt: '2026-03-09T19:00:00+08:00',
    };

    const afterAdj = calculatePlacementAttendance({
      placement: orgPlacement,
      schedules: [makeSchedule()],
      rawEvents: baseEvents,
      adjustments: [postApprovalAdj],
      approvals: [approval],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T20:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(afterAdj?.verificationBucket).toBe('pending_review');
    expect(afterAdj?.approvalInvalidated).toBe(true);

    const lateOfflinePunch = makeEvent('time_out', '2026-03-09T17:30:00+08:00', {
      captureMethod: 'offline_manual',
      isOfflineCaptured: true,
      clientRecordedAt: new Date('2026-03-09T17:30:00+08:00').toISOString(),
      serverReceivedAt: new Date('2026-03-09T19:30:00+08:00').toISOString(),
      syncDriftSeconds: 7200,
    });

    const afterLateSync = calculatePlacementAttendance({
      placement: orgPlacement,
      schedules: [makeSchedule()],
      rawEvents: [baseEvents[0]!, lateOfflinePunch],
      adjustments: [],
      approvals: [approval],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T20:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(afterLateSync?.verificationBucket).toBe('pending_review');
    expect(afterLateSync?.approvalInvalidated).toBe(true);
  });

  it('15. Personal counts self_logged; Org strictly separates approved, pending_review, flagged, pre_org_self_logged with zero double-counting', () => {
    const personal = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    });

    expect(personal.selfLoggedMinutes).toBe(480);
    expect(personal.progressCreditedMinutes).toBe(480);

    const org = calculatePlacementAttendance({
      placement: makePlacement({
        organizationId: '00000000-0000-4000-8000-000000000099',
        linkedToOrgAt: '2026-03-10T00:00:00+08:00',
        includePreOrgInApproved: false,
      }),
      schedules: [makeSchedule()],
      rawEvents: [
        // Day 9: pre-org
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
        // Day 10: approved
        makeEvent('time_in', '2026-03-10T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-10T17:00:00+08:00'),
        // Day 11: pending_review
        makeEvent('time_in', '2026-03-11T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-11T17:00:00+08:00'),
        // Day 12: flagged
        makeEvent('time_in', '2026-03-12T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-12T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [
        {
          id: 'appr-10',
          scopeType: 'day',
          periodStart: '2026-03-10',
          periodEnd: '2026-03-10',
          decision: 'approved',
          comment: null,
          snapshotMinutes: 480,
          createdAt: '2026-03-10T18:00:00+08:00',
        },
        {
          id: 'appr-12',
          scopeType: 'day',
          periodStart: '2026-03-12',
          periodEnd: '2026-03-12',
          decision: 'flagged',
          comment: 'Please clarify afternoon task',
          snapshotMinutes: 480,
          createdAt: '2026-03-12T18:00:00+08:00',
        },
      ],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-12',
      nowIso: '2026-03-12T19:00:00+08:00',
    });

    expect(org.preOrgSelfLoggedMinutes).toBe(480);
    expect(org.approvedMinutes).toBe(480);
    expect(org.pendingReviewMinutes).toBe(480);
    expect(org.flaggedMinutes).toBe(480);
    expect(org.progressCreditedMinutes).toBe(480);
    expect(
      org.preOrgSelfLoggedMinutes +
        org.approvedMinutes +
        org.pendingReviewMinutes +
        org.flaggedMinutes,
    ).toBe(org.totalRenderedMinutes);
  });

  it('16. Offline drift flags delayed_sync (>900s) & clock_skew (<-120s); online manual punch always uses server_received_at', () => {
    const delayed = evaluatePunchTransition(
      {
        status: 'idle',
        activeSession: null,
        activeTimeInIso: null,
        activeBreakInIso: null,
        lastEventIso: null,
        lastEventType: null,
        openSessionIsStale: false,
      },
      'time_in',
      '2026-03-09T08:30:00+08:00',
      { isOfflineCaptured: true, clientRecordedAt: '2026-03-09T08:00:00+08:00' },
    );
    expect(delayed.anomalyFlags).toContain('delayed_sync');

    const skewed = evaluatePunchTransition(
      {
        status: 'idle',
        activeSession: null,
        activeTimeInIso: null,
        activeBreakInIso: null,
        lastEventIso: null,
        lastEventType: null,
        openSessionIsStale: false,
      },
      'time_in',
      '2026-03-09T08:00:00+08:00',
      { isOfflineCaptured: true, clientRecordedAt: '2026-03-09T08:05:00+08:00' },
    );
    expect(skewed.anomalyFlags).toContain('clock_skew');

    // Online punch with spoofed/backdated clientRecordedAt MUST compute from serverReceivedAt
    const day = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T09:00:00+08:00', {
          isOfflineCaptured: false,
          clientRecordedAt: new Date('2026-03-09T08:00:00+08:00').toISOString(),
          serverReceivedAt: new Date('2026-03-09T09:00:00+08:00').toISOString(),
        }),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00', {
          isOfflineCaptured: false,
          clientRecordedAt: new Date('2026-03-09T18:00:00+08:00').toISOString(),
          serverReceivedAt: new Date('2026-03-09T17:00:00+08:00').toISOString(),
        }),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(day?.grossMinutes).toBe(480); // 09:00 -> 17:00 (server_received_at), NOT 08:00 -> 18:00!
    expect(day?.lateMinutes).toBe(60);
  });

  it('17. Completion forecaster skips weekends and seeded PH holidays across month boundaries', () => {
    const holidays: HolidayInput[] = [
      { holidayDate: '2026-04-02', name: 'Maundy Thursday', holidayType: 'regular' },
      { holidayDate: '2026-04-03', name: 'Good Friday', holidayType: 'regular' },
    ];

    // Starting after 2026-03-31 (Tue), need 16 hours = 2 workdays of 480m
    // Apr 1 (Wed) = Day 1, Apr 2-3 = Holidays, Apr 4-5 = Weekend, Apr 6 (Mon) = Day 2!
    const forecast = forecastCompletion({
      requiredHours: 16,
      progressCreditedMinutes: 0,
      schedules: [makeSchedule()],
      holidays,
      fromDate: '2026-04-01',
    });

    expect(forecast.status).toBe('projected');
    expect(forecast.estimatedWorkdaysRemaining).toBe(2);
    expect(forecast.estimatedCompletionDate).toBe('2026-04-06');
    expect(forecast.skippedHolidaysCount).toBe(2);
  });

  it('18. Timezone consistency: Asia/Manila vs UTC vs America/New_York at 00:01 and 23:59', () => {
    // 2026-03-09T16:01:00Z is 2026-03-10 00:01 in Asia/Manila, 2026-03-09 16:01 in UTC, 2026-03-09 12:01 in America/New_York
    const inIso = '2026-03-09T16:01:00.000Z';
    const outIso = '2026-03-09T20:01:00.000Z';

    const manila = calculatePlacementAttendance({
      placement: makePlacement({ timezone: 'Asia/Manila' }),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', inIso, { capturedLocalDate: '2026-03-10' }),
        makeEvent('time_out', outIso, { capturedLocalDate: '2026-03-10' }),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      nowIso: '2026-03-10T10:00:00.000Z',
    });
    expect(manila.daysByDate['2026-03-10']?.creditableMinutes).toBe(240);

    const ny = calculatePlacementAttendance({
      placement: makePlacement({ timezone: 'America/New_York' }),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', inIso, { capturedLocalDate: '2026-03-09' }),
        makeEvent('time_out', outIso, { capturedLocalDate: '2026-03-09' }),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      nowIso: '2026-03-10T10:00:00.000Z',
    });
    expect(ny.daysByDate['2026-03-09']?.creditableMinutes).toBe(240);
  });

  it('19. Partial lunch gap (45m) deducts only 15m remainder; closed >18h flags excessive_duration (0m); unresolved sequence_conflict returns needs_resolution (0m)', () => {
    const partialGapDay = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T12:00:00+08:00'),
        makeEvent('time_in', '2026-03-09T12:45:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      nowIso: '2026-03-09T18:00:00+08:00',
    }).daysByDate['2026-03-09'];

    expect(partialGapDay?.grossMinutes).toBe(495);
    expect(partialGapDay?.interSessionGapMinutes).toBe(45);
    expect(partialGapDay?.deductedBreakMinutes).toBe(15);
    expect(partialGapDay?.breakSource).toBe('auto_deducted');
    expect(partialGapDay?.netWorkedMinutes).toBe(480);

    const excessiveDay = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-10T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-11T03:00:00+08:00'), // 19h > 18h
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-10',
      rangeEnd: '2026-03-11',
      nowIso: '2026-03-11T09:00:00+08:00',
    }).daysByDate['2026-03-10'];

    expect(excessiveDay?.dayStatus).toBe('incomplete');
    expect(excessiveDay?.anomalyFlags).toContain('excessive_duration');
    expect(excessiveDay?.creditableMinutes).toBe(0);

    const conflictDay = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-12T08:00:00+08:00'),
        makeEvent('time_in', '2026-03-12T09:00:00+08:00', {
          anomalyFlags: ['sequence_conflict'],
        }),
        makeEvent('time_out', '2026-03-12T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-12',
      rangeEnd: '2026-03-12',
      nowIso: '2026-03-12T18:00:00+08:00',
    }).daysByDate['2026-03-12'];

    expect(conflictDay?.dayStatus).toBe('needs_resolution');
    expect(conflictDay?.hasUnresolvedConflict).toBe(true);
    expect(conflictDay?.creditableMinutes).toBe(0);
  });

  it('20. Out-of-order overnight offline sync anchors complete shift to time_in local business date', () => {
    // Offline time_in recorded Mon 22:00, synced Tue 08:00; online time_out recorded Tue 07:00
    const offlineIn = makeEvent('time_in', '2026-03-09T22:00:00+08:00', {
      captureMethod: 'offline_manual',
      isOfflineCaptured: true,
      clientRecordedAt: new Date('2026-03-09T22:00:00+08:00').toISOString(),
      serverReceivedAt: new Date('2026-03-10T08:00:00+08:00').toISOString(),
      capturedLocalDate: '2026-03-09',
      syncDriftSeconds: 36000,
    });
    const onlineOut = makeEvent('time_out', '2026-03-10T07:00:00+08:00', {
      captureMethod: 'manual',
      isOfflineCaptured: false,
      capturedLocalDate: '2026-03-10',
    });

    // Pass out-of-order (onlineOut first in array)
    const result = calculatePlacementAttendance({
      placement: makePlacement(),
      schedules: [
        makeSchedule({
          scheduledStartTime: '22:00:00',
          scheduledEndTime: '07:00:00',
          isOvernight: true,
        }),
      ],
      rawEvents: [onlineOut, offlineIn],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      nowIso: '2026-03-10T09:00:00+08:00',
    });

    expect(result.daysByDate['2026-03-09']?.creditableMinutes).toBe(480);
    expect(result.daysByDate['2026-03-09']?.sessions[0]?.timeOutNextDay).toBe(true);
    expect(result.daysByDate['2026-03-10']?.creditableMinutes).toBe(0);
  });

  it('Q2: shouldConfirmClockOut requires confirmation ONLY when on_break or < 5 minutes elapsed', () => {
    const onBreak = shouldConfirmClockOut(
      {
        status: 'on_break',
        activeSession: null,
        activeTimeInIso: '2026-03-09T08:00:00+08:00',
        activeBreakInIso: '2026-03-09T12:00:00+08:00',
        lastEventIso: '2026-03-09T12:00:00+08:00',
        lastEventType: 'break_in',
        openSessionIsStale: false,
      },
      '2026-03-09T12:30:00+08:00',
    );
    expect(onBreak.needsConfirmation).toBe(true);
    expect(onBreak.reason).toBe('on_break');

    const shortShift = shouldConfirmClockOut(
      {
        status: 'working',
        activeSession: null,
        activeTimeInIso: '2026-03-09T08:00:00+08:00',
        activeBreakInIso: null,
        lastEventIso: '2026-03-09T08:00:00+08:00',
        lastEventType: 'time_in',
        openSessionIsStale: false,
      },
      '2026-03-09T08:04:59+08:00',
    );
    expect(shortShift.needsConfirmation).toBe(true);
    expect(shortShift.reason).toBe('short_shift');

    const normalShift = shouldConfirmClockOut(
      {
        status: 'working',
        activeSession: null,
        activeTimeInIso: '2026-03-09T08:00:00+08:00',
        activeBreakInIso: null,
        lastEventIso: '2026-03-09T08:00:00+08:00',
        lastEventType: 'time_in',
        openSessionIsStale: false,
      },
      '2026-03-09T08:05:00+08:00',
    );
    expect(normalShift.needsConfirmation).toBe(false);
    expect(normalShift.reason).toBeNull();
  });
});
