import { z } from 'zod';
import { ADJUSTMENT_TYPES, EVENT_TYPES } from '../attendance/types';

export const qrPayloadSchema = z.object({
  v: z.literal(1),
  sid: z.string().uuid(),
  slot: z.number().int().positive(),
  exp: z.number().int().positive(),
  sig: z.string().regex(/^[0-9a-f]{64}$/i, 'Invalid HMAC signature format'),
});

export type QrPayload = z.infer<typeof qrPayloadSchema>;

/**
 * Parses either a compact `ojtflow:v1:<sid>:<slot>:<exp>:<sig>` QR string or JSON payload.
 */
export function parseQrPayloadString(raw: string): QrPayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('ojtflow:v1:')) {
    const parts = trimmed.split(':');
    if (parts.length !== 6) return null;
    const candidate = {
      v: 1,
      sid: parts[2],
      slot: Number(parts[3]),
      exp: Number(parts[4]),
      sig: parts[5],
    };
    const parsed = qrPayloadSchema.safeParse(candidate);
    return parsed.success ? parsed.data : null;
  }

  try {
    const json = JSON.parse(trimmed) as unknown;
    const parsed = qrPayloadSchema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function serializeQrPayload(payload: QrPayload): string {
  return `ojtflow:v1:${payload.sid}:${payload.slot}:${payload.exp}:${payload.sig}`;
}

export const correctionRequestCreateSchema = z.object({
  placementId: z.string().uuid(),
  organizationId: z.string().uuid(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requestedType: z.enum(ADJUSTMENT_TYPES),
  targetEventId: z.string().uuid().nullable().optional(),
  effectiveEventType: z.enum(EVENT_TYPES).nullable().optional(),
  adjustedTimestamp: z.string().datetime({ offset: true }).nullable().optional(),
  minutesDelta: z.number().int().min(0).max(480).nullable().optional(),
  reason: z.string().trim().min(10, 'Reason must be at least 10 characters').max(500),
});

export type CorrectionRequestCreateInput = z.infer<typeof correctionRequestCreateSchema>;

export const supervisorDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'flagged']),
    comment: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'flagged' && (!val.comment || val.comment.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['comment'],
        message: 'Flagging requires a comment of at least 3 characters.',
      });
    }
  });
