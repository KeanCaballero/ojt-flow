import {
  buildAttachmentStoragePath,
  dailyAccomplishmentSchema,
  validateAttachmentMeta,
  type DailyAccomplishmentInput,
} from '@shared/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/app/auth-context';
import { enqueuePendingJournal, isLikelyNetworkError } from '@/features/offline/outbox';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';
import { prepareAttachmentFile } from './compress';

export type DailyAccomplishmentRow = Database['public']['Tables']['daily_accomplishments']['Row'];
export type AccomplishmentAttachmentRow =
  Database['public']['Tables']['accomplishment_attachments']['Row'];

export interface JournalEntryWithAttachments extends DailyAccomplishmentRow {
  attachments: AccomplishmentAttachmentRow[];
}

export function usePlacementJournalEntries(placementId: string | null) {
  const { user } = useAuth();

  return useQuery<JournalEntryWithAttachments[]>({
    queryKey: ['journal', placementId],
    enabled: Boolean(user && placementId),
    staleTime: 15_000,
    queryFn: async () => {
      if (!placementId) return [];
      const supabase = getSupabaseClient();

      const { data: entries, error: entriesErr } = await supabase
        .from('daily_accomplishments')
        .select('*')
        .eq('placement_id', placementId)
        .order('entry_date', { ascending: false });

      if (entriesErr) throw entriesErr;
      if (!entries || entries.length === 0) return [];

      const entryIds = entries.map((e) => e.id);
      const { data: attachments, error: attErr } = await supabase
        .from('accomplishment_attachments')
        .select('*')
        .in('accomplishment_id', entryIds)
        .order('created_at', { ascending: true });

      if (attErr) throw attErr;

      const byEntry = new Map<string, AccomplishmentAttachmentRow[]>();
      for (const att of attachments ?? []) {
        const list = byEntry.get(att.accomplishment_id) ?? [];
        list.push(att);
        byEntry.set(att.accomplishment_id, list);
      }

      return entries.map((entry) => ({
        ...entry,
        attachments: byEntry.get(entry.id) ?? [],
      }));
    },
  });
}

export function useSaveJournalEntryMutation(placementId: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      data: DailyAccomplishmentInput;
      existingId?: string | null;
      existingVersion?: number | null;
    }) => {
      if (!user || !placementId) {
        throw new Error('Authentication and an active placement are required.');
      }

      const parsed = dailyAccomplishmentSchema.safeParse(input.data);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Invalid journal entry.');
      }

      const queueOffline = async () => {
        await enqueuePendingJournal({
          id: `${parsed.data.placementId}:${parsed.data.entryDate}`,
          userId: user.id,
          placementId: parsed.data.placementId,
          entryDate: parsed.data.entryDate,
          existingId: input.existingId ?? null,
          existingVersion: input.existingVersion ?? null,
          payload: parsed.data,
          queuedAt: new Date().toISOString(),
        });
        return {
          entry_date: parsed.data.entryDate,
          version: (input.existingVersion ?? 0) + 1,
          queuedOffline: true,
        };
      };

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return queueOffline();
      }

      const supabase = getSupabaseClient();

      if (input.existingId && input.existingVersion) {
        const { data: updated, error } = await supabase
          .from('daily_accomplishments')
          .update({
            tasks_performed: parsed.data.tasksPerformed,
            projects_handled: parsed.data.projectsHandled,
            skills_learned: parsed.data.skillsLearned,
            technologies_used: parsed.data.technologiesUsed,
            problems_encountered: parsed.data.problemsEncountered,
            solutions_taken: parsed.data.solutionsTaken,
            daily_reflections: parsed.data.dailyReflections,
            visibility: parsed.data.visibility,
            version: input.existingVersion + 1,
          })
          .eq('id', input.existingId)
          .select('*')
          .single();

        if (error) {
          if (isLikelyNetworkError(error)) {
            return queueOffline();
          }
          if (error.message.includes('version_conflict')) {
            throw new Error(
              'This entry was updated on another device. Refresh to load the latest version.',
            );
          }
          throw new Error(error.message);
        }
        return { ...updated, queuedOffline: false };
      }

      const { data: inserted, error } = await supabase
        .from('daily_accomplishments')
        .insert({
          client_entry_id: crypto.randomUUID(),
          placement_id: parsed.data.placementId,
          user_id: user.id,
          entry_date: parsed.data.entryDate,
          tasks_performed: parsed.data.tasksPerformed,
          projects_handled: parsed.data.projectsHandled,
          skills_learned: parsed.data.skillsLearned,
          technologies_used: parsed.data.technologiesUsed,
          problems_encountered: parsed.data.problemsEncountered,
          solutions_taken: parsed.data.solutionsTaken,
          daily_reflections: parsed.data.dailyReflections,
          visibility: parsed.data.visibility,
          shared_at: parsed.data.visibility === 'shareable' ? new Date().toISOString() : null,
          version: 1,
        })
        .select('*')
        .single();

      if (error) {
        if (isLikelyNetworkError(error)) {
          return queueOffline();
        }
        throw new Error(error.message);
      }
      return { ...inserted, queuedOffline: false };
    },
    onSuccess: async () => {
      if (placementId) {
        await queryClient.invalidateQueries({ queryKey: ['journal', placementId] });
      }
    },
  });
}

