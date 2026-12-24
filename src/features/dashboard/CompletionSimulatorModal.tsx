import { simulateCompletion, type ForecastInput } from '@shared/domain';
import { ArrowRight, Calculator } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';

export function CompletionSimulatorModal({
  open,
  onOpenChange,
  baseInput,
  baselineDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  baseInput: ForecastInput;
  baselineDate: string | null;
}) {
  const [addSaturday, setAddSaturday] = useState(false);
  const [addSunday, setAddSunday] = useState(false);
  const [dailyHours, setDailyHours] = useState<number>(8);

  const simulated = useMemo(() => {
    const extraWorkDays: number[] = [];
    if (addSaturday) extraWorkDays.push(6);
    if (addSunday) extraWorkDays.push(7);

    return simulateCompletion(baseInput, {
      extraWorkDays,
      dailyMinutesOverride: dailyHours * 60,
    });
  }, [baseInput, addSaturday, addSunday, dailyHours]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          What-If Completion Simulator
        </DialogTitle>
        <DialogDescription>
          Explore how adding weekend shifts or adjusting daily hours changes your expected
          completion date (still skipping Philippine holidays).
        </DialogDescription>

        <div className="mt-4 space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Extra workdays</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAddSaturday((v) => !v)}
                className={`pressable rounded-full px-3 py-1.5 text-xs font-medium ${
                  addSaturday
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                + Saturdays
              </button>
              <button
                type="button"
                onClick={() => setAddSunday((v) => !v)}
                className={`pressable rounded-full px-3 py-1.5 text-xs font-medium ${
                  addSunday
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                + Sundays
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Daily pace</p>
            <div className="grid grid-cols-4 gap-2">
              {[6, 8, 9, 10].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => setDailyHours(hrs)}
                  className={`pressable tabular-nums rounded-[10px] border py-2 text-xs font-semibold ${
                    dailyHours === hrs
                      ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)] text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                  }`}
                >
                  {hrs}h / day
                </button>
              ))}
            </div>
          </div>

          {/* Baseline vs Simulated comparison */}
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="text-[var(--text-secondary)]">Current Completion</p>
                <p className="tabular-nums mt-0.5 text-sm font-semibold">
                  {baselineDate ?? '—'}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              <div className="text-right">
                <p className="text-[var(--text-secondary)]">Projected Completion</p>
                <p className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--accent-primary)]">
                  {simulated.status === 'completed'
                    ? 'Completed!'
                    : simulated.estimatedCompletionDate ?? '—'}
                </p>
              </div>
            </div>
            <p className="tabular-nums mt-2 text-[11px] text-[var(--text-muted)]">
              {simulated.estimatedWorkdaysRemaining} workdays remaining • Skips{' '}
              {simulated.skippedHolidaysCount} PH holidays
            </p>
          </div>

          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
