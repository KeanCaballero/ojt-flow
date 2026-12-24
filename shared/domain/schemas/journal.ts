import { z } from 'zod';
import { JOURNAL_VISIBILITIES } from '../attendance/types';

export const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_ATTACHMENTS_PER_ENTRY = 3;
export const ALLOWED_ATTACHMENT_MIMES = [
  'image/webp',
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export type AllowedAttachmentMime = (typeof ALLOWED_ATTACHMENT_MIMES)[number];

export function normalizeTagList(tags: readonly string[], maxTags = 15): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 48);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxTags) break;
  }
  return result;
}

const tagArraySchema = z
  .array(z.string())
  .default([])
  .transform((arr) => normalizeTagList(arr));

export const dailyAccomplishmentSchema = z.object({
  placementId: z.string().uuid(),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  tasksPerformed: z.string().trim().max(5000).default(''),
  projectsHandled: tagArraySchema,
  skillsLearned: tagArraySchema,
  technologiesUsed: tagArraySchema,
  problemsEncountered: z.string().trim().max(3000).default(''),
  solutionsTaken: z.string().trim().max(3000).default(''),
  dailyReflections: z.string().trim().max(3000).default(''),
  visibility: z.enum(JOURNAL_VISIBILITIES).default('private'),
});

export type DailyAccomplishmentInput = z.infer<typeof dailyAccomplishmentSchema>;

export interface AttachmentValidationResult {
  valid: boolean;
  error: string | null;
}

export function validateAttachmentMeta(input: {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  existingCount: number;
}): AttachmentValidationResult {
  if (input.existingCount >= MAX_ATTACHMENTS_PER_ENTRY) {
    return {
      valid: false,
      error: `Maximum of ${MAX_ATTACHMENTS_PER_ENTRY} attachments per journal entry reached.`,
    };
  }
  if (!ALLOWED_ATTACHMENT_MIMES.includes(input.mimeType as AllowedAttachmentMime)) {
    return {
      valid: false,
      error: 'Unsupported file type. Upload a WebP, JPEG, PNG image, or PDF.',
    };
  }
  if (input.fileSizeBytes <= 0 || input.fileSizeBytes > ATTACHMENT_MAX_BYTES) {
    return {
      valid: false,
      error: 'File must be 2 MB or smaller.',
    };
  }
  if (!input.fileName.trim()) {
    return {
      valid: false,
      error: 'File name is required.',
    };
  }
  return { valid: true, error: null };
}

export function buildAttachmentStoragePath(input: {
  userId: string;
  placementId: string;
  accomplishmentId: string;
  fileId: string;
  fileName: string;
}): string {
  const safeName = input.fileName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  const finalName = safeName.length > 0 ? safeName : 'attachment';
  return `${input.userId}/${input.placementId}/${input.accomplishmentId}/${input.fileId}-${finalName}`;
}
