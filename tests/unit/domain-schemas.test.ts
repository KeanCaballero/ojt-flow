import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMEZONE,
  forgotPasswordSchema,
  isValidIanaTimezone,
  loginSchema,
  placementCreateSchema,
  registerSchema,
  resetPasswordSchema,
  toLocalDateString,
  workScheduleSchema,
} from '@shared/domain';

describe('shared/domain auth schemas', () => {
  it('validates login credentials cleanly', () => {
    expect(
      loginSchema.safeParse({ email: 'intern@example.com', password: 'password123' }).success,
    ).toBe(true);
    expect(loginSchema.safeParse({ email: 'not-an-email', password: '' }).success).toBe(false);
  });

  it('rejects weak passwords, blank full name, or missing privacy consent on register', () => {
    expect(
      registerSchema.safeParse({
        fullName: 'Juan Dela Cruz',
        email: 'juan@example.com',
        password: 'short',
        privacyAccepted: true,
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: '   ',
        email: 'juan@example.com',
        password: 'strongpassword1',
        privacyAccepted: true,
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: 'Juan Dela Cruz',
        email: 'juan@example.com',
        password: 'strongpassword1',
        privacyAccepted: false,
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: 'Juan Dela Cruz',
        email: 'juan@example.com',
        password: 'strongpassword1',
        privacyAccepted: true,
      }).success,
    ).toBe(true);
  });

  it('validates forgot and reset password schemas', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'juan@example.com' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'bad' }).success).toBe(false);

    expect(
      resetPasswordSchema.safeParse({
        password: 'newpassword123',
        confirmPassword: 'newpassword123',
      }).success,
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        password: 'newpassword123',
        confirmPassword: 'differentpassword',
      }).success,
    ).toBe(false);
  });
});

describe('shared/domain placement and work schedule schemas', () => {
  it('defaults placement timezone to Asia/Manila and validates requiredHours & date bounds', () => {
    const parsed = placementCreateSchema.parse({
      companyName: 'Acme Tech Solutions',
      requiredHours: 486,
      startDate: '2026-06-01',
      expectedEndDate: '2026-09-15',
    });
    expect(parsed.timezone).toBe(DEFAULT_TIMEZONE);
    expect(parsed.requiredHours).toBe(486);

    expect(
      placementCreateSchema.safeParse({
        companyName: 'Acme Tech',
        requiredHours: 0,
        startDate: '2026-06-01',
      }).success,
    ).toBe(false);

    expect(
      placementCreateSchema.safeParse({
        companyName: 'Acme Tech',
        requiredHours: 5001,
        startDate: '2026-06-01',
      }).success,
    ).toBe(false);

    expect(
      placementCreateSchema.safeParse({
        companyName: 'Acme Tech',
        requiredHours: 600,
        startDate: '2026-06-15',
        expectedEndDate: '2026-06-01',
      }).success,
    ).toBe(false);
  });

  it('applies deterministic work schedule defaults and rejects invalid rounding or empty workDays', () => {
    const schedule = workScheduleSchema.parse({
      effectiveFrom: '2026-06-01',
    });
    expect(schedule.breakPolicy).toBe('auto_deduct_fallback');
    expect(schedule.defaultBreakMinutes).toBe(60);
    expect(schedule.autoBreakThresholdMinutes).toBe(300);
    expect(schedule.lateGraceMinutes).toBe(0);
    expect(schedule.countOvertime).toBe(false);
    expect(schedule.roundingMinutes).toBe(1);

    expect(
      workScheduleSchema.safeParse({
        effectiveFrom: '2026-06-01',
        roundingMinutes: 7,
      }).success,
    ).toBe(false);

    expect(
      workScheduleSchema.safeParse({
        effectiveFrom: '2026-06-01',
        workDays: [],
      }).success,
    ).toBe(false);
  });
});

describe('shared/domain Manila timezone helpers', () => {
  it('converts UTC instants across Asia/Manila UTC+8 midnight boundary accurately', () => {
    expect(toLocalDateString('2026-03-09T16:30:00Z', 'Asia/Manila')).toBe('2026-03-10');
    expect(toLocalDateString('2026-03-09T15:59:59Z', 'Asia/Manila')).toBe('2026-03-09');
  });

  it('validates IANA timezones accurately', () => {
    expect(isValidIanaTimezone('Asia/Manila')).toBe(true);
    expect(isValidIanaTimezone('America/New_York')).toBe(true);
    expect(isValidIanaTimezone('Not/A_Real_Zone')).toBe(false);
  });
});
