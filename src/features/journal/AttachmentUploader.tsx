import { MAX_ATTACHMENTS_PER_ENTRY } from '@shared/domain';
import { FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  useDeleteAttachmentMutation,
  useSignedAttachmentUrl,
  useUploadAttachmentMutation,
  type AccomplishmentAttachmentRow,
} from './api';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function AttachmentItem({
  attachment,
  onDelete,
  deleting,
}: {
  attachment: AccomplishmentAttachmentRow;
  onDelete: () => void;
  deleting: boolean;
}) {
  const { data: signedUrl } = useSignedAttachmentUrl(attachment.storage_path);
  const isPdf = attachment.mime_type === 'application/pdf';

  return (
    <li className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-xs">
      <div className="flex min-w-0 items-center gap-2.5">
        {!isPdf && signedUrl ? (
          <a
            href={signedUrl}
            target="_blank"
            rel="noreferrer"
            className="h-10 w-10 shrink-0 overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
          >
            <img
              src={signedUrl}
              alt={attachment.file_name}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </a>
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-subtle)] text-[var(--accent-primary)]">
            {isPdf ? (
              <FileText className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
        )}

        <div className="min-w-0">
          {signedUrl ? (
            <a
              href={signedUrl}
              target="_blank"
              rel="noreferrer"
              className="block truncate font-medium text-[var(--text-primary)] underline-offset-2 hover:underline"
            >
              {attachment.file_name}
            </a>
          ) : (
            <p className="truncate font-medium text-[var(--text-primary)]">{attachment.file_name}</p>
          )}
          <p className="tabular-nums text-[11px] text-[var(--text-muted)]">
            {formatBytes(attachment.file_size_bytes)} • {isPdf ? 'PDF' : 'Image'}
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Delete ${attachment.file_name}`}
        onClick={onDelete}
        disabled={deleting}
      >
        <Trash2 className="h-3.5 w-3.5 text-[var(--status-flagged-fg)]" aria-hidden="true" />
      </Button>
    </li>
  );
}

export interface AttachmentUploaderProps {
  placementId: string;
  accomplishmentId: string | null;
  attachments: AccomplishmentAttachmentRow[];
}

export function AttachmentUploader({
  placementId,
  accomplishmentId,
  attachments,
}: AttachmentUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const uploadMutation = useUploadAttachmentMutation(placementId);
  const deleteMutation = useDeleteAttachmentMutation(placementId);

  const remaining = Math.max(0, MAX_ATTACHMENTS_PER_ENTRY - attachments.length);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !accomplishmentId) return;

    setStatusMsg(null);
    try {
      const res = await uploadMutation.mutateAsync({
        accomplishmentId,
        file,
        existingCount: attachments.length,
      });
      setStatusMsg({
        kind: 'ok',
        text: res.wasCompressed
          ? 'Uploaded & auto-compressed to WebP.'
          : 'Proof file uploaded securely.',
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to upload attachment.',
      });
    }
  };

  const handleDelete = async (attachment: AccomplishmentAttachmentRow) => {
    setStatusMsg(null);
    try {
      await deleteMutation.mutateAsync(attachment);
      setStatusMsg({ kind: 'ok', text: 'Attachment removed.' });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete attachment.',
      });
    }
  };

  return (
    <div className="space-y-2.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Paperclip className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <p className="text-xs font-semibold">
            Proof Attachments ({attachments.length}/{MAX_ATTACHMENTS_PER_ENTRY})
          </p>
        </div>
        <span className="text-[11px] text-[var(--text-muted)]">
          Images auto-compress to WebP • Max 2 MB • Private storage
        </span>
      </div>

      {!accomplishmentId ? (
        <p className="text-xs text-[var(--text-secondary)]">
          Save this journal entry first to attach up to 3 screenshots, work photos, or PDFs.
        </p>
      ) : (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/webp,image/jpeg,image/png,application/pdf"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />

          {attachments.length > 0 && (
            <ul className="space-y-2">
              {attachments.map((att) => (
                <AttachmentItem
                  key={att.id}
                  attachment={att}
                  deleting={deleteMutation.isPending}
                  onDelete={() => void handleDelete(att)}
                />
              ))}
            </ul>
          )}

          {remaining > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={uploadMutation.isPending}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {uploadMutation.isPending
                ? 'Compressing & uploading…'
                : `Add proof file (${remaining} left)`}
            </Button>
          )}

          {statusMsg && (
            <p
              role={statusMsg.kind === 'err' ? 'alert' : 'status'}
              className={`rounded-[8px] px-2.5 py-1.5 text-xs font-medium ${
                statusMsg.kind === 'err'
                  ? 'bg-[var(--status-flagged-bg)] text-[var(--status-flagged-fg)]'
                  : 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]'
              }`}
            >
              {statusMsg.text}
            </p>
          )}
        </>
      )}
    </div>
  );
}
