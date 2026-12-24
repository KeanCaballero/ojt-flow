import { formatMinutesShort, type ReportModel } from '@shared/domain';

/**
 * Lazily imports jsPDF + jspdf-autotable ONLY when the user clicks "Download PDF",
 * keeping initial bundle size (< 220 KB gzipped) and /app/reports route load ultra-fast.
 */
export async function exportReportToPdf(model: ReportModel): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 16;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(model.headerTitle, pageWidth / 2, y, { align: 'center' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Period: ${model.rangeStart} to ${model.rangeEnd}  •  Timezone: ${model.placementMeta.timezone}`,
    pageWidth / 2,
    y,
    { align: 'center' },
  );
  y += 5;

  // Provenance Notice (Q3)
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.text(model.provenanceLabel, pageWidth / 2, y, { align: 'center' });
  y += 7;

  // Intern & Placement Metadata Grid
  doc.setTextColor(25, 25, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  const leftMeta = [
    `Intern: ${model.intern.fullName}`,
    ...(model.options.showSchoolInfo && model.intern.schoolName
      ? [`School: ${model.intern.schoolName}`]
      : []),
    ...(model.options.showSchoolInfo && model.intern.courseProgram
      ? [`Program: ${model.intern.courseProgram}`]
      : []),
    ...(model.options.showStudentId && model.intern.studentIdNumber
      ? [`Student ID: ${model.intern.studentIdNumber}`]
      : []),
  ];

  const rightMeta = [
    `Host Company: ${model.placementMeta.companyName}`,
    `Role: ${model.placementMeta.title}`,
    ...(model.placementMeta.department ? [`Department: ${model.placementMeta.department}`] : []),
    `Required Hours: ${model.placementMeta.requiredHours} hrs`,
  ];

  const metaRows = Math.max(leftMeta.length, rightMeta.length);
  for (let i = 0; i < metaRows; i++) {
    if (leftMeta[i]) doc.text(leftMeta[i]!, 14, y);
    if (rightMeta[i]) doc.text(rightMeta[i]!, pageWidth / 2 + 4, y);
    y += 5;
  }
  y += 3;

  // Body Table
  if (model.reportType === 'weekly_accomplishment') {
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Tasks Performed', 'Skills / Tech', 'Problems & Solutions']],
      body:
        model.journalRows.length > 0
          ? model.journalRows.map((row) => [
              row.entryDate,
              row.tasksPerformed || '—',
              [...row.skillsLearned, ...row.technologiesUsed].join(', ') || '—',
              [row.problemsEncountered, row.solutionsTaken].filter(Boolean).join(' / ') || '—',
            ])
          : [['—', 'No journal entries found for this period.', '—', '—']],
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [15, 118, 110], textColor: 255 },
      margin: { left: 14, right: 14 },
    });
  } else {
    const headCols =
      model.reportType === 'dtr_csc48'
        ? [
            'Date',
            'Day',
            'AM In',
            'AM Out',
            'PM In',
            'PM Out',
            ...(model.options.showBreakColumns ? ['Break'] : []),
            'Credited',
            ...(model.options.showLateUndertime ? ['Late/UT'] : []),
            'Status',
          ]
        : [
            'Date',
            'Day',
            'Sessions',
            ...(model.options.showBreakColumns ? ['Break'] : []),
            'Credited',
            ...(model.options.showLateUndertime ? ['Late/UT'] : []),
            'Status',
          ];

    const bodyRows = model.dtrRows.map((r) => {
      const pmOutPdf =
        r.sessionCount > 2
          ? `${r.pmOut}\n(${r.sessionCount} sessions: ${r.sessionsDetail.join(', ')})`
          : r.hasOpenSession && r.pmOut !== 'Active'
            ? `${r.pmOut}\n(${r.sessionsDetail[r.sessionsDetail.length - 1]})`
            : r.pmOut;

      const base =
        model.reportType === 'dtr_csc48'
          ? [r.businessDate, r.weekdayShort, r.amIn, r.amOut, r.pmIn, pmOutPdf]
          : [
              r.businessDate,
              r.weekdayShort,
              r.sessionsDetail.length > 0 ? r.sessionsDetail.join('\n') : '—',
            ];
      if (model.options.showBreakColumns) base.push(`${r.breakMinutes}m`);
      base.push(formatMinutesShort(r.creditedMinutes));
      if (model.options.showLateUndertime) {
        base.push(`${r.lateMinutes}m / ${r.undertimeMinutes}m`);
      }
      const statusText = r.contextLabel
        ? `${r.status.replace('_', ' ')}\n(${r.contextLabel})`
        : r.status.replace('_', ' ');
      base.push(statusText);
      return base;
    });

    autoTable(doc, {
      startY: y,
      head: [headCols],
      body: bodyRows.length > 0 ? bodyRows : [['—', 'No records in period']],
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [15, 118, 110], textColor: 255 },
      margin: { left: 14, right: 14 },
    });
  }

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 20;
  y = finalY + 8;

  // Totals Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Total Credited Hours: ${formatMinutesShort(model.totals.totalCreditedMinutes)} (${(
      model.totals.totalCreditedMinutes / 60
    ).toFixed(2)} hrs across ${model.totals.daysWorked} day${model.totals.daysWorked === 1 ? '' : 's'})`,
    14,
    y,
  );
  y += 5;

  if (model.placementMeta.isOrganizationMode) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `Approved: ${formatMinutesShort(model.totals.approvedMinutes)}  •  Pending Review: ${formatMinutesShort(
        model.totals.pendingReviewMinutes,
      )}  •  Flagged: ${formatMinutesShort(model.totals.flaggedMinutes)}`,
      14,
      y,
    );
    y += 5;
  }

  // Audit Footnotes
  if (model.options.showAuditFootnotes && model.auditFootnotes.length > 0) {
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Audit Footnotes (Self-Adjustments / Corrections):', 14, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    for (const note of model.auditFootnotes.slice(0, 8)) {
      doc.text(`• ${note}`, 16, y);
      y += 4;
    }
  }

  // Signature Blocks
  y = Math.max(y + 14, 248);
  if (y > 272) {
    doc.addPage();
    y = 30;
  }

  doc.setDrawColor(120, 120, 120);
  doc.line(14, y, 88, y);
  doc.line(pageWidth - 88, y, pageWidth - 14, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(model.intern.fullName, 51, y + 4.5, { align: 'center' });
  doc.text(model.placementMeta.supervisorName || 'Immediate Supervisor', pageWidth - 51, y + 4.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  doc.text('Certified Correct (Intern)', 51, y + 9, { align: 'center' });
  doc.text(
    model.placementMeta.supervisorTitle || 'Verified By (Immediate Supervisor)',
    pageWidth - 51,
    y + 9,
    { align: 'center' },
  );

  const safeSlug = model.reportType.replace(/[^a-z0-9_]/gi, '_');
  doc.save(`ojt-flow_${safeSlug}_${model.rangeStart}_to_${model.rangeEnd}.pdf`);
}
