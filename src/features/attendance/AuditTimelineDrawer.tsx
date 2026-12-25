import {
  formatLocalTimeShort,
  formatMinutesShort,
  type AdjustmentType,
  type AttendanceAdjustmentInput,
  type DaySummary,
  type EventType,
  type HolidayInput,
  type PlacementPolicyInput,
  type RawAttendanceEvent,
  type SupervisorApprovalInput,
  type AttendanceScheduleInput,
} from '@shared/domain';
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/Sheet';
import { CorrectionRequestModal } from './CorrectionRequestModal';
import { SelfAdjustmentModal } from './SelfAdjustmentModal';

const EVENT_LABELS: Record<EventType, string> = {
  time_in: 'Time In',
  break_in: 'Start Break',
  break_out: 'Resume Shift',
  time_out: 'Time Out',
};

const BREAK_SOURCE_LABELS: Record<DaySummary['breakSource'], string> = {
  explicit: 'Explicit break punch',
  auto_deducted: 'Auto-deducted lunch',
  inter_session_gap: 'Covered by lunch gap',
  fixed_always: 'Fixed policy break',
  adjusted: 'Adjusted override',
  none: 'No break deducted',
};

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return isDesktop;
}

export interface AuditTimelineDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  day: DaySummary | null;
  placement: PlacementPolicyInput;
  schedules: AttendanceScheduleInput[];
  rawEvents: RawAttendanceEvent[];
  adjustments: AttendanceAdjustmentInput[];
  approvals: SupervisorApprovalInput[];
  holidays: HolidayInput[];
}

