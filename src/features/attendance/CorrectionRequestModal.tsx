import {
  correctionRequestCreateSchema,
  type AdjustmentType,
  type DaySummary,
  type EventType,
} from '@shared/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { getSupabaseClient } from '@/lib/supabase';

export function CorrectionRequestModal({
  open,
  onOpenChange,
  day,
  placementId,
  organizationId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  day: DaySummary;
  placementId: string;
  organizationId: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [requestedType, setRequestedType] = useState<AdjustmentType>('add_missing_event');
  const [effectiveEventType, setEffectiveEventType] = useState<EventType>('time_out');
  const [timeInput, setTimeInput] = useState('17:00');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in required.');
      const adjustedTimestamp = new Date(`${day.businessDate}T${timeInput}:00`).toISOString();
      const parsed = correctionRequestCreateSchema.safeParse({
        placementId,
        organizationId,
        businessDate: day.businessDate,
        requestedType,
        effectiveEventType: requestedType === 'add_missing_event' ? effectiveEventType : null,
        adjustedTimestamp:
          requestedType === 'add_missing_event' || requestedType === 'override_timestamp'
            ? adjustedTimestamp
            : null,
        reason: reason.trim(),
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Invalid correction request.');
      }

      const supabase = getSupabaseClient();
      const { error } = await supabase.from('correction_requests').insert({
        placement_id: placementId,
        user_id: user.id,
        organization_id: organizationId,
        business_date: day.businessDate,
        requested_type: requestedType,
        requested_payload: {
          effective_event_type: parsed.data.effectiveEventType,
          adjusted_timestamp: parsed.data.adjustedTimestamp,
        },
        reason: parsed.data.reason,
        status: 'pending',
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setReason('');
      await queryClient.invalidateQueries({ queryKey: ['org-corrections', organizationId] });
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit request.');
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Request Attendance Correction • {day.businessDate}</DialogTitle>
        <DialogDescription>
          Submit a formal correction request for your supervisor to review and approve.
        </DialogDescription>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setErrorMsg(null);
            void mutation.mutateAsync();
          }}
          className="mt-4 space-y-3.5"
        >
          <div className="space-y-1">
            <label htmlFor="corr-type" className="block text-xs text-[var(--text-secondary)]">
              Correction type
            </label>
            <select
              id="corr-type"
              value={requestedType}
              onChange={(e) => setRequestedType(e.target.value as AdjustmentType)}
              className="h-10 w-full rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs"
            >
              <option value="add_missing_event">Add missing punch</option>
              <option value="override_timestamp">Override punch timestamp</option>
              <option value="void_duplicate_event">Void duplicate punch</option>
            </select>
          </div>

          {requestedType === 'add_missing_event' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="corr-ev" className="block text-xs text-[var(--text-secondary)]">
                  Punch type
                </label>
                <select
                  id="corr-ev"
                  value={effectiveEventType}
                  onChange={(e) => setEffectiveEventType(e.target.value as EventType)}
                  className="h-10 w-full rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs"
                >
                  <option value="time_out">Time Out</option>
                  <option value="time_in">Time In</option>
                  <option value="break_in">Start Break</option>
                  <option value="break_out">Resume Shift</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="corr-time" className="block text-xs text-[var(--text-secondary)]">
                  Time
                </label>
                <Input
                  id="corr-time"
                  type="time"
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  className="h-10 text-xs"
                  required
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="corr-reason" className="block text-xs text-[var(--text-secondary)]">
              Reason (min 10 characters)
            </label>
            <textarea
              id="corr-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain what happened so your supervisor can verify…"
              className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              required
            />
          </div>

          {errorMsg && (
            <p className="rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs text-[var(--status-flagged-fg)]">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending || reason.trim().length < 10}>
              {mutation.isPending ? 'Submitting…' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
