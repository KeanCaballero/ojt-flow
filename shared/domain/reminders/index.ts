export interface SmartReminderPreferences {
  enabled: boolean;
  timeInEnabled: boolean;
  timeInLeadMinutes: number; // e.g., 10 minutes before scheduled start
  timeOutEnabled: boolean;
  journalEnabled: boolean;
  journalHour: number; // 0-23 (default 18 = 6:00 PM)
  journalMinute: number; // 0-59 (default 0)
  silenceOnHolidays: boolean;
  browserNotifications: boolean;
}

export const DEFAULT_REMINDER_PREFERENCES: SmartReminderPreferences = {
  enabled: true,
  timeInEnabled: true,
  timeInLeadMinutes: 10,
  timeOutEnabled: true,
  journalEnabled: true,
  journalHour: 18,
  journalMinute: 0,
  silenceOnHolidays: true,
  browserNotifications: false,
};

export interface ReminderEvaluationInput {
  prefs: SmartReminderPreferences;
  nowLocalMinutes: number; // minutes since 00:00 in placement timezone
  dayOfWeekIso: number; // 1=Mon .. 7=Sun
  workingDays: number[]; // ISO days 1..7
  isHoliday: boolean;
  scheduledStartTime: string; // HH:MM or HH:MM:SS
  scheduledEndTime: string; // HH:MM or HH:MM:SS
  shiftStatus: 'idle' | 'working' | 'on_break';
  hasTodayJournal: boolean;
  firedKeys: ReadonlySet<string>; // e.g., "2026-12-25:time_in"
  todayLocalDate: string;
}

export interface DueReminder {
  key: string;
  kind: 'time_in' | 'time_out' | 'journal';
  title: string;
  body: string;
}

function parseHmToMinutes(hm: string): number {
  const [hStr, mStr] = hm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/**
 * Pure evaluator for Smart Reminders.
 * Automatically silences reminders on non-working days and Philippine holidays.
 */
export function evaluateDueReminders(input: ReminderEvaluationInput): DueReminder[] {
  const { prefs } = input;
  if (!prefs.enabled) return [];
  if (prefs.silenceOnHolidays && input.isHoliday) return [];
  const isScheduledDay =
    input.workingDays.includes(input.dayOfWeekIso) ||
    (input.dayOfWeekIso === 7 && input.workingDays.includes(0));
  if (!isScheduledDay) return [];

  const due: DueReminder[] = [];
  const startMin = parseHmToMinutes(input.scheduledStartTime);
  const endMin = parseHmToMinutes(input.scheduledEndTime);
  const lead = Math.max(0, Math.min(60, prefs.timeInLeadMinutes));

  // 1. Time In reminder: trigger range from (start - lead) to (start + 15m) while still idle
  if (prefs.timeInEnabled && input.shiftStatus === 'idle') {
    const key = `${input.todayLocalDate}:time_in`;
    const rangeStartMin = Math.max(0, startMin - lead);
    const rangeEndMin = startMin + 15;
    if (
      !input.firedKeys.has(key) &&
      input.nowLocalMinutes >= rangeStartMin &&
      input.nowLocalMinutes <= rangeEndMin
    ) {
      due.push({
        key,
        kind: 'time_in',
        title: 'Time to clock in',
        body: `Your OJT shift starts at ${input.scheduledStartTime.slice(0, 5)}. Tap Time In to log your hours.`,
      });
    }
  }

  // 2. Time Out reminder: trigger range from endMin to endMin + 30m while still working/on_break
  if (prefs.timeOutEnabled && input.shiftStatus !== 'idle') {
    const key = `${input.todayLocalDate}:time_out`;
    if (
      !input.firedKeys.has(key) &&
      input.nowLocalMinutes >= endMin &&
      input.nowLocalMinutes <= endMin + 30
    ) {
      due.push({
        key,
        kind: 'time_out',
        title: 'Shift wrap-up reminder',
        body: `Scheduled shift ends at ${input.scheduledEndTime.slice(0, 5)}. Remember to tap Time Out.`,
      });
    }
  }

  // 3. Daily Journal nudge: trigger range from journalTime to journalTime + 90m if not yet logged
  if (prefs.journalEnabled && !input.hasTodayJournal) {
    const key = `${input.todayLocalDate}:journal`;
    const jMin = prefs.journalHour * 60 + prefs.journalMinute;
    if (
      !input.firedKeys.has(key) &&
      input.nowLocalMinutes >= jMin &&
      input.nowLocalMinutes <= jMin + 90
    ) {
      due.push({
        key,
        kind: 'journal',
        title: 'Log today’s accomplishments',
        body: 'Jot down tasks and skills learned while today’s shift is still fresh.',
      });
    }
  }

  return due;
}

const ISO_TO_ICS_BYDAY: Record<number, string> = {
  0: 'SU',
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
  7: 'SU',
};

function sanitizeIcsText(value: string): string {
  return value.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\r?\n/g, '\\n');
}

function formatDateCompact(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function formatHmCompact(hm: string): string {
  const [h = '08', m = '00'] = hm.split(':');
  return `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
}

/**
 * Generates an RFC-5545 .ics calendar file containing recurring OJT shift reminders
 * (with VALARM alerts) + optional expected completion milestone event.
 */
export function buildOjtScheduleIcs(params: {
  companyName: string;
  roleTitle: string;
  startDate: string; // YYYY-MM-DD
  expectedEndDate: string | null; // YYYY-MM-DD
  scheduledStartTime: string; // HH:MM
  scheduledEndTime: string; // HH:MM
  workingDays: number[]; // 1..7
  timezone: string;
  leadMinutes?: number;
}): string {
  const byDays = Array.from(
    new Set(
      params.workingDays
        .map((d) => ISO_TO_ICS_BYDAY[d])
        .filter((d): d is string => Boolean(d)),
    ),
  );
  const byDayRule = byDays.length > 0 ? byDays.join(',') : 'MO,TU,WE,TH,FR';
  const startCompact = formatDateCompact(params.startDate);
  const dtStart = `${startCompact}T${formatHmCompact(params.scheduledStartTime)}`;
  const dtEnd = `${startCompact}T${formatHmCompact(params.scheduledEndTime)}`;
  const untilPart = params.expectedEndDate
    ? `;UNTIL=${formatDateCompact(params.expectedEndDate)}T235959Z`
    : '';
  const lead = Math.max(0, Math.min(60, params.leadMinutes ?? 10));
  const summary = sanitizeIcsText(`OJT Shift — ${params.companyName}`);
  const desc = sanitizeIcsText(`${params.roleTitle} · Tracked with OJT Flow`);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OJT Flow//Smart Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:ojt-shift-${startCompact}@ojt-flow.app`,
    `DTSTART;TZID=${params.timezone}:${dtStart}`,
    `DTEND;TZID=${params.timezone}:${dtEnd}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDayRule}${untilPart}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${desc}`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${lead}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${sanitizeIcsText(`Time In soon at ${params.companyName}`)}`,
    'END:VALARM',
    'END:VEVENT',
  ];

  if (params.expectedEndDate) {
    const endCompact = formatDateCompact(params.expectedEndDate);
    lines.push(
      'BEGIN:VEVENT',
      `UID:ojt-target-${endCompact}@ojt-flow.app`,
      `DTSTART;VALUE=DATE:${endCompact}`,
      `SUMMARY:${sanitizeIcsText(`Target OJT Completion — ${params.companyName}`)}`,
      `DESCRIPTION:${sanitizeIcsText('Projected completion date from OJT Flow forecast.')}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
