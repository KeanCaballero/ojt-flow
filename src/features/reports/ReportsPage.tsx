import {
  addDaysToDateString,
  buildAttendanceCsv,
  buildReportModel,
  DEFAULT_TIMEZONE,
  toLocalDateString,
  type ReportOptions,
  type ReportType,
} from '@shared/domain';
import { Download, FileSpreadsheet, FileText, Printer, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { usePlacementAttendance } from '@/features/attendance/api';
import { usePlacementJournalEntries } from '@/features/journal/api';
import { usePlacements, useProfile } from '@/features/placements/api';
import { SYSTEM_FALLBACK_TEMPLATES, useReportTemplates } from './api';
import { exportReportToPdf } from './pdf-export';
import { ReportPreviewSheet } from './ReportPreviewSheet';
import { ShareLinksPanel } from './ShareLinksPanel';

const TEMPLATE_SUBTITLES: Record<ReportType, string> = {
  dtr_csc48: 'AM/PM CSC Form 48 format',
  dtr_standard: 'First In / Last Out log',
  weekly_accomplishment: 'Tasks, skills & reflections',
  monthly_summary: 'Monthly totals & breakdown',
};

function getMonthStart(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`;
}

export function ReportsPage() {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { data: placements, isLoading: placementsLoading } = usePlacements();
  const { data: templates = [...SYSTEM_FALLBACK_TEMPLATES] } = useReportTemplates();

  const activePlacement =
    placements?.find((p) => p.is_primary && p.status !== 'archived') ??
    placements?.find((p) => p.status !== 'archived') ??
    null;

  const timezone = activePlacement?.timezone || DEFAULT_TIMEZONE;
  const todayLocalDate = useMemo(
    () => toLocalDateString(new Date().toISOString(), timezone),
    [timezone],
  );

  const [selectedType, setSelectedType] = useState<ReportType>('dtr_csc48');
  const [rangeStart, setRangeStart] = useState<string>(() => getMonthStart(todayLocalDate));
  const [rangeEnd, setRangeEnd] = useState<string>(todayLocalDate);
  const [options, setOptions] = useState<ReportOptions>({
    showSchoolInfo: true,
    showStudentId: true,
    showBreakColumns: true,
    showLateUndertime: true,
    showAuditFootnotes: true,
    includePrivateEntries: true,
  });
  const [exportingPdf, setExportingPdf] = useState(false);

  const { data: attendanceBundle, isLoading: attendanceLoading } = usePlacementAttendance(
    activePlacement,
    { rangeStart, rangeEnd },
  );
  const { data: journalEntries = [] } = usePlacementJournalEntries(activePlacement?.id ?? null);

  const activeTemplate = useMemo(
    () =>
      templates.find((t) => t.report_type === selectedType) ??
      SYSTEM_FALLBACK_TEMPLATES.find((t) => t.report_type === selectedType) ??
      SYSTEM_FALLBACK_TEMPLATES[0]!,
    [templates, selectedType],
  );

  const reportModel = useMemo(() => {
    if (!activePlacement || !attendanceBundle) return null;

    const fullName =
      profile?.full_name ||
      (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ||
      user?.email ||
      'Intern';

    return buildReportModel({
      reportType: selectedType,
      headerTitle: activeTemplate.headerTitle,
      rangeStart,
      rangeEnd,
      intern: {
        fullName,
        schoolName: profile?.school_name ?? null,
        courseProgram: profile?.course_program ?? null,
        studentIdNumber: profile?.student_id_number ?? null,
      },
      placementMeta: {
        companyName: activePlacement.company_name,
        title: activePlacement.title,
        department: activePlacement.department,
        supervisorName: activePlacement.supervisor_name,
        supervisorTitle: activePlacement.supervisor_title,
        isOrganizationMode: activePlacement.organization_id !== null,
        timezone,
        requiredHours: Number(activePlacement.required_hours),
      },
      summary: attendanceBundle.summary,
      journalEntries: journalEntries.map((e) => ({
        entryDate: e.entry_date,
        tasksPerformed: e.tasks_performed,
        projectsHandled: e.projects_handled ?? [],
        skillsLearned: e.skills_learned ?? [],
        technologiesUsed: e.technologies_used ?? [],
        problemsEncountered: e.problems_encountered,
        solutionsTaken: e.solutions_taken,
        dailyReflections: e.daily_reflections,
        visibility: (e.visibility as 'private' | 'shareable') || 'private',
      })),
      options,
    });
  }, [
    activePlacement,
    attendanceBundle,
    profile,
    user,
    selectedType,
    activeTemplate,
    rangeStart,
    rangeEnd,
    timezone,
    journalEntries,
    options,
  ]);

  const handleDownloadPdf = async () => {
    if (!reportModel) return;
    setExportingPdf(true);
    try {
      await exportReportToPdf(reportModel);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!reportModel) return;
    const csv = buildAttendanceCsv(reportModel);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ojt-flow_${reportModel.reportType}_${rangeStart}_to_${rangeEnd}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (placementsLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-56 rounded-[10px] bg-[var(--bg-subtle)]" />
        <div className="h-64 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  if (!activePlacement) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
          <h1 className="text-lg font-semibold">No active placement yet</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Set up an OJT placement first to generate Philippine CSC Form 48 DTRs and reports.
          </p>
          <Button asChild>
            <Link to="/onboarding">Set up placement</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Export Actions (hidden on print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Reports &amp; PH DTR</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Live A4 preview, vector PDF, Excel-safe CSV, and clean browser print.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleDownloadCsv}
            disabled={!reportModel}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
            disabled={!reportModel}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleDownloadPdf()}
            disabled={!reportModel || exportingPdf}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exportingPdf ? 'Building PDF…' : 'Download PDF'}
          </Button>
        </div>
      </div>

      {/* Controls Card (hidden on print) */}
      <Card className="no-print">
        <CardContent className="space-y-4 p-5">
          {/* Template Selector */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Report template</p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {SYSTEM_FALLBACK_TEMPLATES.map((tpl) => {
                const active = selectedType === tpl.report_type;
                return (
                  <button
                    key={tpl.report_type}
                    type="button"
                    onClick={() => setSelectedType(tpl.report_type)}
                    className={`pressable flex items-start gap-2.5 rounded-[12px] border p-3.5 text-left text-xs transition-colors ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)]/70 text-[var(--text-primary)] shadow-[0_1px_3px_rgba(15,118,110,0.08)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]/40'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] ${
                        active
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <span className="block font-semibold leading-snug text-[var(--text-primary)]">
                        {tpl.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--text-secondary)]">
                        {TEMPLATE_SUBTITLES[tpl.report_type]}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date Range + Quick Presets */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label htmlFor="rep-start" className="block text-xs font-medium text-[var(--text-secondary)]">
                  From
                </label>
                <input
                  id="rep-start"
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="tabular-nums h-10 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition-[border-color,box-shadow] focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="rep-end" className="block text-xs font-medium text-[var(--text-secondary)]">
                  To
                </label>
                <input
                  id="rep-end"
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="tabular-nums h-10 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition-[border-color,box-shadow] focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setRangeStart(addDaysToDateString(todayLocalDate, -6));
                  setRangeEnd(todayLocalDate);
                }}
              >
                Last 7 days
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setRangeStart(getMonthStart(todayLocalDate));
                  setRangeEnd(todayLocalDate);
                }}
              >
                This month
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setRangeStart(activePlacement.start_date);
                  setRangeEnd(todayLocalDate);
                }}
              >
                Full placement
              </Button>
            </div>
          </div>

          {/* Toggle Options */}
          <div className="flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3.5 text-xs">
            {(
              [
                ['showSchoolInfo', 'School & Program'],
                ['showStudentId', 'Student ID'],
                ['showBreakColumns', 'Break column'],
                ['showLateUndertime', 'Late / Undertime'],
                ['showAuditFootnotes', 'Audit footnotes'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className={`pressable inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition-colors ${
                  options[key]
                    ? 'border-[var(--accent-primary)]/40 bg-[var(--status-self-bg)]/50 text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                />
                <span>{label}</span>
              </label>
            ))}

            {selectedType === 'weekly_accomplishment' && (
              <label className="pressable inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/40 bg-[var(--status-self-bg)]/50 px-3 py-1.5 font-medium text-[var(--status-self-fg)]">
                <input
                  type="checkbox"
                  checked={options.includePrivateEntries}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, includePrivateEntries: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                />
                <span>Include Private entries (for my own submission)</span>
              </label>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Live A4 Preview Sheet (Desk-Tray Stage) */}
      {attendanceLoading || !reportModel ? (
        <div className="skeleton-shimmer h-80 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      ) : (
        <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-3 sm:p-6 print:border-0 print:bg-transparent print:p-0">
          <div className="no-print mb-3 flex items-center justify-between px-1 text-[11px] font-medium text-[var(--text-secondary)]">
            <span>Live A4 Document Preview</span>
            <span className="tabular-nums">
              {rangeStart} → {rangeEnd}
            </span>
          </div>
          <div key={selectedType} className="animate-panel-in">
            <ReportPreviewSheet model={reportModel} />
          </div>
        </div>
      )}

      {/* M9 Read-Only Verification Share Links */}
      <ShareLinksPanel
        placementId={activePlacement.id}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
      />
    </div>
  );
}
