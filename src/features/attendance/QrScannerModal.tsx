import { parseQrPayloadString, type EventType } from '@shared/domain';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, QrCode } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { getSupabaseClient } from '@/lib/supabase';

interface QrPreviewResult {
  valid: boolean;
  organization_name: string;
  kiosk_label: string;
  placement_id: string;
  suggested_action: EventType;
  error?: string;
}

export function QrScannerModal({
  open,
  onOpenChange,
  placementId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placementId: string;
}) {
  const queryClient = useQueryClient();
  const [rawCode, setRawCode] = useState('');
  const [preview, setPreview] = useState<QrPreviewResult | null>(null);
  const [selectedAction, setSelectedAction] = useState<EventType>('time_in');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDoneMsg(null);
    const parsed = parseQrPayloadString(rawCode);
    if (!parsed) {
      setErrorMsg('Invalid QR token format. Paste or scan a valid OJT Flow kiosk QR code.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<QrPreviewResult>('qr-validate-scan', {
        body: {
          action: 'preview',
          sid: parsed.sid,
          slot: parsed.slot,
          exp: parsed.exp,
          sig: parsed.sig,
        },
      });
      if (error || data?.error || !data?.valid) {
        setErrorMsg(data?.error ?? error?.message ?? 'QR verification failed.');
        setPreview(null);
      } else {
        setPreview(data);
        setSelectedAction(data.suggested_action);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    const parsed = parseQrPayloadString(rawCode);
    if (!parsed) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        committed?: boolean;
        error?: string;
      }>('qr-validate-scan', {
        body: {
          action: 'commit',
          sid: parsed.sid,
          slot: parsed.slot,
          exp: parsed.exp,
          sig: parsed.sig,
          event_type: selectedAction,
        },
      });
      if (error || data?.error || !data?.committed) {
        setErrorMsg(data?.error ?? error?.message ?? 'Could not commit QR punch.');
        return;
      }
      setDoneMsg(`Recorded ${selectedAction.replace('_', ' ')} via QR Kiosk!`);
      setPreview(null);
      setRawCode('');
      await queryClient.invalidateQueries({ queryKey: ['attendance', placementId] });
      window.setTimeout(() => onOpenChange(false), 1200);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          Scan or Paste Kiosk QR Code
        </DialogTitle>
        <DialogDescription>
          Enter or scan your organization&apos;s rotating HMAC QR code to record verified attendance.
        </DialogDescription>

        <form onSubmit={(e) => void handleVerify(e)} className="mt-4 space-y-3">
          <Input
            aria-label="QR code payload"
            value={rawCode}
            onChange={(e) => setRawCode(e.target.value)}
            placeholder="ojtflow:v1:..."
            required
          />
          <Button type="submit" variant="secondary" className="w-full" disabled={loading}>
            {loading ? 'Verifying…' : 'Verify QR Code'}
          </Button>
        </form>

        {preview && (
          <div className="mt-4 space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              {preview.organization_name} — {preview.kiosk_label}
            </p>
            <div className="space-y-1">
              <label htmlFor="qr-action" className="block text-[var(--text-secondary)]">
                Action to record
              </label>
              <select
                id="qr-action"
                value={selectedAction}
                onChange={(e) => setSelectedAction(e.target.value as EventType)}
                className="h-10 w-full rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs"
              >
                <option value="time_in">Time In</option>
                <option value="break_in">Start Break</option>
                <option value="break_out">Resume Shift</option>
                <option value="time_out">Time Out</option>
              </select>
            </div>
            <Button type="button" className="w-full" onClick={() => void handleCommit()} disabled={loading}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Confirm QR Punch
            </Button>
          </div>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="mt-3 rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs text-[var(--status-flagged-fg)]"
          >
            {errorMsg}
          </p>
        )}
        {doneMsg && (
          <p
            role="status"
            className="mt-3 rounded-[10px] bg-[var(--status-approved-bg)] px-3 py-2 text-xs text-[var(--status-approved-fg)]"
          >
            {doneMsg}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
