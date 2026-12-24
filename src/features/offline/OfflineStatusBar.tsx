import { AlertTriangle, CloudOff, GitMerge, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { JournalConflictModal } from './JournalConflictModal';
import { useOfflineSync } from './sync';

export function OfflineStatusBar() {
  const {
    isOnline,
    totalPending,
    conflicts,
    conflictCount,
    isSyncing,
    lastSyncError,
    syncNow,
  } = useOfflineSync();
  const [conflictModalOpen, setConflictModalOpen] = useState(false);

  if (isOnline && totalPending === 0 && conflictCount === 0 && !lastSyncError) {
    return null;
  }

  const barTone =
    conflictCount > 0 || !isOnline
      ? 'bg-[var(--status-pending-bg)]/55 border-[var(--status-pending-fg)]/20'
      : lastSyncError
        ? 'bg-[var(--status-flagged-bg)]/60 border-[var(--status-flagged-fg)]/20'
        : 'bg-[var(--status-self-bg)]/45 border-[var(--accent-primary)]/20';

  return (
    <>
      <div
        role="status"
        aria-live="polite"
        className={`no-print animate-panel-in border-b px-4 py-2 text-xs sm:px-6 ${barTone}`}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          {conflictCount > 0 ? (
            <div className="flex items-center gap-2 text-[var(--status-pending-fg)]">
              <GitMerge className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>
                  {conflictCount} offline journal {conflictCount === 1 ? 'conflict' : 'conflicts'}
                </strong>{' '}
                — review side-by-side so no notes are lost.
              </span>
            </div>
          ) : !isOnline ? (
            <div className="flex items-center gap-2 text-[var(--status-pending-fg)]">
              <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Offline mode</strong> — punches and journal saves are stored locally
                {totalPending > 0 ? ` (${totalPending} queued)` : ''} and will sync automatically.
              </span>
            </div>
          ) : lastSyncError ? (
            <div className="flex items-center gap-2 text-[var(--status-flagged-fg)]">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{lastSyncError}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[var(--accent-primary)]">
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isSyncing
                  ? `Syncing ${totalPending} offline ${totalPending === 1 ? 'item' : 'items'}…`
                  : `${totalPending} offline ${totalPending === 1 ? 'item' : 'items'} waiting to sync.`}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            {conflictCount > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => setConflictModalOpen(true)}
              >
                <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                Resolve Conflict
              </Button>
            )}

            {isOnline && (totalPending > 0 || lastSyncError) && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void syncNow()}
                disabled={isSyncing}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Sync Now
              </Button>
            )}
          </div>
        </div>
      </div>

      <JournalConflictModal
        open={conflictModalOpen}
        onOpenChange={setConflictModalOpen}
        conflict={conflicts[0] ?? null}
      />
    </>
  );
}
