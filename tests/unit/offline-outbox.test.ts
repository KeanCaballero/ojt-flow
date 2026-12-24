import { describe, expect, it } from 'vitest';
import {
  clearUserOfflineData,
  enqueuePendingJournal,
  enqueuePendingPunch,
  isLikelyNetworkError,
  listPendingJournals,
  listPendingPunches,
  removePendingJournal,
  removePendingPunches,
} from '../../src/features/offline/outbox';

describe('M6 User-Scoped Offline Outbox & Multi-Account Isolation', () => {
  it('isolates queued punches and journals strictly by userId and clears cleanly on sign-out', async () => {
    const userA = '11111111-1111-4111-8111-111111111111';
    const userB = '22222222-2222-4222-8222-222222222222';
    const placementId = '33333333-3333-4333-8333-333333333333';

    await clearUserOfflineData(userA);
    await clearUserOfflineData(userB);

    await enqueuePendingPunch({
      clientEventId: 'aaaa1111-1111-4111-8111-111111111111',
      userId: userA,
      placementId,
      eventType: 'time_in',
      clientRecordedAt: '2026-03-10T00:00:00.000Z',
      capturedLocalDate: '2026-03-10',
      notes: null,
      queuedAt: '2026-03-10T00:00:01.000Z',
    });

    await enqueuePendingPunch({
      clientEventId: 'bbbb2222-2222-4222-8222-222222222222',
      userId: userB,
      placementId,
      eventType: 'time_in',
      clientRecordedAt: '2026-03-10T01:00:00.000Z',
      capturedLocalDate: '2026-03-10',
      notes: null,
      queuedAt: '2026-03-10T01:00:01.000Z',
    });

    await enqueuePendingJournal({
      id: `${placementId}:2026-03-10`,
      userId: userA,
      placementId,
      entryDate: '2026-03-10',
      existingId: null,
      existingVersion: null,
      payload: {
        placementId,
        entryDate: '2026-03-10',
        tasksPerformed: 'Worked offline on commute',
        projectsHandled: ['OJT Flow'],
        skillsLearned: ['PWA'],
        technologiesUsed: ['IndexedDB'],
        problemsEncountered: '',
        solutionsTaken: '',
        dailyReflections: '',
        visibility: 'private',
      },
      queuedAt: '2026-03-10T09:00:00.000Z',
    });

    const aPunches = await listPendingPunches(userA);
    const bPunches = await listPendingPunches(userB);
    expect(aPunches).toHaveLength(1);
    expect(bPunches).toHaveLength(1);
    expect(aPunches[0]?.userId).toBe(userA);
    expect(bPunches[0]?.userId).toBe(userB);

    const aJournals = await listPendingJournals(userA);
    const bJournals = await listPendingJournals(userB);
    expect(aJournals).toHaveLength(1);
    expect(bJournals).toHaveLength(0);

    // Clearing User A on sign-out MUST NOT wipe User B
    await clearUserOfflineData(userA);
    expect(await listPendingPunches(userA)).toHaveLength(0);
    expect(await listPendingJournals(userA)).toHaveLength(0);
    expect(await listPendingPunches(userB)).toHaveLength(1);

    await removePendingPunches(['bbbb2222-2222-4222-8222-222222222222']);
    expect(await listPendingPunches(userB)).toHaveLength(0);

    await removePendingJournal(`${placementId}:2026-03-10`);
  });

  it('distinguishes genuine network failures from server validation errors', () => {
    expect(isLikelyNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isLikelyNetworkError(new Error('NetworkError when attempting to fetch resource'))).toBe(true);
    expect(isLikelyNetworkError(new Error('Failed to send a request to the Edge Function'))).toBe(true);
    expect(isLikelyNetworkError(new Error('duplicate_cooldown'))).toBe(false);
    expect(isLikelyNetworkError(new Error('already_clocked_in'))).toBe(false);
  });
});
