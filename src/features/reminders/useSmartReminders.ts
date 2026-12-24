import {
  DEFAULT_TIMEZONE,
  evaluateDueReminders,
  toLocalDateString,
} from '@shared/domain';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/app/auth-context';
import { usePlacementAttendance } from '@/features/attendance/api';
import { usePlacementJournalEntries } from '@/features/journal/api';
import type { PlacementWithSchedule } from '@/features/placements/types';
import {
  loadFiredReminderKeys,
  loadReminderPreferences,
  markReminderFired,
  REMINDERS_CHANGED_EVENT,
} from './storage';

function getLocalMinutesAndIsoDay(timezone: string): {
  nowLocalMinutes: number;
  dayOfWeekIso: number;
  todayLocalDate: string;
} {
  const now = new Date();
  const todayLocalDate = toLocalDateString(now.toISOString(), timezone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const dayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  return {
    nowLocalMinutes: hour * 60 + minute,
    dayOfWeekIso: dayMap[weekday] ?? 1,
    todayLocalDate,
  };
}

/**
 * Lightweight background runner mounted in AppShell.
 * Evaluates Smart Reminders once per minute and dispatches Browser Notifications
 * (when permitted) + calm in-app Sonner toasts, silenced on weekends & PH holidays.
 */
export function useSmartRemindersRunner(activePlacement: PlacementWithSchedule | null): void {
  const { user } = useAuth();
  const { data: bundle } = usePlacementAttendance(activePlacement);
  const { data: journalEntries = [] } = usePlacementJournalEntries(activePlacement?.id ?? null);

  useEffect(() => {
    if (!user?.id || !activePlacement?.activeSchedule || !bundle) return;
    const schedule = activePlacement.activeSchedule;
    const timezone = activePlacement.timezone || DEFAULT_TIMEZONE;

    const runCheck = () => {
      const prefs = loadReminderPreferences(user.id);
      if (!prefs.enabled) return;

      const { nowLocalMinutes, dayOfWeekIso, todayLocalDate } = getLocalMinutesAndIsoDay(timezone);
      const isHoliday = bundle.holidays.some((h) => h.holidayDate === todayLocalDate);
      const hasTodayJournal = journalEntries.some((j) => j.entry_date === todayLocalDate);
      const firedKeys = loadFiredReminderKeys(user.id, todayLocalDate);

      const due = evaluateDueReminders({
        prefs,
        nowLocalMinutes,
        dayOfWeekIso,
        workingDays: schedule.work_days,
        isHoliday,
        scheduledStartTime: schedule.scheduled_start_time,
        scheduledEndTime: schedule.scheduled_end_time,
        shiftStatus: bundle.summary.currentShiftState.status,
        hasTodayJournal,
        firedKeys,
        todayLocalDate,
      });

      for (const item of due) {
        markReminderFired(user.id, todayLocalDate, item.key);
        toast(item.title, { description: item.body });

        if (
          prefs.browserNotifications &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(item.title, {
              body: item.body,
              icon: '/icons/icon-192.png',
              tag: item.key,
            });
          } catch {
            // Ignore notification construction errors on restricted mobile browsers
          }
        }
      }
    };

    runCheck();
    const id = window.setInterval(runCheck, 60_000);
    window.addEventListener(REMINDERS_CHANGED_EVENT, runCheck);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(REMINDERS_CHANGED_EVENT, runCheck);
    };
  }, [user?.id, activePlacement, bundle, journalEntries]);
}
