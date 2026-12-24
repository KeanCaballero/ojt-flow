import { z } from 'zod';
import { ORG_ROLES } from '../attendance/types';
import { DEFAULT_TIMEZONE, isValidIanaTimezone } from '../time/manila';

export function slugifyOrgName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,47}$/, 'Use 2–48 lowercase letters, numbers, or hyphens'),
  industry: z.string().trim().max(80).nullable().optional(),
  timezone: z
    .string()
    .trim()
    .default(DEFAULT_TIMEZONE)
    .refine(isValidIanaTimezone, 'Invalid IANA timezone'),
  allowSupervisorQr: z.boolean().default(true),
});

export type CreateOrgInput = z.infer<typeof createOrgSchema>;

export const createInviteSchema = z.object({
  organizationId: z.string().uuid(),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  invitedRole: z.enum(ORG_ROLES).default('intern'),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

export type CreateInviteInput = z.infer<typeof createInviteSchema>;

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invite token').max(256),
  placementMode: z.enum(['link_existing', 'create_new']).default('create_new'),
  existingPlacementId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(100).optional(),
  requiredHours: z.number().min(10).max(5000).optional(),
});

export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
