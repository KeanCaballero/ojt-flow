import { formatMinutesShort, type ReportModel } from '@shared/domain';

export interface ReportPreviewSheetProps {
  model: ReportModel;
}

export function ReportPreviewSheet({ model }: ReportPreviewSheetProps) {
  return (
    <section
      aria-label="Printable report preview"
      className="print-sheet mx-auto w-full rounded-[14px] border border-[var(--border-hairline)] bg-white p-6 text-slate-900 shadow-sm sm:p-8"
    >
      {/* Document Header */}
      <div className="border-b border-slate-200 pb-4 text-center">
        <h2 className="text-lg font-bold tracking-tight text-slate-900">{model.headerTitle}</h2>
        <p className="tabular-nums mt-1 text-xs text-slate-600">
          Period: {model.rangeStart} to {model.rangeEnd} • Timezone: {model.placementMeta.timezone}
        </p>
        <p className="mt-1.5 inline-block rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-medium text-slate-700">
          {model.provenanceLabel}
        </p>
      </div>

      {/* Metadata Grid */}
      <div className="mt-4 grid gap-3 border-b border-slate-200 pb-4 text-xs sm:grid-cols-2">
        <div className="space-y-1">
          <p>
            <span className="font-semibold text-slate-600">Intern:</span> {model.intern.fullName}
          </p>
          {model.options.showSchoolInfo && model.intern.schoolName && (
            <p>
              <span className="font-semibold text-slate-600">School:</span>{' '}
              {model.intern.schoolName}
            </p>
          )}
          {model.options.showSchoolInfo && model.intern.courseProgram && (
            <p>
              <span className="font-semibold text-slate-600">Program:</span>{' '}
              {model.intern.courseProgram}
            </p>
          )}
          {model.options.showStudentId && model.intern.studentIdNumber && (
            <p className="tabular-nums">
              <span className="font-semibold text-slate-600">Student ID:</span>{' '}
              {model.intern.studentIdNumber}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <p>
            <span className="font-semibold text-slate-600">Host Company:</span>{' '}
            {model.placementMeta.companyName}
          </p>
          <p>
            <span className="font-semibold text-slate-600">Role:</span> {model.placementMeta.title}
            {model.placementMeta.department ? ` (${model.placementMeta.department})` : ''}
          </p>
          <p className="tabular-nums">
            <span className="font-semibold text-slate-600">Required Hours:</span>{' '}
            {model.placementMeta.requiredHours} hrs
          </p>
        </div>
      </div>

      {/* Main Content Table */}
      <div className="mt-4 overflow-x-auto">
        {model.reportType === 'weekly_accomplishment' ? (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-teal-700 text-white">
                <th className="px-2.5 py-2 font-semibold">Date</th>
                <th className="px-2.5 py-2 font-semibold">Tasks Performed</th>
                <th className="px-2.5 py-2 font-semibold">Skills &amp; Tech</th>
                <th className="px-2.5 py-2 font-semibold">Problems &amp; Solutions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {model.journalRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                    No journal entries found for this date range.
                  </td>
                </tr>
              ) : (
                model.journalRows.map((row) => (
                  <tr key={row.entryDate} className="align-top">
                    <td className="tabular-nums whitespace-nowrap px-2.5 py-2 font-medium">
                      {row.entryDate}
                    </td>
                    <td className="px-2.5 py-2">{row.tasksPerformed || '—'}</td>
                    <td className="px-2.5 py-2">
                      {[...row.skillsLearned, ...row.technologiesUsed].join(', ') || '—'}
                    </td>
                    <td className="px-2.5 py-2">
                      {[row.problemsEncountered, row.solutionsTaken].filter(Boolean).join(' / ') ||
                        '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-teal-700 text-white">
                <th className="px-2 py-2 font-semibold">Date</th>
                <th className="px-2 py-2 font-semibold">Day</th>
                {model.reportType === 'dtr_csc48' ? (
                  <>
                    <th className="px-2 py-2 font-semibold">AM In</th>
                    <th className="px-2 py-2 font-semibold">AM Out</th>
                    <th className="px-2 py-2 font-semibold">PM In</th>
                    <th className="px-2 py-2 font-semibold">PM Out</th>
                  </>
                ) : (
                  <th className="px-2 py-2 font-semibold">Sessions</th>
                )}
                {model.options.showBreakColumns && <th className="px-2 py-2 font-semibold">Break</th>}
                <th className="px-2 py-2 font-semibold">Credited</th>
                {model.options.showLateUndertime && (
                  <th className="px-2 py-2 font-semibold">Late / UT</th>
                )}
                <th className="px-2 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {model.dtrRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-slate-500">
                    No attendance records found for this date range.
                  </td>
                </tr>
              ) : (
                model.dtrRows.map((row) => (
                  <tr key={row.businessDate} className="tabular-nums align-top">
                    <td className="whitespace-nowrap px-2 py-1.5 font-medium">{row.businessDate}</td>
                    <td className="px-2 py-1.5 text-slate-600">{row.weekdayShort}</td>
                    {model.reportType === 'dtr_csc48' ? (
                      <>
                        <td className="whitespace-nowrap px-2 py-1.5">{row.amIn}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{row.amOut}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{row.pmIn}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">
                          <span>{row.pmOut}</span>
                          {(row.sessionCount > 2 || row.hasOpenSession) && (
                            <span className="mt-0.5 block whitespace-normal text-[10px] leading-snug text-teal-700">
                              {row.sessionCount > 2
                                ? `${row.sessionCount} sessions: ${row.sessionsDetail.join(', ')}`
                                : row.hasOpenSession
                                  ? `Active: ${row.sessionsDetail[row.sessionsDetail.length - 1]}`
                                  : ''}
                            </span>
                          )}
                        </td>
                      </>
                    ) : (
                      <td className="px-2 py-1.5">
                        {row.sessionsDetail.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <div className="space-y-0.5">
                            {row.sessionsDetail.map((seg, i) => (
                              <div key={i} className="whitespace-nowrap">
                                {seg}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    )}
                    {model.options.showBreakColumns && (
                      <td className="px-2 py-1.5">{row.breakMinutes}m</td>
                    )}
                    <td className="whitespace-nowrap px-2 py-1.5 font-semibold">
                      {formatMinutesShort(row.creditedMinutes)}
                    </td>
                    {model.options.showLateUndertime && (
                      <td className="whitespace-nowrap px-2 py-1.5 text-slate-600">
                        {row.lateMinutes}m / {row.undertimeMinutes}m
                      </td>
                    )}
                    <td className="px-2 py-1.5 text-slate-700">
                      <span className="capitalize">{row.status.replace('_', ' ')}</span>
                      {row.contextLabel && (
                        <span className="mt-0.5 block text-[10px] leading-tight text-slate-500">
                          {row.contextLabel}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Totals Summary */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-slate-50 px-3.5 py-2.5 text-xs">
        <p className="tabular-nums font-semibold text-slate-900">
          Total Credited: {formatMinutesShort(model.totals.totalCreditedMinutes)} (
          {(model.totals.totalCreditedMinutes / 60).toFixed(2)} hrs • {model.totals.daysWorked}{' '}
          {model.totals.daysWorked === 1 ? 'day' : 'days'})
        </p>
        {model.placementMeta.isOrganizationMode && (
          <p className="tabular-nums text-slate-600">
            Approved: {formatMinutesShort(model.totals.approvedMinutes)} • Pending:{' '}
            {formatMinutesShort(model.totals.pendingReviewMinutes)} • Flagged:{' '}
            {formatMinutesShort(model.totals.flaggedMinutes)}
          </p>
        )}
      </div>

      {/* Audit Footnotes */}
      {model.options.showAuditFootnotes && model.auditFootnotes.length > 0 && (
        <div className="mt-4 border-t border-slate-200 pt-3 text-[11px] text-slate-600">
          <p className="font-semibold text-slate-800">Audit Footnotes:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {model.auditFootnotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Signature Blocks */}
      <div className="mt-10 grid grid-cols-2 gap-8 pt-4 text-center text-xs">
        <div>
          <div className="mx-auto w-48 border-b border-slate-400" />
          <p className="mt-1.5 font-semibold text-slate-900">{model.intern.fullName}</p>
          <p className="text-[11px] text-slate-500">Certified Correct (Intern)</p>
        </div>
        <div>
          <div className="mx-auto w-48 border-b border-slate-400" />
          <p className="mt-1.5 font-semibold text-slate-900">
            {model.placementMeta.supervisorName || 'Immediate Supervisor'}
          </p>
          <p className="text-[11px] text-slate-500">
            {model.placementMeta.supervisorTitle || 'Verified By (Immediate Supervisor)'}
          </p>
        </div>
      </div>
    </section>
  );
}