export function AuditTimelineDrawer({
  open,
  onOpenChange,
  day,
  placement,
  schedules,
  rawEvents,
  adjustments,
  approvals,
  holidays,
}: AuditTimelineDrawerProps) {
  const isDesktop = useIsDesktop();
  const [adjustModal, setAdjustModal] = useState<{
    open: boolean;
    type: AdjustmentType;
    targetId: string | null;
  }>({ open: false, type: 'add_missing_event', targetId: null });
  const [correctionOpen, setCorrectionOpen] = useState(false);

  if (!day) {
    return null;
  }

  const isPersonal = placement.organizationId === null;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side={isDesktop ? 'right' : 'bottom'}>
          <div className="pr-8">
            <SheetTitle className="text-base font-semibold tracking-tight">
              Audit Timeline • {day.businessDate}
            </SheetTitle>
            <SheetDescription className="mt-1 text-xs text-[var(--text-secondary)]">
              Tamper-evident raw punches, break policy, and audited adjustments.
            </SheetDescription>
          </div>

          <div className="mt-4 space-y-4">
            {/* Summary metrics */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-[10px] bg-[var(--bg-subtle)] p-2.5">
                <p className="text-[var(--text-secondary)]">Credited</p>
                <p className="tabular-nums mt-0.5 font-semibold text-[var(--text-primary)]">
                  {formatMinutesShort(day.creditableMinutes)}
                </p>
              </div>
              <div className="rounded-[10px] bg-[var(--bg-subtle)] p-2.5">
                <p className="text-[var(--text-secondary)]">Gross / Break</p>
                <p className="tabular-nums mt-0.5 font-semibold text-[var(--text-primary)]">
                  {formatMinutesShort(day.grossMinutes)} / -{day.deductedBreakMinutes}m
                </p>
              </div>
              <div className="rounded-[10px] bg-[var(--bg-subtle)] p-2.5">
                <p className="text-[var(--text-secondary)]">Status</p>
                <p className="mt-0.5 font-semibold capitalize text-[var(--text-primary)]">
                  {day.dayStatus.replace('_', ' ')}
                </p>
              </div>
            </div>

            {/* Break Source + Late/UT/OT details */}
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-secondary)]">
                Break: {BREAK_SOURCE_LABELS[day.breakSource]}
              </span>
              {day.lateMinutes > 0 && (
                <span className="rounded-full bg-[var(--status-pending-bg)] px-2.5 py-1 font-medium text-[var(--status-pending-fg)]">
                  Late {day.lateMinutes}m
                </span>
              )}
              {day.undertimeMinutes > 0 && (
                <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-secondary)]">
                  Undertime {day.undertimeMinutes}m
                </span>
              )}
              {day.uncountedOvertimeMinutes > 0 && (
                <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-secondary)]">
                  Uncounted OT {day.uncountedOvertimeMinutes}m
                </span>
              )}
              {day.isHoliday && day.holidayName && (
                <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 font-medium text-[var(--status-self-fg)]">
                  Holiday: {day.holidayName}
                </span>
              )}
              {day.sessions.length > 0 && !day.isScheduledWorkday && !day.isHoliday && (
                <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 font-medium text-[var(--status-self-fg)]">
                  Make-up / Rest day work
                </span>
              )}
            </div>

            {/* Clarify why Holiday or Rest-Day Make-Up shifts have 0m Late / Undertime */}
            {day.sessions.length > 0 && (day.isHoliday || !day.isScheduledWorkday) && (
              <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--status-self-bg)]/45 px-3 py-2 text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">
                  {day.isHoliday
                    ? `Holiday work (${day.holidayName ?? 'PH Holiday'})`
                    : 'Make-up / Rest day work'}
                  :
                </strong>{' '}
                Hours logged on non-working days credit toward your OJT total with 0m late/undertime.
                Logged by mistake? Void any punch below.
              </div>
            )}

            {/* Anomalies warning */}
            {day.anomalyFlags.length > 0 && (
              <div className="flex items-start gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--status-flagged-bg)] px-3 py-2.5 text-xs text-[var(--status-flagged-fg)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Attention needed</p>
                  <p className="mt-0.5">
                    Flags: {day.anomalyFlags.map((f) => f.replace(/_/g, ' ')).join(', ')}.
                    {day.hasUnresolvedConflict
                      ? ' Unresolved conflicts credit 0m until voided or corrected.'
                      : ''}
                  </p>
                </div>
              </div>
            )}

            {/* Effective Event Stream (Connected Vertical Timeline) */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-medium text-[var(--text-secondary)]">
                Punch Ledger ({day.effectiveEvents.length})
              </h3>
              {day.effectiveEvents.length === 0 ? (
                <p className="rounded-[12px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-5 text-center text-xs text-[var(--text-secondary)]">
                  No punches recorded for this date.
                </p>
              ) : (
                <ol className="relative ml-2.5 space-y-2.5 border-l-2 border-[var(--border-hairline)] pl-4">
                  {day.effectiveEvents.map((ev) => {
                    const nodeColor = ev.isVoided
                      ? 'bg-[var(--status-flagged-fg)]'
                      : ev.eventType === 'time_in' || ev.eventType === 'break_out'
                        ? 'bg-[var(--status-approved-fg)]'
                        : ev.eventType === 'break_in'
                          ? 'bg-[var(--status-pending-fg)]'
                          : 'bg-[var(--accent-primary)]';

                    return (
                      <li
                        key={ev.id}
                        className={`relative rounded-[11px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs ${
                          ev.isVoided ? 'opacity-60' : ''
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[22px] top-3.5 h-2.5 w-2.5 rounded-full ring-4 ring-[var(--bg-surface)] ${nodeColor}`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                            <span className={`font-semibold ${ev.isVoided ? 'line-through' : ''}`}>
                              {EVENT_LABELS[ev.eventType]}
                            </span>
                            {ev.isVoided && (
                              <span className="rounded-full bg-[var(--status-flagged-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-flagged-fg)]">
                                Voided
                              </span>
                            )}
                            {ev.isOverridden && (
                              <span className="rounded-full bg-[var(--status-pending-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-pending-fg)]">
                                Overridden
                              </span>
                            )}
                            {ev.isSynthetic && (
                              <span className="rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-self-fg)]">
                                Added
                              </span>
                            )}
                          </div>
                          <span className={`tabular-nums font-semibold ${ev.isVoided ? 'line-through' : ''}`}>
                            {formatLocalTimeShort(ev.effectiveTimestamp, placement.timezone)}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                          <span className="capitalize">Method: {ev.captureMethod.replace(/_/g, ' ')}</span>
                          {ev.isOverridden && ev.originalTimestamp && (
                            <span className="tabular-nums">
                              Original: {formatLocalTimeShort(ev.originalTimestamp, placement.timezone)}
                            </span>
                          )}
                        </div>

                        {!ev.isVoided && isPersonal && ev.rawEventId && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setAdjustModal({
                                  open: true,
                                  type: 'override_timestamp',
                                  targetId: ev.rawEventId,
                                })
                              }
                            >
                              Edit time
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setAdjustModal({
                                  open: true,
                                  type: 'void_duplicate_event',
                                  targetId: ev.rawEventId,
                                })
                              }
                            >
                              {ev.anomalyFlags.includes('duplicate_cooldown') ||
                              ev.anomalyFlags.includes('sequence_conflict')
                                ? 'Void Duplicate'
                                : 'Void accidental punch'}
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {/* Adjustments Trail */}
            {day.adjustments.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Audited Adjustments ({day.adjustments.length})
                </h3>
                <ul className="space-y-2">
                  {day.adjustments.map((adj) => (
                    <li
                      key={adj.id}
                      className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold capitalize">
                          {adj.adjustmentType.replace(/_/g, ' ')}
                        </span>
                        <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                          {adj.actorRole.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--text-secondary)]">{adj.reason}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Footer Action */}
            <div className="border-t border-[var(--border-hairline)] pt-3">
              {isPersonal ? (
                <Button
                  type="button"
                  className="w-full"
                  onClick={() =>
                    setAdjustModal({
                      open: true,
                      type: day.dayStatus === 'incomplete' ? 'add_missing_event' : 'override_timestamp',
                      targetId: day.rawEvents[0]?.id ?? null,
                    })
                  }
                >
                  <Wrench className="h-4 w-4" aria-hidden="true" />
                  Adjust Day (Audited)
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={() => setCorrectionOpen(true)}
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Request Formal Correction
                </Button>
              )}
            </div>

            {/* Verification Footnote */}
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Bucket: {day.verificationBucket.replace(/_/g, ' ')}
                {day.approvalInvalidated ? ' (re-approval required after edit)' : ''}
              </span>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {isPersonal && (
        <SelfAdjustmentModal
          key={`${day.businessDate}-${adjustModal.type}-${adjustModal.targetId ?? 'none'}`}
          open={adjustModal.open}
          onOpenChange={(openModal) => setAdjustModal((prev) => ({ ...prev, open: openModal }))}
          day={day}
          placement={placement}
          schedules={schedules}
          rawEvents={rawEvents}
          adjustments={adjustments}
          approvals={approvals}
          holidays={holidays}
          initialType={adjustModal.type}
          initialTargetEventId={adjustModal.targetId}
        />
      )}
      {!isPersonal && placement.organizationId && (
        <CorrectionRequestModal
          key={day.businessDate}
          open={correctionOpen}
          onOpenChange={setCorrectionOpen}
          day={day}
          placementId={placement.id}
          organizationId={placement.organizationId}
          timezone={placement.timezone}
        />
      )}
    </>
  );
}
