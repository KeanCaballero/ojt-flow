import { describe, expect, it } from 'vitest';
import {
  ATTACHMENT_MAX_BYTES,
  buildAttachmentStoragePath,
  dailyAccomplishmentSchema,
  MAX_ATTACHMENTS_PER_ENTRY,
  normalizeTagList,
  validateAttachmentMeta,
} from '../../shared/domain/schemas/journal';

describe('M4 Accomplishment Journal pure-TS domain & attachment validation', () => {
  it('defaults visibility to private and trims text fields', () => {
    const parsed = dailyAccomplishmentSchema.parse({
      placementId: '00000000-0000-4000-8000-000000000001',
      entryDate: '2026-03-10',
      tasksPerformed: '  Built attendance audit drawer  ',
      projectsHandled: ['OJT Flow', 'ojt flow', '  '],
      skillsLearned: ['TypeScript', 'RLS'],
      technologiesUsed: ['React 19', 'Tailwind v4'],
      problemsEncountered: '  None  ',
      solutionsTaken: '  Followed TDD  ',
      dailyReflections: '  Smooth progress  ',
    });

    expect(parsed.visibility).toBe('private');
    expect(parsed.tasksPerformed).toBe('Built attendance audit drawer');
    expect(parsed.projectsHandled).toEqual(['OJT Flow']);
  });

  it('deduplicates tags case-insensitively while preserving first casing and limits to 15 tags', () => {
    const raw = [
      ' React ',
      'react',
      'TypeScript',
      '',
      '   ',
      'Supabase',
      'SUPABASE',
      'Tailwind',
    ];
    expect(normalizeTagList(raw)).toEqual(['React', 'TypeScript', 'Supabase', 'Tailwind']);

    const twenty = Array.from({ length: 20 }, (_, i) => `Skill-${i + 1}`);
    expect(normalizeTagList(twenty)).toHaveLength(15);
  });

  it('validates attachment mime types, 2 MB ceiling, and max 3 attachments per entry', () => {
    expect(ATTACHMENT_MAX_BYTES).toBe(2 * 1024 * 1024);
    expect(MAX_ATTACHMENTS_PER_ENTRY).toBe(3);

    expect(
      validateAttachmentMeta({
        fileName: 'screenshot.webp',
        mimeType: 'image/webp',
        fileSizeBytes: 512_000,
        existingCount: 2,
      }).valid,
    ).toBe(true);

    const tooMany = validateAttachmentMeta({
      fileName: 'extra.png',
      mimeType: 'image/png',
      fileSizeBytes: 100_000,
      existingCount: 3,
    });
    expect(tooMany.valid).toBe(false);
    expect(tooMany.error).toMatch(/maximum of 3/i);

    const tooLarge = validateAttachmentMeta({
      fileName: 'huge.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: ATTACHMENT_MAX_BYTES + 1,
      existingCount: 0,
    });
    expect(tooLarge.valid).toBe(false);
    expect(tooLarge.error).toMatch(/2 MB/i);

    const badMime = validateAttachmentMeta({
      fileName: 'script.exe',
      mimeType: 'application/x-msdownload',
      fileSizeBytes: 1024,
      existingCount: 0,
    });
    expect(badMime.valid).toBe(false);
  });

  it('builds RLS-compliant 4-segment storage paths matching migration 005 regex', () => {
    const path = buildAttachmentStoragePath({
      userId: '11111111-1111-4111-8111-111111111111',
      placementId: '22222222-2222-4222-8222-222222222222',
      accomplishmentId: '33333333-3333-4333-8333-333333333333',
      fileId: '44444444-4444-4444-8444-444444444444',
      fileName: 'My Work Proof (Final)!!.webp',
    });

    const rlsRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[^/]+$/;

    expect(path).toMatch(rlsRegex);
    expect(path.endsWith('.webp')).toBe(true);
    expect(path).not.toContain(' ');
  });
});
