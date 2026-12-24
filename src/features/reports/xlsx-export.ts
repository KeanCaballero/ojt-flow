import type { ReportModel } from '@shared/domain';

function safeExcelCell(value: string | number | null | undefined): string | number {
  if (typeof value === 'number') return value;
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Lazy-loaded multi-sheet Excel (.xlsx) workbook exporter.
 * Dynamically imports SheetJS only on user click (0 KB initial bundle impact).
 */
export async function exportReportToXlsx(model: ReportModel): Promise<void> {
  const XLSX = await import('xlsx');

  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows = [
    ['OJT Flow — Internship Report Summary', ''],
    ['Document Title', safeExcelCell(model.headerTitle)],
    ['Report Type', safeExcelCell(model.reportType)],
    ['Reporting Period', `${model.rangeStart} to ${model.rangeEnd}`],
    ['', ''],
    ['Intern Name', safeExcelCell(model.intern.fullName)],
    ['School / University', safeExcelCell(model.intern.schoolName ?? '—')],
    ['Course / Program', safeExcelCell(model.intern.courseProgram ?? '—')],
    ['Student ID', safeExcelCell(model.intern.studentIdNumber ?? '—')],
    ['', ''],
    ['Host Company', safeExcelCell(model.placementMeta.companyName)],
    ['Role / Title', safeExcelCell(model.placementMeta.title)],
    ['Department', safeExcelCell(model.placementMeta.department ?? '—')],
    ['Supervisor', safeExcelCell(model.placementMeta.supervisorName ?? '—')],
    ['Required OJT Hours', model.placementMeta.requiredHours],
    ['Days Worked in Period', model.totals.daysWorked],
    ['Period Credited Hours', Number((model.totals.totalCreditedMinutes / 60).toFixed(2))],
    ['Total Late (min)', model.totals.totalLateMinutes],
    ['Total Undertime (min)', model.totals.totalUndertimeMinutes],
    ['Provenance', safeExcelCell(model.provenanceLabel)],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  // Sheet 2: Daily Time Record
  const dtrHeader = [
    'Date',
    'AM In',
    'AM Out',
    'PM In',
    'PM Out',
    'Break (min)',
    'Late (min)',
    'Undertime (min)',
    'Credited (hrs)',
    'Status',
    'Notes',
  ];
  const dtrBody = model.dtrRows.map((r) => [
    safeExcelCell(r.businessDate),
    safeExcelCell(r.amIn),
    safeExcelCell(r.amOut),
    safeExcelCell(r.pmIn),
    safeExcelCell(r.pmOut),
    r.breakMinutes,
    r.lateMinutes,
    r.undertimeMinutes,
    Number((r.creditedMinutes / 60).toFixed(2)),
    safeExcelCell(r.status),
    safeExcelCell(r.notes),
  ]);
  const dtrSheet = XLSX.utils.aoa_to_sheet([dtrHeader, ...dtrBody]);
  dtrSheet['!cols'] = [
    { wch: 13 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 12 },
    { wch: 11 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, dtrSheet, 'Daily Time Record');

  // Sheet 3: Accomplishment Journal
  const journalHeader = [
    'Date',
    'Tasks Performed',
    'Projects Handled',
    'Skills Learned',
    'Technologies Used',
    'Reflections',
    'Visibility',
  ];
  const journalBody = model.journalRows.map((j) => [
    safeExcelCell(j.entryDate),
    safeExcelCell(j.tasksPerformed),
    safeExcelCell(j.projectsHandled.join(', ')),
    safeExcelCell(j.skillsLearned.join(', ')),
    safeExcelCell(j.technologiesUsed.join(', ')),
    safeExcelCell(j.dailyReflections ?? ''),
    safeExcelCell(j.visibility),
  ]);
  const journalSheet = XLSX.utils.aoa_to_sheet([journalHeader, ...journalBody]);
  journalSheet['!cols'] = [
    { wch: 13 },
    { wch: 44 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 36 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, journalSheet, 'Accomplishment Journal');

  const filename = `ojt-flow_${model.reportType}_${model.rangeStart}_to_${model.rangeEnd}.xlsx`;
  XLSX.writeFile(wb, filename);
}
