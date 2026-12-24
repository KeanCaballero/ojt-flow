import {
  calculatePlacementAttendance,
  formatLocalTimeShort,
  formatMinutesShort,
  localDateTimeToUtcIso,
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
import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { useCreatePersonalAdjustmentMutation } from './api';

export interface SelfAdjustmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  day: DaySummary;
  placement: PlacementPolicyInput;
  schedules: AttendanceScheduleInput[];
  rawEvents: RawAttendanceEvent[];
  adjustments: AttendanceAdjustmentInput[];
  approvals: SupervisorApprovalInput[];
  holidays: HolidayInput[];
  initialType?: AdjustmentType;
  initialTargetEventId?: string | null;
}

const EVENT_LABELS: Record<EventType, string> = {
  time_in: 'Time In',
  break_in: 'Start Break',
  break_out: 'Resume Shift',
  time_out: 'Time Out',
};

const QUICK_REASONS: Record<AdjustmentType, readonly string[]> = {
  add_missing_event: [
    'Forgot to tap Time Out before leaving',
    'Make-up hours for emergency absence',
    'Offline / phone battery died during shift',
  ],
  override_timestamp: [
    'Logged slightly late due to connection issue',
    'Make-up / adjusted shift schedule',
    'Corrected accidental early or late punch',
  ],
  void_duplicate_event: [
    'Accidental tap outside scheduled shift',
    'Duplicate punch recorded by mistake',
    'Logged wrong shift — voiding entry',
  ],
  override_break_minutes: [
    'Skipped lunch break to make up missed hours',
    'Shortened break approved by supervisor',
    'Extended emergency break deduction',
  ],
};

