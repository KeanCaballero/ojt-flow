import {
  addDaysToDateString,
  buildAttendanceCsv,
  buildReportModel,
  DEFAULT_TIMEZONE,
  isPlacementInOrgMode,
  toLocalDateString,
  type ReportOptions,
  type ReportType,
} from '@shared/domain';
import {
  BarChart3,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Table2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { usePlacementAttendance } from '@/features/attendance/api';
import { usePlacementJournalEntries } from '@/features/journal/api';
import { usePlacements, useProfile } from '@/features/placements/api';
import { cn } from '@/lib/cn';
import { SYSTEM_FALLBACK_TEMPLATES, useReportTemplates } from './api';
import { CustomTemplateBuilder, type CustomDtrTemplate } from './CustomTemplateBuilder';
import { InternshipAnalyticsView } from './InternshipAnalyticsView';
import { exportReportToPdf } from './pdf-export';
import { ReportPreviewSheet } from './ReportPreviewSheet';
import { ShareLinksPanel } from './ShareLinksPanel';
import { exportReportToXlsx } from './xlsx-export';

const TEMPLATE_SUBTITLES: Record<ReportType, string> = {
  dtr_csc48: 'AM/PM CSC Form 48 format',
  dtr_standard: 'Every shift session listed',
  weekly_accomplishment: 'Tasks, skills & reflections',
  monthly_summary: 'Monthly totals & sessions',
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

  const [searchParams] = useSearchParams();
  const [pageView, setPageView] = useState<'reports' | 'analytics'>(() =>
    searchParams.get('view') === 'analytics' ? 'analytics' : 'reports',
  );

  useEffect(() => {
    const v = searchParams.get('view');
    if (v === 'reports' || v === 'analytics') {
      setPageView(v);
    }
  }, [searchParams]);
  const [selectedType, setSelectedType] = useState<ReportType>('dtr_csc48');
  const [activeCustomTemplate, setActiveCustomTemplate] = useState<CustomDtrTemplate | null>(null);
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
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [showColumnOptions, setShowColumnOptions] = useState(false);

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
      headerTitle: activeCustomTemplate?.headerTitle || activeTemplate.headerTitle,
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
        isOrganizationMode: isPlacementInOrgMode(activePlacement),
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
    activeCustomTemplate,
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

  const handleDownloadXlsx = async () => {
    if (!reportModel) return;
    setExportingXlsx(true);
    try {
      await exportReportToXlsx(reportModel);
      toast.success('Multi-sheet Excel workbook (.xlsx) downloaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export Excel workbook.');
    } finally {
      setExportingXlsx(false);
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
      {/* Header + View Switcher + Export Actions (hidden on print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Reports &amp; Insights</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Export CSC Form 48 PDFs, Excel workbooks, custom templates, or inspect internship
            analytics.
          </p>
        </div>

        {/* Sliding View Switcher: DTR & Exports vs Analytics */}
        <div
          role="tablist"
          aria-label="Reports view switcher"
          className="relative grid w-full grid-cols-2 rounded-[11px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 sm:w-[270px]"
        >
          <div
            aria-hidden="true"
            className="tab-indicator pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/2)] rounded-[8px] bg-[var(--accent-primary)] shadow-[var(--shadow-primary-btn)]"
            style={{ transform: `translateX(${pageView === 'reports' ? 0 : 100}%)` }}
          />
          <button
            type="button"
            role="tab"
            aria-selected={pageView === 'reports'}
            onClick={() => setPageView('reports')}
            className={cn(
              'pressable relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[8px] text-xs font-semibold transition-colors',
              pageView === 'reports'
                ? 'text-[var(--accent-primary-fg)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            DTR &amp; Exports
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pageView === 'analytics'}
            onClick={() => setPageView('analytics')}
            className={cn(
              'pressable relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[8px] text-xs font-semibold transition-colors',
              pageView === 'analytics'
                ? 'text-[var(--accent-primary-fg)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            Analytics
          </button>
        </div>
      </div>

      {pageView === 'analytics' ? (
        <InternshipAnalyticsView
          days={attendanceBundle?.summary.days ?? []}
          journalEntries={journalEntries.map((e) => ({
            entryDate: e.entry_date,
            skillsLearned: e.skills_learned ?? [],
            technologiesUsed: e.technologies_used ?? [],
          }))}
          requiredHours={Number(activePlacement.required_hours)}
        />
      ) : (
        <>
          {/* Export Action Strip */}
          <div className="no-print grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDownloadCsv}
              disabled={!reportModel}
              className="min-h-10"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              CSV
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleDownloadXlsx()}
              disabled={!reportModel || exportingXlsx}
              className="min-h-10"
            >
              {exportingXlsx ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Table2 className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              )}
              {exportingXlsx ? 'Excel…' : 'Excel (.xlsx)'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => window.print()}
              disabled={!reportModel}
              className="min-h-10"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleDownloadPdf()}
              disabled={!reportModel || exportingPdf}
              className="min-h-10"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">{exportingPdf ? 'PDF…' : 'PDF'}</span>
              <span className="hidden sm:inline">
                {exportingPdf ? 'Building PDF…' : 'Download PDF'}
              </span>
            </Button>
          </div>

      {/* Controls Card (hidden on print) */}
      <Card className="no-print">
        <CardContent className="space-y-4 p-4 sm:p-5">
          {/* Template Selector (Horizontal snap-swipe tray on mobile, grid on sm+) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Report template</p>
              <span className="text-[11px] text-[var(--text-muted)] sm:hidden">Swipe templates →</span>
            </div>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
              {SYSTEM_FALLBACK_TEMPLATES.map((tpl) => {
                const active = selectedType === tpl.report_type;
                return (
                  <button
                    key={tpl.report_type}
                    type="button"
                    onClick={() => setSelectedType(tpl.report_type)}
                    className={`pressable flex w-[235px] shrink-0 snap-start items-start gap-2.5 rounded-[12px] border p-3.5 text-left text-xs transition-colors sm:w-auto ${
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
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-end sm:gap-3">
              <div className="space-y-1">
                <label htmlFor="rep-start" className="block text-xs font-medium text-[var(--text-secondary)]">
                  From
                </label>
                <input
                  id="rep-start"
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="tabular-nums h-11 w-full rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-sm font-medium text-[var(--text-primary)] transition-[border-color,box-shadow] focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none sm:h-10 sm:w-auto sm:px-3 sm:text-xs"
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
                  className="tabular-nums h-11 w-full rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-sm font-medium text-[var(--text-primary)] transition-[border-color,box-shadow] focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none sm:h-10 sm:w-auto sm:px-3 sm:text-xs"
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

          {/* Collapsible Column Options (keeps Reports clean & 1-tap on phones) */}
          <div className="border-t border-[var(--border-hairline)] pt-3">
            <button
              type="button"
              onClick={() => setShowColumnOptions((v) => !v)}
              aria-expanded={showColumnOptions}
              className="pressable flex min-h-9 w-full items-center justify-between rounded-[9px] px-1 text-left text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                Customize DTR columns (
                {
                  [
                    options.showSchoolInfo,
                    options.showStudentId,
                    options.showBreakColumns,
                    options.showLateUndertime,
                    options.showAuditFootnotes,
                  ].filter(Boolean).length
                }{' '}
                active)
              </span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 ${
                  showColumnOptions ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {showColumnOptions && (
              <div className="animate-panel-in mt-2.5 flex flex-wrap gap-2 text-xs">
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
                        setOptions((prev) => ({
                          ...prev,
                          includePrivateEntries: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                    />
                    <span>Include Private entries (for my own submission)</span>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* M13 Custom DTR Template Builder */}
          <CustomTemplateBuilder
            userId={user?.id}
            currentReportType={selectedType}
            currentHeaderTitle={activeCustomTemplate?.headerTitle || activeTemplate.headerTitle}
            currentOptions={options}
            activeCustomId={activeCustomTemplate?.id ?? null}
            onApply={(tpl) => {
              setActiveCustomTemplate(tpl);
              if (tpl) {
                setSelectedType(tpl.reportType);
                setOptions(tpl.options);
              }
            }}
          />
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
        </>
      )}
    </div>
  );
}
