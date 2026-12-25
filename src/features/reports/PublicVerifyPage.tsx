import {
  buildReportModel,
  calculatePlacementAttendance,
  DEFAULT_TIMEZONE,
  isPlacementInOrgMode,
  type AttendanceAdjustmentInput,
  type AttendanceScheduleInput,
  type CaptureMethod,
  type EventType,
  type HolidayInput,
  type RawAttendanceEvent,
  type SupervisorApprovalInput,
} from '@shared/domain';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Printer, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { getSupabaseClient } from '@/lib/supabase';
import { ReportPreviewSheet } from './ReportPreviewSheet';

interface VerifyPayload {
  link: {
    label: string;
    period_start: string;
    period_end: string;
    expires_at: string;
    include_shared_journal: boolean;
  };
  intern: {
    full_name: string;
    school_name: string | null;
    course_program: string | null;
  };
  placement: {
    id: string;
    organization_id: string | null;
    org_detached_at?: string | null;
    company_name: string;
    title: string;
    department: string | null;
    required_hours: number;
    start_date: string;
    timezone: string;
    linked_to_org_at: string | null;
    include_pre_org_in_approved: boolean;
  };
  schedules: Array<{
    effective_from: string;
    effective_to: string | null;
    work_days: number[];
    scheduled_start_time: string;
    scheduled_end_time: string;
    is_overnight: boolean;
    break_policy: string;
    default_break_minutes: number;
    auto_break_threshold_minutes: number;
    late_grace_minutes: number;
    rounding_minutes: number;
    count_overtime: boolean;
    max_creditable_minutes_per_day: number | null;
  }>;
  raw_events: Array<{
    id: string;
    client_event_id: string;
    event_type: string;
    capture_method: string;
    client_recorded_at: string;
    server_received_at: string;
    captured_local_date: string;
    is_offline_captured: boolean;
    sync_drift_seconds: number;
    anomaly_flags: string[];
    notes: string | null;
  }>;
  adjustments: Array<{
    id: string;
    business_date: string;
    target_event_id: string | null;
    adjustment_type: string;
    effective_event_type: string | null;
    adjusted_timestamp: string | null;
    minutes_delta: number | null;
    reason: string;
    actor_role: string;
    created_at: string;
  }>;
  approvals: Array<{
    id: string;
    scope_type: string;
    period_start: string;
    period_end: string;
    decision: string;
    comment: string | null;
    snapshot_minutes: number;
    created_at: string;
  }>;
  holidays: Array<{ holiday_date: string; name: string; holiday_type: string }>;
  shared_journals: Array<{
    entry_date: string;
    tasks_performed: string;
    projects_handled: string[];
    skills_learned: string[];
    technologies_used: string[];
    problems_encountered: string;
    solutions_taken: string;
    daily_reflections: string;
    visibility: 'shareable';
  }>;
  error?: string;
}

