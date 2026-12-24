import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  canLeaveOrganization,
  isValidAccountDeleteConfirmation,
  mergeJournalConflict,
} from '@shared/domain';
import { describe, expect, it } from 'vitest';
import {
  clearUserOfflineData,
  listJournalConflicts,
  removeJournalConflict,
  saveJournalConflict,
} from '@/features/offline/outbox';

describe('M11 Privacy, Account Deletion & Leave Organization guards', () => {
  it('enforces exact DELETE keyword confirmation for permanent account deletion', () => {
    expect(isValidAccountDeleteConfirmation('DELETE')).toBe(true);
    expect(isValidAccountDeleteConfirmation('  DELETE  ')).toBe(true);
    expect(isValidAccountDeleteConfirmation('delete')).toBe(false);
    expect(isValidAccountDeleteConfirmation('DELET')).toBe(false);
    expect(isValidAccountDeleteConfirmation('')).toBe(false);
  });

  it('blocks sole org_admin from leaving but allows interns, supervisors, and co-admins', () => {
    expect(canLeaveOrganization({ callerRole: 'org_admin', activeAdminCount: 1 }).allowed).toBe(
      false,
    );
    expect(canLeaveOrganization({ callerRole: 'org_admin', activeAdminCount: 2 }).allowed).toBe(
      true,
    );
    expect(canLeaveOrganization({ callerRole: 'intern', activeAdminCount: 1 }).allowed).toBe(true);
    expect(canLeaveOrganization({ callerRole: 'supervisor', activeAdminCount: 1 }).allowed).toBe(
      true,
    );
  });
});

describe('M11 Offline Journal Conflict Recovery', () => {
  it('merges differing server & local drafts without data loss, deduplicates tags, and preserves private default', () => {
    const merged = mergeJournalConflict(
      {
        tasksPerformed: 'Wrote offline unit tests for attendance engine.',
        projectsHandled: ['OJT Flow', 'Mobile PWA'],
        skillsLearned: ['vitest', 'Offline Sync'],
        technologiesUsed: ['TypeScript', 'IndexedDB'],
        problemsEncountered: 'Wi-Fi dropped during commute.',
        solutionsTaken: 'Queued save locally.',
        dailyReflections: 'Offline mode saved my notes.',
        visibility: 'private',
      },
      {
        tasksPerformed: 'Refactored DTR export query on laptop.',
        projectsHandled: ['ojt flow', 'Reports'],
        skillsLearned: ['Vitest', 'SQL'],
        technologiesUsed: ['typescript', 'PostgreSQL'],
        problemsEncountered: null,
        solutionsTaken: 'Verified lunch deductions.',
        dailyReflections: 'Refactored DTR export query on laptop.',
        visibility: 'shareable',
      },
    );

    expect(merged.tasksPerformed).toContain('Refactored DTR export query on laptop.');
    expect(merged.tasksPerformed).toContain('Wrote offline unit tests for attendance engine.');
    expect(merged.projectsHandled).toEqual(['ojt flow', 'Reports', 'Mobile PWA']);
    expect(merged.skillsLearned).toEqual(['Vitest', 'SQL', 'Offline Sync']);
    expect(merged.technologiesUsed).toEqual(['typescript', 'PostgreSQL', 'IndexedDB']);
    expect(merged.problemsEncountered).toBe('Wi-Fi dropped during commute.');
    expect(merged.visibility).toBe('private');
  });

  it('stores, lists, removes, and clears user-scoped journal conflicts in offline outbox', async () => {
    const userA = 'user-conflict-a';
    const userB = 'user-conflict-b';

    await saveJournalConflict({
      id: 'pl-1:2026-12-25',
      userId: userA,
      placementId: 'pl-1',
      entryId: 'entry-1',
      entryDate: '2026-12-25',
      serverVersion: 2,
      serverUpdatedAt: '2026-12-25T08:00:00Z',
      localSnapshot: {
        tasksPerformed: 'Offline task',
        projectsHandled: [],
        skillsLearned: [],
        technologiesUsed: [],
        problemsEncountered: null,
        solutionsTaken: null,
        dailyReflections: null,
        visibility: 'private',
      },
      serverSnapshot: {
        tasksPerformed: 'Server task',
        projectsHandled: [],
        skillsLearned: [],
        technologiesUsed: [],
        problemsEncountered: null,
        solutionsTaken: null,
        dailyReflections: null,
        visibility: 'private',
      },
      detectedAt: '2026-12-25T09:00:00Z',
    });

    expect(await listJournalConflicts(userA)).toHaveLength(1);
    expect(await listJournalConflicts(userB)).toHaveLength(0);

    await clearUserOfflineData(userA);
    expect(await listJournalConflicts(userA)).toHaveLength(0);

    await removeJournalConflict('pl-1:2026-12-25');
  });
});

describe('M11 Security & RLS Edge Function Static Audit', () => {
  it('privacy-manage authenticates JWT, scopes export queries to user.id, and enforces DELETE before deleteUser', () => {
    const src = readFileSync(
      resolve(process.cwd(), 'supabase/functions/privacy-manage/index.ts'),
      'utf8',
    );
    expect(src).toContain('userClient.auth.getUser()');
    expect(src).toContain(".eq('user_id', user.id)");
    expect(src).toContain("confirm_text.trim() !== 'DELETE'");
    expect(src).toContain('admin.auth.admin.deleteUser(user.id)');
  });

  it('org-manage leave_organization guards sole org_admin and detaches placements to Personal Mode', () => {
    const src = readFileSync(
      resolve(process.cwd(), 'supabase/functions/org-manage/index.ts'),
      'utf8',
    );
    expect(src).toContain("action: z.literal('leave_organization')");
    expect(src).toContain('service_detach_member_placements');
    expect(src).toContain('Assign another Organization Admin before leaving');
  });
});
