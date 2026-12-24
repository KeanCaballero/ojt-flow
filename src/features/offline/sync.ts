import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/app/auth-context';
import { getSupabaseClient } from '@/lib/supabase';
import {
  isLikelyNetworkError,
  listJournalConflicts,
  listPendingJournals,
  listPendingPunches,
  OUTBOX_CHANGED_EVENT,
  removePendingJournal,
  removePendingPunches,
  saveJournalConflict,
  type JournalConflictItem,
} from './outbox';

interface SyncBatchResultItem {
  client_event_id: string;
  status: 'inserted' | 'duplicate_idempotent' | 'rejected';
  reason?: string;
}

interface SyncBatchResponse {
  server_time: string;
  results: SyncBatchResultItem[];
}

export interface SyncRunSummary {
  syncedPunches: number;
  syncedJournals: number;
  conflictsDetected: number;
  error: string | null;
}

export async function syncOfflineOutbox(userId: string): Promise<SyncRunSummary> {
  const supabase = getSupabaseClient();
  let syncedPunches = 0;
  let syncedJournals = 0;
  let conflictsDetected = 0;
  let firstError: string | null = null;

  // 1. Replay pending attendance punches via sync-offline-events
  const pendingPunches = await listPendingPunches(userId);
  if (pendingPunches.length > 0) {
    try {
      const { data, error } = await supabase.functions.invoke<SyncBatchResponse>(
        'sync-offline-events',
        {
          body: {
            events: pendingPunches.map((p) => ({
              client_event_id: p.clientEventId,
              placement_id: p.placementId,
              event_type: p.eventType,
              capture_method: 'offline_manual',
              client_recorded_at: p.clientRecordedAt,
              is_offline_captured: true,
              notes: p.notes,
            })),
          },
        },
      );

      if (error) {
        if (!isLikelyNetworkError(error)) {
          firstError = error.message || 'Unable to sync queued punches.';
        }
      } else if (data?.results) {
        const doneIds: string[] = [];
        for (const res of data.results) {
          if (res.status === 'inserted' || res.status === 'duplicate_idempotent') {
            doneIds.push(res.client_event_id);
            syncedPunches += 1;
          } else if (res.reason && !firstError) {
            firstError = `Queued punch rejected (${res.reason}).`;
          }
        }
        if (doneIds.length > 0) {
          await removePendingPunches(doneIds);
        }
      }
    } catch (err) {
      if (!isLikelyNetworkError(err)) {
        firstError = err instanceof Error ? err.message : 'Punch sync failed.';
      }
    }
  }

  // 2. Replay pending journal saves
  const pendingJournals = await listPendingJournals(userId);
  for (const item of pendingJournals) {
    try {
      if (item.existingId && item.existingVersion) {
        const { error } = await supabase
          .from('daily_accomplishments')
          .update({
            tasks_performed: item.payload.tasksPerformed,
            projects_handled: item.payload.projectsHandled,
            skills_learned: item.payload.skillsLearned,
            technologies_used: item.payload.technologiesUsed,
            problems_encountered: item.payload.problemsEncountered,
            solutions_taken: item.payload.solutionsTaken,
            daily_reflections: item.payload.dailyReflections,
            visibility: item.payload.visibility,
            version: item.existingVersion + 1,
          })
          .eq('id', item.existingId);

        if (error) {
          if (error.message.includes('version_conflict')) {
            const { data: serverRow } = await supabase
              .from('daily_accomplishments')
              .select('*')
              .eq('id', item.existingId)
              .maybeSingle();

            if (serverRow) {
              await saveJournalConflict({
                id: item.id,
                userId,
                placementId: item.placementId,
                entryId: serverRow.id,
                entryDate: item.entryDate,
                serverVersion: serverRow.version,
                serverUpdatedAt: serverRow.updated_at,
                localSnapshot: {
                  tasksPerformed: item.payload.tasksPerformed,
                  projectsHandled: item.payload.projectsHandled,
                  skillsLearned: item.payload.skillsLearned,
                  technologiesUsed: item.payload.technologiesUsed,
                  problemsEncountered: item.payload.problemsEncountered,
                  solutionsTaken: item.payload.solutionsTaken,
                  dailyReflections: item.payload.dailyReflections,
                  visibility: item.payload.visibility,
                },
                serverSnapshot: {
                  tasksPerformed: serverRow.tasks_performed,
                  projectsHandled: serverRow.projects_handled ?? [],
                  skillsLearned: serverRow.skills_learned ?? [],
                  technologiesUsed: serverRow.technologies_used ?? [],
                  problemsEncountered: serverRow.problems_encountered,
                  solutionsTaken: serverRow.solutions_taken,
                  dailyReflections: serverRow.daily_reflections,
                  visibility:
                    serverRow.visibility === 'shareable' ? 'shareable' : 'private',
                },
                detectedAt: new Date().toISOString(),
              });
              conflictsDetected += 1;
            } else {
              firstError =
                firstError ??
                `Journal entry for ${item.entryDate} was updated on another device.`;
            }
            await removePendingJournal(item.id);
          } else if (!isLikelyNetworkError(error)) {
            firstError = firstError ?? error.message;
          }
          continue;
        }
      } else {
        const { error } = await supabase.from('daily_accomplishments').insert({
          client_entry_id: crypto.randomUUID(),
          placement_id: item.payload.placementId,
          user_id: userId,
          entry_date: item.payload.entryDate,
          tasks_performed: item.payload.tasksPerformed,
          projects_handled: item.payload.projectsHandled,
          skills_learned: item.payload.skillsLearned,
          technologies_used: item.payload.technologiesUsed,
          problems_encountered: item.payload.problemsEncountered,
          solutions_taken: item.payload.solutionsTaken,
          daily_reflections: item.payload.dailyReflections,
          visibility: item.payload.visibility,
          shared_at: item.payload.visibility === 'shareable' ? new Date().toISOString() : null,
          version: 1,
        });

        if (error) {
          if (!isLikelyNetworkError(error)) {
            firstError = firstError ?? error.message;
          }
          continue;
        }
      }

      await removePendingJournal(item.id);
      syncedJournals += 1;
    } catch (err) {
      if (!isLikelyNetworkError(err)) {
        firstError = firstError ?? (err instanceof Error ? err.message : 'Journal sync failed.');
      }
    }
  }

  return { syncedPunches, syncedJournals, conflictsDetected, error: firstError };
}

