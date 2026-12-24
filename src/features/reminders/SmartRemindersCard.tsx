import {
  buildOjtScheduleIcs,
  DEFAULT_TIMEZONE,
  type SmartReminderPreferences,
} from '@shared/domain';
import { Bell, BellOff, CalendarPlus, CheckCircle2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { usePlacements } from '@/features/placements/api';
import { cn } from '@/lib/cn';
import { loadReminderPreferences, saveReminderPreferences } from './storage';

export function SmartRemindersCard() {
  const { user } = useAuth();
  const { data: placements = [] } = usePlacements();
  const activePlacement =
    placements.find((p) => p.is_primary && p.status !== 'archived') ??
    placements.find((p) => p.status !== 'archived') ??
    null;

  const [prefs, setPrefs] = useState<SmartReminderPreferences>(() =>
    loadReminderPreferences(user?.id),
  );
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () =>
      typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );

  useEffect(() => {
    setPrefs(loadReminderPreferences(user?.id));
  }, [user?.id]);

  const updatePref = <K extends keyof SmartReminderPreferences>(
    key: K,
    value: SmartReminderPreferences[K],
  ) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      saveReminderPreferences(user?.id, next);
      return next;
    });
  };

  const handleEnableBrowserNotif = async () => {
    if (typeof Notification === 'undefined') {
      toast.error('Browser notifications are not supported on this device.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      updatePref('browserNotifications', true);
      toast.success('Browser shift notifications enabled');
    } else {
      updatePref('browserNotifications', false);
      toast.error('Notification permission was not granted. In-app reminders remain active.');
    }
  };

  const handleDownloadIcs = () => {
    if (!activePlacement?.activeSchedule) {
      toast.error('Set up an active OJT placement schedule first.');
      return;
    }
    const sched = activePlacement.activeSchedule;
    const ics = buildOjtScheduleIcs({
      companyName: activePlacement.company_name,
      roleTitle: activePlacement.title,
      startDate: activePlacement.start_date,
      expectedEndDate: activePlacement.expected_end_date,
      scheduledStartTime: sched.scheduled_start_time,
      scheduledEndTime: sched.scheduled_end_time,
      workingDays: sched.work_days,
      timezone: activePlacement.timezone || DEFAULT_TIMEZONE,
      leadMinutes: prefs.timeInLeadMinutes,
    });

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ojt-schedule-${activePlacement.company_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('Calendar reminder file (.ics) downloaded');
  };

  return (
    <Card className="card-interactive">
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
              {prefs.enabled ? (
                <Bell className="h-4 w-4" aria-hidden="true" />
              ) : (
                <BellOff className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight">Smart Reminders</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-self-fg)]">
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                  PH Holiday-aware
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Gentle nudges for Time In, Time Out, and Daily Journal — automatically silenced on
                weekends and Philippine holidays.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleDownloadIcs}
            disabled={!activePlacement?.activeSchedule}
            className="min-h-10 shrink-0"
          >
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Export .ics Calendar
          </Button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {[
            {
              key: 'timeInEnabled' as const,
              title: 'Time In reminder',
              desc: `${prefs.timeInLeadMinutes} min before shift starts`,
            },
            {
              key: 'timeOutEnabled' as const,
              title: 'Time Out reminder',
              desc: 'At scheduled shift end when still clocked in',
            },
            {
              key: 'journalEnabled' as const,
              title: 'Daily journal nudge',
              desc: '6:00 PM if today’s reflection isn’t logged yet',
            },
            {
              key: 'silenceOnHolidays' as const,
              title: 'Auto-silence on PH Holidays',
              desc: 'Never alert on regular or special holidays',
            },
          ].map((item) => {
            const checked = prefs[item.key];
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => updatePref(item.key, !checked)}
                className={cn(
                  'pressable flex items-center justify-between gap-3 rounded-[12px] border px-3.5 py-2.5 text-left transition-colors',
                  checked
                    ? 'border-[var(--accent-primary)]/35 bg-[var(--status-self-bg)]/25'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover-surface',
                )}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{item.title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{item.desc}</p>
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200',
                    checked ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-hairline)]',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[var(--ease-out)]',
                      checked ? 'translate-x-[18px]' : 'translate-x-[3px]',
                    )}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* Browser Notification Permission Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            {notifPermission === 'granted' && prefs.browserNotifications ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-approved-fg)]" />
                Browser desktop/mobile alerts are active
              </>
            ) : notifPermission === 'denied' ? (
              'Browser notifications are blocked in browser settings (in-app toasts still work).'
            ) : (
              'Enable native browser alerts so shift reminders pop up even in background tabs.'
            )}
          </span>
          {notifPermission !== 'unsupported' && notifPermission !== 'denied' && (
            <Button
              type="button"
              size="sm"
              variant={prefs.browserNotifications && notifPermission === 'granted' ? 'ghost' : 'secondary'}
              onClick={() => {
                if (prefs.browserNotifications && notifPermission === 'granted') {
                  updatePref('browserNotifications', false);
                  toast.success('Browser alerts paused (in-app toasts remain on)');
                } else {
                  void handleEnableBrowserNotif();
                }
              }}
            >
              {prefs.browserNotifications && notifPermission === 'granted'
                ? 'Pause Browser Alerts'
                : 'Enable Browser Alerts'}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
