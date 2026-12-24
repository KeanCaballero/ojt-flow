import { describe, expect, it } from 'vitest';
import {
  correctionRequestCreateSchema,
  parseQrPayloadString,
  serializeQrPayload,
  supervisorDecisionSchema,
} from '../../shared/domain/schemas/qr-and-review';

describe('M8 QR Payload & Supervisor Review pure-TS schemas', () => {
  it('round-trips compact ojtflow:v1 QR payloads and rejects malformed strings', () => {
    const sample = {
      v: 1 as const,
      sid: '11111111-1111-4111-8111-111111111111',
      slot: 40012345,
      exp: 1800000000,
      sig: 'a'.repeat(64),
    };
    const encoded = serializeQrPayload(sample);
    expect(encoded).toBe(`ojtflow:v1:${sample.sid}:${sample.slot}:${sample.exp}:${sample.sig}`);
    expect(parseQrPayloadString(encoded)).toEqual(sample);
    expect(parseQrPayloadString('ojtflow:v1:not-a-uuid:1:2:bad')).toBeNull();
    expect(parseQrPayloadString('random-qr-code')).toBeNull();
  });

  it('validates correction requests and supervisor flag comment requirements', () => {
    const ok = correctionRequestCreateSchema.parse({
      placementId: '11111111-1111-4111-8111-111111111111',
      organizationId: '22222222-2222-4222-8222-222222222222',
      businessDate: '2026-03-10',
      requestedType: 'add_missing_event',
      effectiveEventType: 'time_out',
      adjustedTimestamp: '2026-03-10T09:00:00.000Z',
      reason: 'Forgot to scan QR kiosk before leaving office',
    });
    expect(ok.requestedType).toBe('add_missing_event');

    expect(supervisorDecisionSchema.safeParse({ decision: 'approved' }).success).toBe(true);
    expect(supervisorDecisionSchema.safeParse({ decision: 'flagged', comment: '' }).success).toBe(
      false,
    );
    expect(
      supervisorDecisionSchema.safeParse({ decision: 'flagged', comment: 'Check afternoon log' })
        .success,
    ).toBe(true);
  });
});
