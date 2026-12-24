import { describe, expect, it } from 'vitest';
import {
  calculatePlacementAttendance,
  forecastCompletion,
  localDateTimeToUtcIso,
  type AttendanceAdjustmentInput,
  type PlacementPolicyInput,
  type RawAttendanceEvent,
  type SupervisorApprovalInput,
  type AttendanceScheduleInput,
} from '../../shared/domain';
import {
  buildAttendanceCsv,
  buildReportModel,
  sanitizeCsvCell,
  type ReportJournalEntryInput,
} from '../../shared/domain/reports';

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

function makeSchedule(): AttendanceScheduleInput {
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
  };
}

let seq = 1;
function makeEvent(
  eventType: RawAttendanceEvent['eventType'],
  manilaIso: string,
): RawAttendanceEvent {
  const n = seq++;
  const utc = new Date(manilaIso).toISOString();
  return {
    id: `rep-evt-${n}`,
    clientEventId: `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`,
    eventType,
    captureMethod: 'manual',
    clientRecordedAt: utc,
    serverReceivedAt: utc,
    capturedLocalDate: manilaIso.slice(0, 10),
    isOfflineCaptured: false,
    syncDriftSeconds: 0,
    anomalyFlags: [],
    notes: null,
  };
}

describe('M5 Report Builder & Excel-Safe CSV Engine', () => {
  it('builds CSC Form 48 DTR with AM/PM columns, Personal provenance, and audit footnotes', () => {
    const placement = makePlacement();
    const rawEvents = [
      makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
      makeEvent('time_out', '2026-03-09T12:00:00+08:00'),
      makeEvent('time_in', '2026-03-09T13:00:00+08:00'),
      makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
      makeEvent('time_in', '2026-03-10T08:00:00+08:00'),
    ];
    const adjustments: AttendanceAdjustmentInput[] = [
      {
        id: 'adj-r1',
        businessDate: '2026-03-10',
        targetEventId: null,
        adjustmentType: 'add_missing_event',
        effectiveEventType: 'time_out',
        adjustedTimestamp: new Date('2026-03-10T17:00:00+08:00').toISOString(),
        minutesDelta: null,
        reason: 'Forgot to punch out before leaving office',
        actorRole: 'intern_self',
        createdAt: new Date('2026-03-10T18:00:00+08:00').toISOString(),
      },
    ];

    const summary = calculatePlacementAttendance({
      placement,
      schedules: [makeSchedule()],
      rawEvents,
      adjustments,
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      nowIso: '2026-03-10T19:00:00+08:00',
    });

    const model = buildReportModel({
      reportType: 'dtr_csc48',
      headerTitle: 'DAILY TIME RECORD (OJT)',
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      intern: {
        fullName: 'Kean Caballero',
        schoolName: 'PUP Manila',
        courseProgram: 'BSIT',
        studentIdNumber: '2023-00412-MN-0',
      },
      placementMeta: {
        companyName: 'Acme Tech PH',
        title: 'Software Intern',
        department: 'Engineering',
        supervisorName: 'Engr. Maria Santos',
        supervisorTitle: 'Engineering Lead',
        isOrganizationMode: false,
        timezone: 'Asia/Manila',
        requiredHours: 486,
      },
      summary,
      journalEntries: [],
      options: {
        showSchoolInfo: true,
        showStudentId: true,
        showBreakColumns: true,
        showLateUndertime: true,
        showAuditFootnotes: true,
        includePrivateEntries: true,
      },
    });

    expect(model.provenanceLabel).toMatch(/Self-Logged Intern Record/i);
    expect(model.dtrRows).toHaveLength(2);
    expect(model.dtrRows[0]?.amIn).toBe('08:00 AM');
    expect(model.dtrRows[0]?.amOut).toBe('12:00 PM');
    expect(model.dtrRows[0]?.pmIn).toBe('01:00 PM');
    expect(model.dtrRows[0]?.pmOut).toBe('05:00 PM');
    expect(model.totals.totalCreditedMinutes).toBe(960);
    expect(model.auditFootnotes).toHaveLength(1);
    expect(model.auditFootnotes[0]).toContain('2026-03-10');
  });

  it('separates Approved, Pending Review, and Flagged hours in Organization Mode', () => {
    const placement = makePlacement({
      organizationId: '00000000-0000-4000-8000-000000000099',
      linkedToOrgAt: '2026-03-01T00:00:00+08:00',
    });
    const approvals: SupervisorApprovalInput[] = [
      {
        id: 'ap-1',
        scopeType: 'day',
        periodStart: '2026-03-09',
        periodEnd: '2026-03-09',
        decision: 'approved',
        comment: null,
        snapshotMinutes: 480,
        createdAt: '2026-03-09T18:00:00+08:00',
      },
      {
        id: 'ap-2',
        scopeType: 'day',
        periodStart: '2026-03-11',
        periodEnd: '2026-03-11',
        decision: 'flagged',
        comment: 'Verify task log',
        snapshotMinutes: 480,
        createdAt: '2026-03-11T18:00:00+08:00',
      },
    ];

    const summary = calculatePlacementAttendance({
      placement,
      schedules: [makeSchedule()],
      rawEvents: [
        makeEvent('time_in', '2026-03-09T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-09T17:00:00+08:00'),
        makeEvent('time_in', '2026-03-10T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-10T17:00:00+08:00'),
        makeEvent('time_in', '2026-03-11T08:00:00+08:00'),
        makeEvent('time_out', '2026-03-11T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals,
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-11',
      nowIso: '2026-03-11T19:00:00+08:00',
    });

    const model = buildReportModel({
      reportType: 'monthly_summary',
      headerTitle: 'MONTHLY OJT HOURS SUMMARY',
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-11',
      intern: { fullName: 'Kean Caballero', schoolName: null, courseProgram: null, studentIdNumber: null },
      placementMeta: {
        companyName: 'Acme Tech PH',
        title: 'Software Intern',
        department: null,
        supervisorName: null,
        supervisorTitle: null,
        isOrganizationMode: true,
        timezone: 'Asia/Manila',
        requiredHours: 486,
      },
      summary,
      journalEntries: [],
      options: {
        showSchoolInfo: false,
        showStudentId: false,
        showBreakColumns: true,
        showLateUndertime: true,
        showAuditFootnotes: true,
        includePrivateEntries: false,
      },
    });

    expect(model.totals.approvedMinutes).toBe(480);
    expect(model.totals.pendingReviewMinutes).toBe(480);
    expect(model.totals.flaggedMinutes).toBe(480);
    expect(model.totals.totalCreditedMinutes).toBe(1440);
  });

  it('respects the Weekly Accomplishment Report journal privacy gate', () => {
    const placement = makePlacement();
    const summary = calculatePlacementAttendance({
      placement,
      schedules: [makeSchedule()],
      rawEvents: [],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      nowIso: '2026-03-10T19:00:00+08:00',
    });

    const entries: ReportJournalEntryInput[] = [
      {
        entryDate: '2026-03-09',
        tasksPerformed: 'Private personal notes',
        projectsHandled: ['Secret'],
        skillsLearned: ['Debugging'],
        technologiesUsed: ['React'],
        problemsEncountered: '',
        solutionsTaken: '',
        dailyReflections: '',
        visibility: 'private',
      },
      {
        entryDate: '2026-03-10',
        tasksPerformed: 'Shareable feature delivery',
        projectsHandled: ['OJT Flow'],
        skillsLearned: ['TDD'],
        technologiesUsed: ['TypeScript'],
        problemsEncountered: '',
        solutionsTaken: '',
        dailyReflections: '',
        visibility: 'shareable',
      },
    ];

    const shareableOnly = buildReportModel({
      reportType: 'weekly_accomplishment',
      headerTitle: 'WEEKLY OJT ACCOMPLISHMENT REPORT',
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      intern: { fullName: 'Kean', schoolName: null, courseProgram: null, studentIdNumber: null },
      placementMeta: {
        companyName: 'Acme',
        title: 'Intern',
        department: null,
        supervisorName: null,
        supervisorTitle: null,
        isOrganizationMode: false,
        timezone: 'Asia/Manila',
        requiredHours: 486,
      },
      summary,
      journalEntries: entries,
      options: {
        showSchoolInfo: true,
        showStudentId: true,
        showBreakColumns: false,
        showLateUndertime: false,
        showAuditFootnotes: false,
        includePrivateEntries: false,
      },
    });
    expect(shareableOnly.journalRows).toHaveLength(1);
    expect(shareableOnly.journalRows[0]?.entryDate).toBe('2026-03-10');

    const withPrivate = buildReportModel({
      reportType: 'weekly_accomplishment',
      headerTitle: 'WEEKLY OJT ACCOMPLISHMENT REPORT',
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-10',
      intern: { fullName: 'Kean', schoolName: null, courseProgram: null, studentIdNumber: null },
      placementMeta: {
        companyName: 'Acme',
        title: 'Intern',
        department: null,
        supervisorName: null,
        supervisorTitle: null,
        isOrganizationMode: false,
        timezone: 'Asia/Manila',
        requiredHours: 486,
      },
      summary,
      journalEntries: entries,
      options: {
        showSchoolInfo: true,
        showStudentId: true,
        showBreakColumns: false,
        showLateUndertime: false,
        showAuditFootnotes: false,
        includePrivateEntries: true,
      },
    });
    expect(withPrivate.journalRows).toHaveLength(2);
  });

  it('neutralizes CSV formula injection and emits UTF-8 BOM', () => {
    expect(sanitizeCsvCell('=CMD|\' /C calc\'!A0')).toBe(`"'=CMD|' /C calc'!A0"`);
    expect(sanitizeCsvCell('+1+2')).toBe(`"'+1+2"`);
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe(`"'@SUM(A1:A2)"`);
    expect(sanitizeCsvCell('Normal, "Quoted"')).toBe('"Normal, ""Quoted"""');

    const placement = makePlacement();
    const summary = calculatePlacementAttendance({
      placement,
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

    const model = buildReportModel({
      reportType: 'dtr_csc48',
      headerTitle: 'DAILY TIME RECORD (OJT)',
      rangeStart: '2026-03-09',
      rangeEnd: '2026-03-09',
      intern: { fullName: 'Kean', schoolName: null, courseProgram: null, studentIdNumber: null },
      placementMeta: {
        companyName: 'Acme',
        title: 'Intern',
        department: null,
        supervisorName: null,
        supervisorTitle: null,
        isOrganizationMode: false,
        timezone: 'Asia/Manila',
        requiredHours: 486,
      },
      summary,
      journalEntries: [],
      options: {
        showSchoolInfo: false,
        showStudentId: false,
        showBreakColumns: true,
        showLateUndertime: true,
        showAuditFootnotes: true,
        includePrivateEntries: false,
      },
    });

    const csv = buildAttendanceCsv(model);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('2026-03-09');
    expect(csv).toContain('08:00 AM');
    expect(csv).toContain('05:00 PM');
  });

  it('QA Regression: preserves all 4 sessions (including an open 4th session) without erasing prior Time Outs', () => {
    const placement = makePlacement({ startDate: '2026-12-01' });
    const rawEvents = [
      makeEvent('time_in', '2026-12-25T00:11:00+08:00'),
      makeEvent('time_out', '2026-12-25T00:18:00+08:00'),
      makeEvent('time_in', '2026-12-25T00:19:00+08:00'),
      makeEvent('time_out', '2026-12-25T00:38:00+08:00'),
      makeEvent('time_in', '2026-12-25T00:39:00+08:00'),
      makeEvent('time_out', '2026-12-25T00:43:00+08:00'),
      // 4th active session still open!
      makeEvent('time_in', '2026-12-25T00:48:00+08:00'),
    ];

    const summary = calculatePlacementAttendance({
      placement,
      schedules: [makeSchedule()],
      rawEvents,
      adjustments: [],
      approvals: [],
      holidays: [{ holidayDate: '2026-12-25', name: 'Christmas Day', holidayType: 'regular' }],
      rangeStart: '2026-12-25',
      rangeEnd: '2026-12-25',
      nowIso: '2026-12-25T00:50:00+08:00',
    });

    const model = buildReportModel({
      reportType: 'dtr_csc48',
      headerTitle: 'DAILY TIME RECORD (OJT)',
      rangeStart: '2026-12-25',
      rangeEnd: '2026-12-25',
      intern: { fullName: 'Maya Santos', schoolName: null, courseProgram: null, studentIdNumber: null },
      placementMeta: {
        companyName: 'NexusLabs PH',
        title: 'Intern',
        department: null,
        supervisorName: null,
        supervisorTitle: null,
        isOrganizationMode: false,
        timezone: 'Asia/Manila',
        requiredHours: 486,
      },
      summary,
      journalEntries: [],
      options: {
        showSchoolInfo: false,
        showStudentId: false,
        showBreakColumns: true,
        showLateUndertime: true,
        showAuditFootnotes: true,
        includePrivateEntries: false,
      },
    });

    const row = model.dtrRows[0]!;
    expect(row.sessionCount).toBe(4);
    expect(row.hasOpenSession).toBe(true);
    expect(row.sessionsDetail).toEqual([
      '12:11 AM – 12:18 AM',
      '12:19 AM – 12:38 AM',
      '12:39 AM – 12:43 AM',
      '12:48 AM – Active',
    ]);
    // Prior closed Time Out (12:43 AM) must NOT vanish into "—" when a 4th session opens!
    expect(row.pmOut).toBe('12:43 AM');
    expect(row.lastOut).toBe('Active');
    expect(row.contextLabel).toBe('Holiday work · Christmas Day');
    expect(row.notes).toContain('4 sessions');
    expect(row.notes).toContain('Active shift');

    const csv = buildAttendanceCsv(model);
    expect(csv).toContain('12:19 AM – 12:38 AM');
    expect(csv).toContain('12:48 AM – Active');
  });

  it('QA Regression: normalizes Sunday (0 or 7) in workDays and converts local Asia/Manila time accurately', () => {
    const placement = makePlacement({ startDate: '2026-12-01' });
    const sundaySchedule: AttendanceScheduleInput = {
      ...makeSchedule(),
      workDays: [0, 1, 2, 3, 4, 5], // 0 = Sunday (as saved by Onboarding & PlacementForm)
    };
    // 2026-12-20 is a Sunday; logging in at 08:20 AM should register 20m late (grace 5m)
    const summary = calculatePlacementAttendance({
      placement,
      schedules: [sundaySchedule],
      rawEvents: [
        makeEvent('time_in', '2026-12-20T08:20:00+08:00'),
        makeEvent('time_out', '2026-12-20T17:00:00+08:00'),
      ],
      adjustments: [],
      approvals: [],
      holidays: [],
      rangeStart: '2026-12-20',
      rangeEnd: '2026-12-20',
      nowIso: '2026-12-20T18:00:00+08:00',
    });

    expect(summary.daysByDate['2026-12-20']?.isScheduledWorkday).toBe(true);
    expect(summary.daysByDate['2026-12-20']?.lateMinutes).toBe(20);

    const fc = forecastCompletion({
      requiredHours: 8,
      progressCreditedMinutes: 0,
      schedules: [sundaySchedule],
      holidays: [],
      fromDate: '2026-12-20', // Sunday
    });
    expect(fc.estimatedCompletionDate).toBe('2026-12-20');

    // Timezone-exact conversion regardless of browser OS timezone
    expect(localDateTimeToUtcIso('2026-12-24', '17:00', 'Asia/Manila')).toBe(
      '2026-12-24T09:00:00.000Z',
    );
  });
});
