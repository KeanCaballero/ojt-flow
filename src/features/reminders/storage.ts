import {
  DEFAULT_REMINDER_PREFERENCES,
  type SmartReminderPreferences,
} from '@shared/domain';

const PREFS_KEY_PREFIX = 'ojt-flow-reminders:';
const FIRED_KEY_PREFIX = 'ojt-flow-reminders-fired:';
export const REMINDERS_CHANGED_EVENT = 'ojt-flow-reminders-changed';

export function loadReminderPreferences(userId: string | undefined): SmartReminderPreferences {
  if (!userId || typeof localStorage === 'undefined') {
    return { ...DEFAULT_REMINDER_PREFERENCES };
  }
  try {
    const raw = localStorage.getItem(`${PREFS_KEY_PREFIX}${userId}`);
    if (!raw) return { ...DEFAULT_REMINDER_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<SmartReminderPreferences>;
    return { ...DEFAULT_REMINDER_PREFERENCES, ...parsed };
  } catch {
    return { ...DEFAULT_REMINDER_PREFERENCES };
  }
}

export function saveReminderPreferences(
  userId: string | undefined,
  prefs: SmartReminderPreferences,
): void {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${PREFS_KEY_PREFIX}${userId}`, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(REMINDERS_CHANGED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFiredReminderKeys(userId: string, todayLocalDate: string): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(`${FIRED_KEY_PREFIX}${userId}:${todayLocalDate}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function markReminderFired(userId: string, todayLocalDate: string, key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const set = loadFiredReminderKeys(userId, todayLocalDate);
    set.add(key);
    localStorage.setItem(
      `${FIRED_KEY_PREFIX}${userId}:${todayLocalDate}`,
      JSON.stringify(Array.from(set)),
    );
  } catch {
    // Ignore storage quota errors
  }
}
