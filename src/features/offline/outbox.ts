import type {
  DailyAccomplishmentInput,
  EventType,
  JournalConflictSnapshot,
} from '@shared/domain';

const DB_NAME = 'ojt-flow-offline-db';
const DB_VERSION = 2;
const STORE_PUNCHES = 'pending_punches';
const STORE_JOURNALS = 'pending_journals';
const STORE_CONFLICTS = 'journal_conflicts';

export const OUTBOX_CHANGED_EVENT = 'ojt-flow-outbox-changed';

export interface PendingPunchItem {
  clientEventId: string;
  userId: string;
  placementId: string;
  eventType: EventType;
  clientRecordedAt: string;
  capturedLocalDate: string;
  notes: string | null;
  queuedAt: string;
}

export interface PendingJournalItem {
  id: string; // `${placementId}:${entryDate}`
  userId: string;
  placementId: string;
  entryDate: string;
  existingId: string | null;
  existingVersion: number | null;
  payload: DailyAccomplishmentInput;
  queuedAt: string;
}

export interface JournalConflictItem {
  id: string; // `${placementId}:${entryDate}`
  userId: string;
  placementId: string;
  entryId: string;
  entryDate: string;
  serverVersion: number;
  serverUpdatedAt: string | null;
  localSnapshot: JournalConflictSnapshot;
  serverSnapshot: JournalConflictSnapshot;
  detectedAt: string;
}

// Graceful in-memory fallback when IndexedDB is unavailable (e.g., private mode / JSDOM tests)
const memoryPunches = new Map<string, PendingPunchItem>();
const memoryJournals = new Map<string, PendingJournalItem>();
const memoryConflicts = new Map<string, JournalConflictItem>();

function notifyOutboxChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(OUTBOX_CHANGED_EVENT));
  }
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PUNCHES)) {
        const store = db.createObjectStore(STORE_PUNCHES, { keyPath: 'clientEventId' });
        store.createIndex('userId', 'userId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_JOURNALS)) {
        const store = db.createObjectStore(STORE_JOURNALS, { keyPath: 'id' });
        store.createIndex('userId', 'userId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CONFLICTS)) {
        const store = db.createObjectStore(STORE_CONFLICTS, { keyPath: 'id' });
        store.createIndex('userId', 'userId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
    });
  } finally {
    db.close();
  }
}

export async function enqueuePendingPunch(item: PendingPunchItem): Promise<void> {
  if (!hasIndexedDb()) {
    memoryPunches.set(item.clientEventId, item);
    notifyOutboxChanged();
    return;
  }
  await runTx(STORE_PUNCHES, 'readwrite', (store) => store.put(item));
  notifyOutboxChanged();
}

export async function listPendingPunches(
  userId: string,
  placementId?: string,
): Promise<PendingPunchItem[]> {
  let rows: PendingPunchItem[];
  if (!hasIndexedDb()) {
    rows = Array.from(memoryPunches.values()).filter((r) => r.userId === userId);
  } else {
    rows = await runTx<PendingPunchItem[]>(STORE_PUNCHES, 'readonly', (store) =>
      store.index('userId').getAll(IDBKeyRange.only(userId)),
    );
  }
  return rows
    .filter((r) => (!placementId ? true : r.placementId === placementId))
    .sort((a, b) => Date.parse(a.clientRecordedAt) - Date.parse(b.clientRecordedAt));
}

export async function removePendingPunches(clientEventIds: string[]): Promise<void> {
  if (clientEventIds.length === 0) return;
  if (!hasIndexedDb()) {
    for (const id of clientEventIds) {
      memoryPunches.delete(id);
    }
    notifyOutboxChanged();
    return;
  }
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PUNCHES, 'readwrite');
      const store = tx.objectStore(STORE_PUNCHES);
      for (const id of clientEventIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to remove pending punches'));
    });
  } finally {
    db.close();
  }
  notifyOutboxChanged();
}

export async function enqueuePendingJournal(item: PendingJournalItem): Promise<void> {
  if (!hasIndexedDb()) {
    memoryJournals.set(item.id, item);
    notifyOutboxChanged();
    return;
  }
  await runTx(STORE_JOURNALS, 'readwrite', (store) => store.put(item));
  notifyOutboxChanged();
}

export async function listPendingJournals(
  userId: string,
  placementId?: string,
): Promise<PendingJournalItem[]> {
  let rows: PendingJournalItem[];
  if (!hasIndexedDb()) {
    rows = Array.from(memoryJournals.values()).filter((r) => r.userId === userId);
  } else {
    rows = await runTx<PendingJournalItem[]>(STORE_JOURNALS, 'readonly', (store) =>
      store.index('userId').getAll(IDBKeyRange.only(userId)),
    );
  }
  return rows
    .filter((r) => (!placementId ? true : r.placementId === placementId))
    .sort((a, b) => Date.parse(a.queuedAt) - Date.parse(b.queuedAt));
}

export async function removePendingJournal(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memoryJournals.delete(id);
    notifyOutboxChanged();
    return;
  }
  await runTx(STORE_JOURNALS, 'readwrite', (store) => store.delete(id));
  notifyOutboxChanged();
}

export async function saveJournalConflict(item: JournalConflictItem): Promise<void> {
  if (!hasIndexedDb()) {
    memoryConflicts.set(item.id, item);
    notifyOutboxChanged();
    return;
  }
  await runTx(STORE_CONFLICTS, 'readwrite', (store) => store.put(item));
  notifyOutboxChanged();
}

export async function listJournalConflicts(userId: string): Promise<JournalConflictItem[]> {
  let rows: JournalConflictItem[];
  if (!hasIndexedDb()) {
    rows = Array.from(memoryConflicts.values()).filter((r) => r.userId === userId);
  } else {
    rows = await runTx<JournalConflictItem[]>(STORE_CONFLICTS, 'readonly', (store) =>
      store.index('userId').getAll(IDBKeyRange.only(userId)),
    );
  }
  return rows.sort((a, b) => Date.parse(b.detectedAt) - Date.parse(a.detectedAt));
}

export async function removeJournalConflict(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memoryConflicts.delete(id);
    notifyOutboxChanged();
    return;
  }
  await runTx(STORE_CONFLICTS, 'readwrite', (store) => store.delete(id));
  notifyOutboxChanged();
}

export async function clearUserOfflineData(userId: string): Promise<void> {
  const [punches, journals, conflicts] = await Promise.all([
    listPendingPunches(userId),
    listPendingJournals(userId),
    listJournalConflicts(userId),
  ]);
  await removePendingPunches(punches.map((p) => p.clientEventId));
  for (const j of journals) {
    await removePendingJournal(j.id);
  }
  for (const c of conflicts) {
    await removeJournalConflict(c.id);
  }

  // Clear localStorage journal drafts on sign-out (Q3 multi-account zero-leak guard)
  if (typeof localStorage !== 'undefined') {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('ojt-flow-journal-draft:')) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        localStorage.removeItem(k);
      }
    } catch {
      // Ignore storage access errors
    }
  }
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  return /failed to fetch|networkerror|network request failed|load failed|failed to send a request to the edge function|fetcherror|offline/i.test(
    msg,
  );
}
