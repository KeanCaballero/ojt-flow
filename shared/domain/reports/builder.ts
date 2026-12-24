import { formatMinutesShort } from '../schedule/planned';
import { formatLocalTimeShort } from '../time/manila';
import type { DaySummary } from '../attendance';
import type { BuildReportInput, DtrTableRow, ReportModel, ReportTotals } from './types';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function getWeekdayShort(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00Z`);
  return WEEKDAY_SHORT[dt.getUTCDay()] ?? '';
}

function mapDayToDtrRow(day: DaySummary, timezone: string): DtrTableRow {
  const sessions = day.sessions;
  const firstSession = sessions[0] ?? null;
  const secondSession = sessions[1] ?? null;
  const lastSession = sessions[sessions.length - 1] ?? null;

  const fmt = (iso: string | null | undefined, nextDay = false) => {
    if (!iso) return '—';
    const base = formatLocalTimeShort(iso, timezone);
    return nextDay ? `${base} (+1d)` : base;
  };

  let amIn = '—';
  let amOut = '—';
  let pmIn = '—';
  let pmOut = '—';

  if (firstSession && secondSession) {
    // Explicit multi-session (e.g., 08:00-12:00 & 13:00-17:00)
    amIn = fmt(firstSession.timeIn.effectiveTimestamp);
    amOut = fmt(firstSession.timeOut?.effectiveTimestamp, firstSession.timeOutNextDay);
    pmIn = fmt(secondSession.timeIn.effectiveTimestamp);
    pmOut = fmt(lastSession?.timeOut?.effectiveTimestamp, Boolean(lastSession?.timeOutNextDay));
  } else if (firstSession) {
    const firstBreak = firstSession.breaks[0] ?? null;
    amIn = fmt(firstSession.timeIn.effectiveTimestamp);
    if (firstBreak) {
      amOut = fmt(firstBreak.breakIn.effectiveTimestamp);
      pmIn = fmt(firstBreak.breakOut?.effectiveTimestamp);
      pmOut = fmt(firstSession.timeOut?.effectiveTimestamp, firstSession.timeOutNextDay);
    } else {
      pmOut = fmt(firstSession.timeOut?.effectiveTimestamp, firstSession.timeOutNextDay);
    }
  }

  const firstIn = fmt(firstSession?.timeIn.effectiveTimestamp);
  const lastOut = fmt(lastSession?.timeOut?.effectiveTimestamp, Boolean(lastSession?.timeOutNextDay));

  const notesParts: string[] = [];
  if (day.isHoliday && day.holidayName) {
    notesParts.push(`Holiday: ${day.holidayName}`);
  }
  if (day.adjustments.length > 0) {
    notesParts.push(`Adjusted (${day.adjustments.length})`);
  }
  if (day.approvalInvalidated) {
    notesParts.push('Re-approval needed');
  }
  if (day.dayStatus === 'incomplete') {
    notesParts.push('Incomplete shift');
  } else if (day.dayStatus === 'needs_resolution') {
    notesParts.push('Needs resolution');
  }

  return {
    businessDate: day.businessDate,
    weekdayShort: getWeekdayShort(day.businessDate),
    amIn,
    amOut,
    pmIn,
    pmOut,
    firstIn,
    lastOut,
    breakMinutes: day.deductedBreakMinutes,
    creditedMinutes: day.creditableMinutes,
    lateMinutes: day.lateMinutes,
    undertimeMinutes: day.undertimeMinutes,
    status: day.dayStatus,
    verificationBucket: day.verificationBucket,
    isAdjusted: day.adjustments.length > 0,
    notes: notesParts.join(' • '),
  };
}

export function buildReportModel(input: BuildReportInput): ReportModel {
  const daysInRange = input.summary.days
    .filter((d) => d.businessDate >= input.rangeStart && d.businessDate <= input.rangeEnd)
    .sort((a, b) => a.businessDate.localeCompare(b.businessDate));

  const dtrRows = daysInRange.map((d) => mapDayToDtrRow(d, input.placementMeta.timezone));

  const totals: ReportTotals = {
    daysWorked: 0,
    totalCreditedMinutes: 0,
    totalLateMinutes: 0,
    totalUndertimeMinutes: 0,
    selfLoggedMinutes: 0,
    preOrgSelfLoggedMinutes: 0,
    approvedMinutes: 0,
    pendingReviewMinutes: 0,
    flaggedMinutes: 0,
  };

  const auditFootnotes: string[] = [];

  for (const day of daysInRange) {
    totals.totalLateMinutes += day.lateMinutes;
    totals.totalUndertimeMinutes += day.undertimeMinutes;
    if (day.creditableMinutes > 0) {
      totals.daysWorked += 1;
      totals.totalCreditedMinutes += day.creditableMinutes;
      switch (day.verificationBucket) {
        case 'self_logged':
          totals.selfLoggedMinutes += day.creditableMinutes;
          break;
        case 'pre_org_self_logged':
          totals.preOrgSelfLoggedMinutes += day.creditableMinutes;
          break;
        case 'approved':
          totals.approvedMinutes += day.creditableMinutes;
          break;
        case 'pending_review':
          totals.pendingReviewMinutes += day.creditableMinutes;
          break;
        case 'flagged':
          totals.flaggedMinutes += day.creditableMinutes;
          break;
      }
    }

    if (input.options.showAuditFootnotes && day.adjustments.length > 0) {
      for (const adj of day.adjustments) {
        auditFootnotes.push(
          `${day.businessDate} (${adj.actorRole.replace('_', ' ')} — ${adj.adjustmentType.replace(
            /_/g,
            ' ',
          )}): ${adj.reason}`,
        );
      }
    }
  }

  const journalRows = input.journalEntries
    .filter((e) => e.entryDate >= input.rangeStart && e.entryDate <= input.rangeEnd)
    .filter((e) => (input.options.includePrivateEntries ? true : e.visibility === 'shareable'))
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate));

  const provenanceLabel = input.placementMeta.isOrganizationMode
    ? 'Organization-Tracked Record — Approved, Pending Review, and Flagged hours are separated below.'
    : 'Self-Logged Intern Record (Unverified by Organization)';

  return {
    reportType: input.reportType,
    headerTitle: input.headerTitle,
    rangeStart: input.rangeStart,
    rangeEnd: input.rangeEnd,
    intern: input.intern,
    placementMeta: input.placementMeta,
    options: input.options,
    provenanceLabel,
    dtrRows,
    journalRows,
    totals,
    auditFootnotes,
    customFooterNote: input.customFooterNote ?? '',
  };
}

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;

/**
 * RFC 4180 CSV escaping with OWASP spreadsheet formula-injection neutralization.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_TRIGGER_REGEX.test(str) ? `'${str}` : str;
  const needsQuotes = /[",\n\r]/.test(safe) || safe !== str;
  if (!needsQuotes) {
    return safe;
  }
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildAttendanceCsv(model: ReportModel): string {
  const lines: string[] = [];

  if (model.reportType === 'weekly_accomplishment') {
    lines.push(
      [
        'Date',
        'Visibility',
        'Tasks Performed',
        'Projects Handled',
        'Skills Learned',
        'Technologies Used',
        'Problems Encountered',
        'Solutions Taken',
        'Daily Reflections',
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );

    for (const row of model.journalRows) {
      lines.push(
        [
          row.entryDate,
          row.visibility,
          row.tasksPerformed,
          row.projectsHandled.join('; '),
          row.skillsLearned.join('; '),
          row.technologiesUsed.join('; '),
          row.problemsEncountered,
          row.solutionsTaken,
          row.dailyReflections,
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }
  } else {
    lines.push(
      [
        'Date',
        'Day',
        'AM In',
        'AM Out',
        'PM In',
        'PM Out',
        'Break (min)',
        'Credited',
        'Credited (min)',
        'Late (min)',
        'Undertime (min)',
        'Status',
        'Verification',
        'Notes',
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );

    for (const row of model.dtrRows) {
      lines.push(
        [
          row.businessDate,
          row.weekdayShort,
          row.amIn,
          row.amOut,
          row.pmIn,
          row.pmOut,
          row.breakMinutes,
          formatMinutesShort(row.creditedMinutes),
          row.creditedMinutes,
          row.lateMinutes,
          row.undertimeMinutes,
          row.status,
          row.verificationBucket,
          row.notes,
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }
  }

  // UTF-8 BOM for clean Excel compatibility
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
