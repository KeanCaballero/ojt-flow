import { z } from 'zod';
import { BREAK_POLICIES } from '../attendance/types';
import { DEFAULT_TIMEZONE } from '../time/manila';
import { dateStringSchema, ianaTimezoneSchema, timeStringSchema } from './common';

export const placementCreateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).default('OJT Intern'),
    companyName: z
      .string()
      .trim()
      .min(1, 'Enter your host company or office name')
      .max(160, 'Company name must be 160 characters or fewer'),
    companyAddress: z.string().trim().max(240).optional().nullable(),
    department: z.string().trim().max(120).optional().nullable(),
    supervisorName: z.string().trim().max(120).optional().nullable(),
    supervisorEmail: z.string().trim().email().optional().or(z.literal('')).nullable(),
    supervisorTitle: z.string().trim().max(120).optional().nullable(),
    requiredHours: z
      .number()
      .gt(0, 'Required hours must be greater than 0')
      .lte(5000, 'Required hours cannot exceed 5,000'),
    startDate: dateStringSchema,
    expectedEndDate: dateStringSchema.optional().nullable(),
    timezone: ianaTimezoneSchema.default(DEFAULT_TIMEZONE),
  })
  .refine(
    (data) => !data.expectedEndDate || data.expectedEndDate >= data.startDate,
    {
      message: 'Expected end date must be on or after the start date',
      path: ['expectedEndDate'],
    },
  );

const ROUNDING_INTERVALS = [1, 5, 10, 15] as const;

export const workScheduleSchema = z
  .object({
    effectiveFrom: dateStringSchema,
    effectiveTo: dateStringSchema.optional().nullable(),
    workDays: z
      .array(z.number().int().min(0).max(6))
      .min(1, 'Select at least one work day')
      .max(7)
      .default([1, 2, 3, 4, 5]),
    scheduledStartTime: timeStringSchema.default('08:00:00'),
    scheduledEndTime: timeStringSchema.default('17:00:00'),
    isOvernight: z.boolean().default(false),
    breakPolicy: z.enum(BREAK_POLICIES).default('auto_deduct_fallback'),
    defaultBreakMinutes: z.number().int().min(0).max(240).default(60),
    autoBreakThresholdMinutes: z.number().int().min(0).max(1440).default(300),
    lateGraceMinutes: z.number().int().min(0).max(120).default(0),
    countOvertime: z.boolean().default(false),
    maxCreditableMinutesPerDay: z.number().int().gt(0).lte(1440).optional().nullable(),
    roundingMinutes: z
      .number()
      .int()
      .refine((v): v is (typeof ROUNDING_INTERVALS)[number] =>
        (ROUNDING_INTERVALS as readonly number[]).includes(v),
      'Rounding must be 1, 5, 10, or 15 minutes')
      .default(1),
  })
  .refine(
    (data) => !data.effectiveTo || data.effectiveTo >= data.effectiveFrom,
    {
      message: 'Effective end date must be on or after effective start date',
      path: ['effectiveTo'],
    },
  );

export type PlacementCreateInput = z.infer<typeof placementCreateSchema>;
export type WorkScheduleInput = z.infer<typeof workScheduleSchema>;
