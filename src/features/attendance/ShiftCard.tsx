import {
  DEFAULT_TIMEZONE,
  formatLocalTimeShort,
  formatMinutesShort,
  formatTime12h,
  isPlacementInOrgMode,
  shouldConfirmClockOut,
  type DaySummary,
  type EventType,
  type ShiftState,
} from '@shared/domain';
import { AlertTriangle, Coffee, LogIn, LogOut, Play, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import type { PlacementWithSchedule } from '@/features/placements/types';
import { useRecordPunchMutation } from './api';
import { QrScannerModal } from './QrScannerModal';

function formatLiveClock(timezone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date());
}

function formatElapsedHms(startIso: string | null, nowMs: number): string {
  if (!startIso) return '00:00:00';
  const startMs = Date.parse(startIso);
  if (!Number.isFinite(startMs)) return '00:00:00';
  const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface ShiftCardProps {
  placement: PlacementWithSchedule;
  shiftState: ShiftState | null;
  todaySummary: DaySummary | null;
  isLoading?: boolean;
}

export function ShiftCard({ placement, shiftState, todaySummary, isLoading }: ShiftCardProps) {
  const timezone = placement.timezone || DEFAULT_TIMEZONE;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [clockText, setClockText] = useState(() => formatLiveClock(timezone));
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    reason: 'on_break' | 'short_shift' | null;
  }>({ open: false, reason: null });
  const [qrOpen, setQrOpen] = useState(false);

  const punchMutation = useRecordPunchMutation(placement.id, timezone);

  useEffect(() => {
    setClockText(formatLiveClock(timezone));
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      setClockText(formatLiveClock(timezone));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timezone]);

  const status = shiftState?.status ?? 'idle';
  const isOrgMode = isPlacementInOrgMode(placement);
  const schedule = placement.activeSchedule;
  const scheduleSummary = schedule
    ? `${formatTime12h(schedule.scheduled_start_time)} – ${formatTime12h(schedule.scheduled_end_time)}${
        schedule.is_overnight ? ' (+1d)' : ''
      } • ${
        schedule.break_policy === 'explicit_only'
          ? 'Explicit breaks'
          : `Auto ${schedule.default_break_minutes}m break`
      }`
    : 'No work schedule configured yet';

  const statusMeta =
    status === 'working'
      ? {
          label: 'On Shift',
          badgeClass: 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]',
          dotClass: 'bg-[var(--status-approved-fg)]',
        }
      : status === 'on_break'
        ? {
            label: 'On Break',
            badgeClass: 'bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]',
            dotClass: 'bg-[var(--status-pending-fg)]',
          }
        : {
            label: 'Off Shift',
            badgeClass: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
            dotClass: 'bg-[var(--text-muted)]',
          };

  const executePunch = async (eventType: EventType) => {
    setFeedback(null);
    try {
      const res = await punchMutation.mutateAsync({ eventType });
      const labelMap: Record<EventType, string> = {
        time_in: 'Clocked in',
        break_in: 'Break started',
        break_out: 'Shift resumed',
        time_out: 'Clocked out',
      };
      const extra =
        res.status === 'queued_offline'
          ? ' (Saved offline — will sync automatically.)'
          : res.flagged_prior_missing_out
            ? ' Prior unclosed shift was marked incomplete.'
            : '';
      setFeedback({ kind: 'ok', text: `${labelMap[eventType]} successfully.${extra}` });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to record punch.',
      });
    }
  };

  const handleTimeOutClick = () => {
    if (shiftState) {
      const decision = shouldConfirmClockOut(shiftState, new Date(nowMs).toISOString());
      if (decision.needsConfirmation) {
        setConfirmState({ open: true, reason: decision.reason });
        return;
      }
    }
    void executePunch('time_out');
  };

  const busy = punchMutation.isPending || Boolean(isLoading);

  return (
    <>
      <Card className="card-interactive">
        <CardContent className="space-y-3.5 p-4 sm:space-y-4 sm:p-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-[var(--text-primary)]">
                {placement.company_name}
              </p>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                {placement.title}
                {placement.department ? ` • ${placement.department}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass} ${
                    status === 'working' ? 'animate-live-dot' : ''
                  }`}
                  aria-hidden="true"
                />
                {statusMeta.label}
              </span>
              <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                {isOrgMode ? 'Org Mode' : 'Self-Logged'}
              </span>
            </div>
          </div>

          {/* Clock + Live Elapsed Counter */}
          <div
            className={`relative overflow-hidden rounded-[12px] border px-4 py-4 transition-[border-color,background-color] duration-250 ease-[var(--ease-out)] ${
              status === 'working'
                ? 'border-[var(--status-approved-fg)]/30 bg-[radial-gradient(ellipse_90%_80%_at_0%_0%,color-mix(in_srgb,var(--status-approved-fg)_7%,transparent),var(--bg-canvas)_70%)]'
                : status === 'on_break'
                  ? 'border-[var(--status-pending-fg)]/35 bg-[radial-gradient(ellipse_90%_80%_at_0%_0%,color-mix(in_srgb,var(--status-pending-fg)_8%,transparent),var(--bg-canvas)_70%)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {status === 'idle'
                  ? `Local time (${timezone})`
                  : status === 'on_break'
                    ? 'Break elapsed'
                    : 'Shift elapsed'}
              </p>
              {status !== 'idle' && shiftState?.activeTimeInIso && (
                <p className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                  In: {formatLocalTimeShort(shiftState.activeTimeInIso, timezone)}
                </p>
              )}
            </div>

            <p className="tabular-nums mt-1.5 text-[36px] font-semibold leading-none tracking-tight sm:text-[42px]">
              {status === 'idle'
                ? clockText
                : status === 'on_break'
                  ? formatElapsedHms(shiftState?.activeBreakInIso ?? null, nowMs)
                  : formatElapsedHms(shiftState?.activeTimeInIso ?? null, nowMs)}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)]/70 pt-2.5 text-xs text-[var(--text-secondary)]">
              <span>{scheduleSummary}</span>
              {todaySummary && todaySummary.creditableMinutes > 0 && (
                <span className="tabular-nums rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-self-fg)]">
                  Today: {formatMinutesShort(todaySummary.creditableMinutes)}
                </span>
              )}
            </div>
          </div>

          {/* Stale prior shift notice */}
          {shiftState?.openSessionIsStale && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--status-pending-bg)] px-3 py-2.5 text-xs text-[var(--status-pending-fg)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                You have an unclosed shift older than 18 hours. Tapping <strong>Time In</strong> will
                start a fresh shift and mark the prior day incomplete so you can add its missing Time
                Out.
              </p>
            </div>
          )}

          {/* Action Buttons (48px thumb-zone targets) */}
          <div key={status} className="animate-panel-in">
            {status === 'idle' || shiftState?.openSessionIsStale ? (
              <Button
                type="button"
                onClick={() => void executePunch('time_in')}
                disabled={busy}
                className="min-h-12 w-full text-[15px] font-semibold"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {punchMutation.isPending ? 'Recording Time In…' : 'Time In'}
              </Button>
            ) : status === 'working' ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void executePunch('break_in')}
                  disabled={busy}
                  className="min-h-12 text-[14px] font-semibold"
                >
                  <Coffee className="h-4 w-4" aria-hidden="true" />
                  Start Break
                </Button>
                <Button
                  type="button"
                  onClick={handleTimeOutClick}
                  disabled={busy}
                  className="min-h-12 text-[14px] font-semibold"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {punchMutation.isPending ? 'Saving…' : 'Time Out'}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  onClick={() => void executePunch('break_out')}
                  disabled={busy}
                  className="min-h-12 text-[14px] font-semibold"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Resume Shift
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleTimeOutClick}
                  disabled={busy}
                  className="min-h-12 text-[14px] font-semibold"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Time Out
                </Button>
              </div>
            )}
          </div>

          {isOrgMode && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setQrOpen(true)}
              className="w-full"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              Scan / Enter Kiosk QR Code
            </Button>
          )}

          {feedback && (
            <p
              role={feedback.kind === 'err' ? 'alert' : 'status'}
              className={`animate-panel-in rounded-[10px] px-3 py-2 text-xs font-medium ${
                feedback.kind === 'err'
                  ? 'bg-[var(--status-flagged-bg)] text-[var(--status-flagged-fg)]'
                  : 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Q2 Clock-Out Confirmation Dialog (ONLY when On Break or < 5m elapsed) */}
      <Dialog
        open={confirmState.open}
        onOpenChange={(open) => setConfirmState((prev) => ({ ...prev, open }))}
      >
        <DialogContent>
          <DialogTitle>
            {confirmState.reason === 'on_break'
              ? 'Clock out while on break?'
              : 'Clock out under 5 minutes?'}
          </DialogTitle>
          <DialogDescription>
            {confirmState.reason === 'on_break'
              ? 'You are currently on break. Clocking out now will automatically close your break at this timestamp and end your shift.'
              : 'You clocked in less than 5 minutes ago. Are you sure you want to end this shift now?'}
          </DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirmState({ open: false, reason: null })}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setConfirmState({ open: false, reason: null });
                void executePunch('time_out');
              }}
              disabled={punchMutation.isPending}
            >
              Confirm Time Out
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {isOrgMode && (
        <QrScannerModal open={qrOpen} onOpenChange={setQrOpen} placementId={placement.id} />
      )}
    </>
  );
}