export function PublicVerifyPage() {
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, error } = useQuery<VerifyPayload>({
    queryKey: ['public-verify', token],
    enabled: Boolean(token && token.length >= 16),
    retry: false,
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data: res, error: err } = await supabase.functions.invoke<VerifyPayload>(
        'share-link-verify',
        { body: { token } },
      );
      if (err) throw new Error(err.message);
      if (res?.error) throw new Error(res.error);
      if (!res?.placement) throw new Error('Verification record unavailable.');
      return res;
    },
  });

  const reportModel = useMemo(() => {
    if (!data) return null;
    const p = data.placement;
    const tz = p.timezone || DEFAULT_TIMEZONE;

    const schedules: AttendanceScheduleInput[] = data.schedules.map((s) => ({
      effectiveFrom: s.effective_from,
      effectiveTo: s.effective_to,
      workDays: s.work_days,
      scheduledStartTime: s.scheduled_start_time,
      scheduledEndTime: s.scheduled_end_time,
      isOvernight: s.is_overnight,
      breakPolicy: s.break_policy as AttendanceScheduleInput['breakPolicy'],
      defaultBreakMinutes: s.default_break_minutes,
      autoBreakThresholdMinutes: s.auto_break_threshold_minutes,
      lateGraceMinutes: s.late_grace_minutes,
      roundingMinutes: s.rounding_minutes,
      countOvertime: s.count_overtime,
      maxCreditableMinutesPerDay: s.max_creditable_minutes_per_day,
    }));

    const rawEvents: RawAttendanceEvent[] = data.raw_events.map((e) => ({
      id: e.id,
      clientEventId: e.client_event_id,
      eventType: e.event_type as EventType,
      captureMethod: e.capture_method as CaptureMethod,
      clientRecordedAt: e.client_recorded_at,
      serverReceivedAt: e.server_received_at,
      capturedLocalDate: e.captured_local_date,
      isOfflineCaptured: e.is_offline_captured,
      syncDriftSeconds: e.sync_drift_seconds,
      anomalyFlags: e.anomaly_flags ?? [],
      notes: e.notes,
    }));

    const adjustments: AttendanceAdjustmentInput[] = data.adjustments.map((a) => ({
      id: a.id,
      businessDate: a.business_date,
      targetEventId: a.target_event_id,
      adjustmentType: a.adjustment_type as AttendanceAdjustmentInput['adjustmentType'],
      effectiveEventType: a.effective_event_type as EventType | null,
      adjustedTimestamp: a.adjusted_timestamp,
      minutesDelta: a.minutes_delta,
      reason: a.reason,
      actorRole: a.actor_role as AttendanceAdjustmentInput['actorRole'],
      createdAt: a.created_at,
    }));

    const approvals: SupervisorApprovalInput[] = data.approvals.map((ap) => ({
      id: ap.id,
      scopeType: ap.scope_type as 'day' | 'week',
      periodStart: ap.period_start,
      periodEnd: ap.period_end,
      decision: ap.decision as 'approved' | 'flagged',
      comment: ap.comment,
      snapshotMinutes: ap.snapshot_minutes,
      createdAt: ap.created_at,
    }));

    const holidays: HolidayInput[] = data.holidays.map((h) => ({
      holidayDate: h.holiday_date,
      name: h.name,
      holidayType: h.holiday_type as HolidayInput['holidayType'],
    }));

    const inOrgMode = isPlacementInOrgMode(p);
    const summary = calculatePlacementAttendance({
      placement: {
        id: p.id,
        organizationId: inOrgMode ? p.organization_id : null,
        requiredHours: Number(p.required_hours),
        startDate: p.start_date,
        expectedEndDate: null,
        timezone: tz,
        linkedToOrgAt: p.linked_to_org_at,
        includePreOrgInApproved: p.include_pre_org_in_approved,
      },
      schedules,
      rawEvents,
      adjustments,
      approvals,
      holidays,
      rangeStart: data.link.period_start,
      rangeEnd: data.link.period_end,
      nowIso: new Date().toISOString(),
    });

    return buildReportModel({
      reportType: 'dtr_csc48',
      headerTitle: `${data.link.label.toUpperCase()} — OJT RECORD`,
      rangeStart: data.link.period_start,
      rangeEnd: data.link.period_end,
      intern: {
        fullName: data.intern.full_name,
        schoolName: data.intern.school_name,
        courseProgram: data.intern.course_program,
        studentIdNumber: null,
      },
      placementMeta: {
        companyName: p.company_name,
        title: p.title,
        department: p.department,
        supervisorName: null,
        supervisorTitle: null,
        isOrganizationMode: inOrgMode,
        timezone: tz,
        requiredHours: Number(p.required_hours),
      },
      summary,
      journalEntries: data.shared_journals.map((j) => ({
        entryDate: j.entry_date,
        tasksPerformed: j.tasks_performed,
        projectsHandled: j.projects_handled ?? [],
        skillsLearned: j.skills_learned ?? [],
        technologiesUsed: j.technologies_used ?? [],
        problemsEncountered: j.problems_encountered,
        solutionsTaken: j.solutions_taken,
        dailyReflections: j.daily_reflections,
        visibility: 'shareable',
      })),
      options: {
        showSchoolInfo: true,
        showStudentId: false,
        showBreakColumns: true,
        showLateUndertime: true,
        showAuditFootnotes: true,
        includePrivateEntries: false,
      },
    });
  }, [data]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
            <BrandMark className="h-7 w-7" />
            OJT Flow Verification
          </Link>
          <div className="flex items-center gap-2">
            {reportModel && (
              <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print / Save PDF
              </Button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-approved-bg)] px-3 py-1 text-xs font-medium text-[var(--status-approved-fg)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Read-Only Record
            </span>
          </div>
        </header>

        {isLoading ? (
          <div className="skeleton-shimmer h-80 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
        ) : error || !reportModel ? (
          <Card>
            <CardContent className="space-y-3 p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-[var(--status-flagged-fg)]" />
              <h1 className="text-base font-semibold">Verification Link Unavailable</h1>
              <p className="text-xs text-[var(--text-secondary)]">
                {error instanceof Error ? error.message : 'This link is invalid, revoked, or expired.'}
              </p>
              <Button variant="secondary" asChild>
                <Link to="/">Go to OJT Flow</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ReportPreviewSheet model={reportModel} />
        )}
      </div>
    </div>
  );
}
