import {
  buildOjtScheduleIcs,
  DEFAULT_REMINDER_PREFERENCES,
  evaluateDueReminders,
} from '@shared/domain';
import { describe, expect, it } from 'vitest';

describe('M12 Smart Reminders & .ics Calendar Export', () => {
  it('fires Time In, Time Out, and Journal reminders in their respective windows', () => {
    // 07:52 AM (8 min before 08:00 start, idle) -> Time In due
    const timeInDue = evaluateDueReminders({
      prefs: DEFAULT_REMINDER_PREFERENCES,
      nowLocalMinutes: 7 * 60 + 52,
      dayOfWeekIso: 1,
      workingDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      scheduledStartTime: '08:00',
      scheduledEndTime: '17:00',
      shiftStatus: 'idle',
      hasTodayJournal: false,
      firedKeys: new Set(),
      todayLocalDate: '2026-12-21',
    });
    expect(timeInDue.map((r) => r.kind)).toEqual(['time_in']);

    // 17:05 PM while still working -> Time Out due
    const timeOutDue = evaluateDueReminders({
      prefs: DEFAULT_REMINDER_PREFERENCES,
      nowLocalMinutes: 17 * 60 + 5,
      dayOfWeekIso: 1,
      workingDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      scheduledStartTime: '08:00',
      scheduledEndTime: '17:00',
      shiftStatus: 'working',
      hasTodayJournal: false,
      firedKeys: new Set(),
      todayLocalDate: '2026-12-21',
    });
    expect(timeOutDue.map((r) => r.kind)).toEqual(['time_out']);

    // 18:10 PM with no journal yet -> Journal due
    const journalDue = evaluateDueReminders({
      prefs: DEFAULT_REMINDER_PREFERENCES,
      nowLocalMinutes: 18 * 60 + 10,
      dayOfWeekIso: 1,
      workingDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      scheduledStartTime: '08:00',
      scheduledEndTime: '17:00',
      shiftStatus: 'idle',
      hasTodayJournal: false,
      firedKeys: new Set(),
      todayLocalDate: '2026-12-21',
    });
    expect(journalDue.map((r) => r.kind)).toEqual(['journal']);
  });

  it('silences reminders on Philippine holidays, non-working days, and already-fired keys', () => {
    const onHoliday = evaluateDueReminders({
      prefs: DEFAULT_REMINDER_PREFERENCES,
      nowLocalMinutes: 7 * 60 + 55,
      dayOfWeekIso: 5,
      workingDays: [1, 2, 3, 4, 5],
      isHoliday: true,
      scheduledStartTime: '08:00',
      scheduledEndTime: '17:00',
      shiftStatus: 'idle',
      hasTodayJournal: false,
      firedKeys: new Set(),
      todayLocalDate: '2026-12-25',
    });
    expect(onHoliday).toEqual([]);

    const onSunday = evaluateDueReminders({
      prefs: DEFAULT_REMINDER_PREFERENCES,
      nowLocalMinutes: 7 * 60 + 55,
      dayOfWeekIso: 7,
      workingDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      scheduledStartTime: '08:00',
      scheduledEndTime: '17:00',
      shiftStatus: 'idle',
      hasTodayJournal: false,
      firedKeys: new Set(),
      todayLocalDate: '2026-12-27',
    });
    expect(onSunday).toEqual([]);

    const alreadyFired = evaluateDueReminders({
      prefs: DEFAULT_REMINDER_PREFERENCES,
      nowLocalMinutes: 7 * 60 + 55,
      dayOfWeekIso: 1,
      workingDays: [1, 2, 3, 4, 5],
      isHoliday: false,
      scheduledStartTime: '08:00',
      scheduledEndTime: '17:00',
      shiftStatus: 'idle',
      hasTodayJournal: false,
      firedKeys: new Set(['2026-12-21:time_in']),
      todayLocalDate: '2026-12-21',
    });
    expect(alreadyFired).toEqual([]);
  });

  it('builds valid RFC-5545 .ics calendar export with RRULE, VALARM, and target completion milestone', () => {
    const ics = buildOjtScheduleIcs({
      companyName: 'NexusLabs PH',
      roleTitle: 'Frontend Intern',
      startDate: '2026-12-01',
      expectedEndDate: '2027-02-18',
      scheduledStartTime: '08:00',
      scheduledEndTime: '17:00',
      workingDays: [1, 2, 3, 4, 5],
      timezone: 'Asia/Manila',
      leadMinutes: 10,
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20270218T235959Z');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics).toContain('Target OJT Completion — NexusLabs PH');
    expect(ics).toContain('END:VCALENDAR');
  });
});
