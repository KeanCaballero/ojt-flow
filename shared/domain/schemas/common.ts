import { z } from 'zod';
import { DEFAULT_TIMEZONE, isValidIanaTimezone } from '../time/manila';

export const uuidSchema = z.string().uuid('Must be a valid UUID');

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be formatted as YYYY-MM-DD');

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Must be a valid 24-hour time (HH:mm or HH:mm:ss)');

export const ianaTimezoneSchema = z
  .string()
  .default(DEFAULT_TIMEZONE)
  .refine((tz) => isValidIanaTimezone(tz), 'Must be a valid IANA timezone');

export const mandatoryReasonSchema = z
  .string()
  .trim()
  .min(10, 'Please provide a reason of at least 10 characters');
