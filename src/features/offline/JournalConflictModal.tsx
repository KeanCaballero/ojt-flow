import { mergeJournalConflict, type JournalConflictSnapshot } from '@shared/domain';
import { useQueryClient } from '@tanstack/react-query';
import { Cloud, GitMerge, Laptop, Loader2, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import { getSupabaseClient } from '@/lib/supabase';
import { removeJournalConflict, type JournalConflictItem } from './outbox';

interface JournalConflictModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conflict: JournalConflictItem | null;
}

function SnapshotPreview({
  title,
  icon: Icon,
  badge,
  snapshot,
}: {
  title: string;
  icon: typeof Laptop;
  badge: string;
  snapshot: JournalConflictSnapshot;
}) {
  return (
    <div className="space-y-2.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Icon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          {title}
        </span>
        <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
          {badge}
        </span>
      </div>

      <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
        {snapshot.tasksPerformed || '—'}
      </p>

      {(snapshot.skillsLearned.length > 0 || snapshot.technologiesUsed.length > 0) && (
        <div className="flex flex-wrap gap-1 pt-1">
          {[...snapshot.skillsLearned, ...snapshot.technologiesUsed].slice(0, 6).map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function JournalConflictModal({
  open,
  onOpenChange,
  conflict,
}: JournalConflictModalProps) {
  const queryClient = useQueryClient();
  const [resolving, setResolving] = useState<'merge' | 'local' | 'server' | null>(null);

  if (!conflict) return null;

  const applySnapshot = async (
    mode: 'merge' | 'local' | 'server',
    snapshot?: JournalConflictSnapshot,
  ) => {
    setResolving(mode);
    try {
      if (mode !== 'server' && snapshot) {
        const supabase = getSupabaseClient();
        const { error } = await supabase
          .from('daily_accomplishments')
          .update({
            tasks_performed: snapshot.tasksPerformed,
            projects_handled: snapshot.projectsHandled,
            skills_learned: snapshot.skillsLearned,
            technologies_used: snapshot.technologiesUsed,
            problems_encountered: snapshot.problemsEncountered ?? '',
            solutions_taken: snapshot.solutionsTaken ?? '',
            daily_reflections: snapshot.dailyReflections ?? '',
            visibility: snapshot.visibility,
            version: conflict.serverVersion + 1,
          })
          .eq('id', conflict.entryId);

        if (error) {
          toast.error(error.message || 'Could not resolve journal conflict.');
          return;
        }
      }

      await removeJournalConflict(conflict.id);
      await queryClient.invalidateQueries({ queryKey: ['journal'] });
      toast.success(
        mode === 'merge'
          ? 'Merged both journal versions cleanly'
          : mode === 'local'
            ? 'Kept your offline draft'
            : 'Kept the server version',
      );
      onOpenChange(false);
    } finally {
      setResolving(null);
    }
  };

  const merged = mergeJournalConflict(conflict.localSnapshot, conflict.serverSnapshot);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <div className="flex items-start gap-2.5 pr-8">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <DialogTitle>Resolve Offline Journal Conflict · {conflict.entryDate}</DialogTitle>
            <DialogDescription>
              This entry was edited on another device while you were offline. Choose how to keep
              your work — nothing has been lost.
            </DialogDescription>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <SnapshotPreview
            title="Your Offline Draft"
            icon={Laptop}
            badge={conflict.localSnapshot.visibility}
            snapshot={conflict.localSnapshot}
          />
          <SnapshotPreview
            title="Server Version"
            icon={Cloud}
            badge={`v${conflict.serverVersion}`}
            snapshot={conflict.serverSnapshot}
          />
        </div>

        <div className="mt-5 flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={resolving !== null}
            onClick={() => void applySnapshot('server')}
          >
            Keep Server Version
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={resolving !== null}
            onClick={() => void applySnapshot('local', conflict.localSnapshot)}
          >
            {resolving === 'local' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Keep Offline Draft
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={resolving !== null}
            onClick={() => void applySnapshot('merge', merged)}
          >
            {resolving === 'merge' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Merge Both (Recommended)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