export function useUploadAttachmentMutation(placementId: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      accomplishmentId: string;
      file: File;
      existingCount: number;
    }) => {
      if (!user || !placementId) {
        throw new Error('Authentication and an active placement are required.');
      }

      const prepared = await prepareAttachmentFile(input.file);
      const check = validateAttachmentMeta({
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        fileSizeBytes: prepared.fileSizeBytes,
        existingCount: input.existingCount,
      });

      if (!check.valid) {
        throw new Error(check.error ?? 'Attachment validation failed.');
      }

      const storagePath = buildAttachmentStoragePath({
        userId: user.id,
        placementId,
        accomplishmentId: input.accomplishmentId,
        fileId: crypto.randomUUID(),
        fileName: prepared.fileName,
      });

      const supabase = getSupabaseClient();
      const { error: uploadErr } = await supabase.storage
        .from('ojt-attachments')
        .upload(storagePath, prepared.blob, {
          contentType: prepared.mimeType,
          upsert: false,
        });

      if (uploadErr) {
        throw new Error(uploadErr.message || 'Failed to upload file to private storage.');
      }

      const { data: row, error: dbErr } = await supabase
        .from('accomplishment_attachments')
        .insert({
          accomplishment_id: input.accomplishmentId,
          user_id: user.id,
          storage_bucket: 'ojt-attachments',
          storage_path: storagePath,
          file_name: prepared.fileName,
          mime_type: prepared.mimeType,
          file_size_bytes: prepared.fileSizeBytes,
        })
        .select('*')
        .single();

      if (dbErr) {
        // Best-effort cleanup if DB insert failed
        await supabase.storage.from('ojt-attachments').remove([storagePath]);
        throw new Error(dbErr.message || 'Failed to register attachment.');
      }

      return { row, wasCompressed: prepared.wasCompressed };
    },
    onSuccess: async () => {
      if (placementId) {
        await queryClient.invalidateQueries({ queryKey: ['journal', placementId] });
      }
    },
  });
}

export function useDeleteAttachmentMutation(placementId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (attachment: AccomplishmentAttachmentRow) => {
      const supabase = getSupabaseClient();
      const { error: dbErr } = await supabase
        .from('accomplishment_attachments')
        .delete()
        .eq('id', attachment.id);

      if (dbErr) throw new Error(dbErr.message);

      await supabase.storage.from('ojt-attachments').remove([attachment.storage_path]);
    },
    onSuccess: async () => {
      if (placementId) {
        await queryClient.invalidateQueries({ queryKey: ['journal', placementId] });
      }
    },
  });
}

export function useSignedAttachmentUrl(storagePath: string | null) {
  return useQuery({
    queryKey: ['signed-attachment', storagePath],
    enabled: Boolean(storagePath),
    staleTime: 4 * 60 * 1000, // 4 min (URLs valid for 5 min)
    queryFn: async () => {
      if (!storagePath) return null;
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.storage
        .from('ojt-attachments')
        .createSignedUrl(storagePath, 300);
      if (error) return null;
      return data.signedUrl;
    },
  });
}