export function useOfflineSync() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingPunchCount, setPendingPunchCount] = useState(0);
  const [pendingJournalCount, setPendingJournalCount] = useState(0);
  const [conflicts, setConflicts] = useState<JournalConflictItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const refreshCounts = useCallback(async () => {
    if (!user) {
      setPendingPunchCount(0);
      setPendingJournalCount(0);
      setConflicts([]);
      return;
    }
    const [punches, journals, conflictItems] = await Promise.all([
      listPendingPunches(user.id),
      listPendingJournals(user.id),
      listJournalConflicts(user.id),
    ]);
    setPendingPunchCount(punches.length);
    setPendingJournalCount(journals.length);
    setConflicts(conflictItems);
  }, [user]);

  const syncNow = useCallback(async () => {
    if (!user || syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    syncingRef.current = true;
    setIsSyncing(true);
    setLastSyncError(null);
    try {
      const result = await syncOfflineOutbox(user.id);
      if (result.error) {
        setLastSyncError(result.error);
      }
      if (result.syncedPunches > 0) {
        await queryClient.invalidateQueries({ queryKey: ['attendance'] });
        await queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      }
      if (result.syncedJournals > 0) {
        await queryClient.invalidateQueries({ queryKey: ['journal'] });
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
      await refreshCounts();
    }
  }, [user, queryClient, refreshCounts]);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts]);

  useEffect(() => {
    const onOutboxChange = () => {
      void refreshCounts();
    };
    const onOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow();
      }
    };

    window.addEventListener(OUTBOX_CHANGED_EVENT, onOutboxChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener(OUTBOX_CHANGED_EVENT, onOutboxChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshCounts, syncNow]);

  // Auto-replay on initial load if online with queued items
  useEffect(() => {
    if (isOnline && user && (pendingPunchCount > 0 || pendingJournalCount > 0)) {
      void syncNow();
    }
  }, [isOnline, user, pendingPunchCount, pendingJournalCount, syncNow]);

  return {
    isOnline,
    pendingPunchCount,
    pendingJournalCount,
    totalPending: pendingPunchCount + pendingJournalCount,
    conflicts,
    conflictCount: conflicts.length,
    isSyncing,
    lastSyncError,
    syncNow,
  };
}
