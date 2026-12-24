import { describe, expect, it } from 'vitest';
import {
  acceptInviteSchema,
  createInviteSchema,
  createOrgSchema,
  slugifyOrgName,
} from '../../shared/domain/schemas/organization';

describe('M7 Organization & Invitation pure-TS schemas', () => {
  it('slugifies organization names cleanly and validates createOrgSchema', () => {
    expect(slugifyOrgName('Acme Tech Solutions PH, Inc.')).toBe('acme-tech-solutions-ph-inc');

    const parsed = createOrgSchema.parse({
      name: 'Acme Tech PH',
      slug: 'acme-tech-ph',
      industry: 'Software',
      timezone: 'Asia/Manila',
      allowSupervisorQr: true,
    });
    expect(parsed.slug).toBe('acme-tech-ph');
    expect(parsed.allowSupervisorQr).toBe(true);
  });

  it('validates invite emails and roles', () => {
    const inv = createInviteSchema.parse({
      organizationId: '11111111-1111-4111-8111-111111111111',
      email: '  Intern@School.edu.ph ',
      invitedRole: 'intern',
    });
    expect(inv.email).toBe('intern@school.edu.ph');
    expect(inv.expiresInDays).toBe(7);

    expect(() =>
      acceptInviteSchema.parse({ token: 'short', placementMode: 'create_new' }),
    ).toThrow();
  });
});