export function SelfAdjustmentModal({
  open,
  onOpenChange,
  day,
  placement,
  schedules,
  rawEvents,
  adjustments,
  approvals,
  holidays,
  initialType = 'add_missing_event',
  initialTargetEventId = null,
}: SelfAdjustmentModalProps) {
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType>(initialType);
  const [targetEventId, setTargetEventId] = useState<string>(
    initialTargetEventId ?? day.rawEvents[0]?.id ?? '',
  );
  const [effectiveEventType, setEffectiveEventType] = useState<EventType>('time_out');
  const [dateInput, setDateInput] = useState<string>(day.businessDate);
  const [timeInput, setTimeInput] = useState<string>('17:00');
  const [breakMinutes, setBreakMinutes] = useState<string>(String(day.deductedBreakMinutes));
  const [reason, setReason] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useCreatePersonalAdjustmentMutation(placement.id);

  const candidateAdjustedIso = useMemo(
    () => localDateTimeToUtcIso(dateInput, timeInput, placement.timezone),
    [dateInput, timeInput, placement.timezone],
  );

  // Live "Before -> After" deterministic recalculation preview (Q3)
  const afterDayPreview = useMemo(() => {
    const candidate: AttendanceAdjustmentInput = {
      id: 'preview-candidate',
      businessDate: day.businessDate,
      targetEventId:
        adjustmentType === 'override_timestamp' || adjustmentType === 'void_duplicate_event'
          ? targetEventId || null
          : null,
      adjustmentType,
      effectiveEventType: adjustmentType === 'add_missing_event' ? effectiveEventType : null,
      adjustedTimestamp:
        adjustmentType === 'add_missing_event' || adjustmentType === 'override_timestamp'
          ? candidateAdjustedIso
          : null,
      minutesDelta:
        adjustmentType === 'override_break_minutes' ? Math.max(0, Number(breakMinutes) || 0) : null,
      reason: reason || 'Preview adjustment',
      actorRole: 'intern_self',
      createdAt: new Date().toISOString(),
    };

    const result = calculatePlacementAttendance({
      placement,
      schedules,
      rawEvents,
      adjustments: [...adjustments, candidate],
      approvals,
      holidays,
      rangeStart: day.businessDate,
      rangeEnd: day.businessDate,
      nowIso: new Date().toISOString(),
    });

    return result.daysByDate[day.businessDate] ?? null;
  }, [
    day.businessDate,
    adjustmentType,
    targetEventId,
    effectiveEventType,
    candidateAdjustedIso,
    breakMinutes,
    reason,
    placement,
    schedules,
    rawEvents,
    adjustments,
    approvals,
    holidays,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await mutation.mutateAsync({
        placement_id: placement.id,
        business_date: day.businessDate,
        adjustment_type: adjustmentType,
        target_event_id:
          adjustmentType === 'override_timestamp' || adjustmentType === 'void_duplicate_event'
            ? targetEventId || null
            : null,
        effective_event_type: adjustmentType === 'add_missing_event' ? effectiveEventType : null,
        adjusted_timestamp:
          adjustmentType === 'add_missing_event' || adjustmentType === 'override_timestamp'
            ? candidateAdjustedIso
            : null,
        minutes_delta:
          adjustmentType === 'override_break_minutes'
            ? Math.max(0, Number(breakMinutes) || 0)
            : null,
        reason: reason.trim(),
      });
      setReason('');
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save adjustment.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Adjust {day.businessDate}</DialogTitle>
        <DialogDescription>
          Raw punches stay immutable. This appends an audited adjustment entry to your timeline.
        </DialogDescription>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {/* Adjustment Type */}
          <div className="space-y-1.5">
            <label htmlFor="adj-type" className="block text-xs font-medium text-[var(--text-secondary)]">
              Adjustment type
            </label>
            <select
              id="adj-type"
              value={adjustmentType}
              onChange={(e) => setAdjustmentType(e.target.value as AdjustmentType)}
              className="h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="add_missing_event">
                Add missing / make-up punch (e.g., forgot Time Out or emergency offset)
              </option>
              <option value="override_timestamp" disabled={day.rawEvents.length === 0}>
                Override punch timestamp
              </option>
              <option value="void_duplicate_event" disabled={day.rawEvents.length === 0}>
                Void accidental / duplicate punch
              </option>
              <option value="override_break_minutes">Override break duration (minutes)</option>
            </select>
          </div>

          {/* Target event selector */}
          {(adjustmentType === 'override_timestamp' || adjustmentType === 'void_duplicate_event') && (
            <div className="space-y-1.5">
              <label htmlFor="adj-target" className="block text-xs font-medium text-[var(--text-secondary)]">
                Select raw punch
              </label>
              <select
                id="adj-target"
                value={targetEventId}
                onChange={(e) => setTargetEventId(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              >
                {day.rawEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {EVENT_LABELS[ev.eventType]} — {formatLocalTimeShort(ev.serverReceivedAt, placement.timezone)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Missing event type */}
          {adjustmentType === 'add_missing_event' && (
            <div className="space-y-1.5">
              <label htmlFor="adj-event-type" className="block text-xs font-medium text-[var(--text-secondary)]">
                Missing punch type
              </label>
              <select
                id="adj-event-type"
                value={effectiveEventType}
                onChange={(e) => setEffectiveEventType(e.target.value as EventType)}
                className="h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="time_out">Time Out</option>
                <option value="time_in">Time In</option>
                <option value="break_in">Start Break</option>
                <option value="break_out">Resume Shift</option>
              </select>
            </div>
          )}

          {/* Date + Time inputs */}
          {(adjustmentType === 'add_missing_event' || adjustmentType === 'override_timestamp') && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="adj-date" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Date
                </label>
                <Input
                  id="adj-date"
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="adj-time" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Time
                </label>
                <Input
                  id="adj-time"
                  type="time"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          {/* Break minutes override */}
          {adjustmentType === 'override_break_minutes' && (
            <div className="space-y-1.5">
              <label htmlFor="adj-break-mins" className="block text-xs font-medium text-[var(--text-secondary)]">
                Total unpaid break minutes
              </label>
              <Input
                id="adj-break-mins"
                type="number"
                min={0}
                max={480}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
                required
              />
            </div>
          )}

          {/* Live Before -> After Preview (Q3) */}
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Live Recalculation Preview
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 text-sm">
              <div>
                <p className="text-xs text-[var(--text-secondary)]">Before</p>
                <p className="tabular-nums font-semibold">
                  {formatMinutesShort(day.creditableMinutes)}
                </p>
                <p className="text-[11px] capitalize text-[var(--text-muted)]">
                  {day.dayStatus.replace('_', ' ')}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              <div className="text-right">
                <p className="text-xs text-[var(--text-secondary)]">After</p>
                <p className="tabular-nums font-semibold text-[var(--accent-primary)]">
                  {afterDayPreview ? formatMinutesShort(afterDayPreview.creditableMinutes) : '—'}
                </p>
                <p className="text-[11px] capitalize text-[var(--text-muted)]">
                  {afterDayPreview ? afterDayPreview.dayStatus.replace('_', ' ') : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Mandatory reason (>=10 chars) + 1-tap quick reasons */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="adj-reason" className="text-xs font-medium text-[var(--text-secondary)]">
                Reason (audited, min 10 characters)
              </label>
              <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                {reason.trim().length}/10+
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS[adjustmentType].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="pressable rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-primary)]/40 hover:text-[var(--text-primary)]"
                >
                  + {preset}
                </button>
              ))}
            </div>
            <textarea
              id="adj-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this adjustment is needed (or tap a quick reason above)"
              className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] sm:text-sm"
              required
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs font-medium text-[var(--status-flagged-fg)]"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending || reason.trim().length < 10}>
              {mutation.isPending ? 'Saving…' : 'Save Audited Adjustment'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
