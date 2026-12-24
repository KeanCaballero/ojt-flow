import { describe, expect, it } from 'vitest';
import { findForbiddenSecretInText } from '../../scripts/secret-scanner.mjs';

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature1234567890`;
}

describe('verify-build secret scanner (#8)', () => {
  it('flags plaintext secret markers, sb_secret_ keys, and base64url service_role JWTs', () => {
    expect(findForbiddenSecretInText('const k = "sb_secret_AbCdEf123456";')).toBeTruthy();

    const privilegedJwt = makeJwt({ role: 'service_role', iss: 'supabase' });
    expect(findForbiddenSecretInText(`const token="${privilegedJwt}";`)).toBeTruthy();
  });

  it('allows publishable keys and anon JWTs cleanly', () => {
    const anonJwt = makeJwt({ role: 'anon', iss: 'supabase' });
    expect(findForbiddenSecretInText(`const token="${anonJwt}";`)).toBeNull();
    expect(findForbiddenSecretInText('const k="sb_publishable_demo_12345";')).toBeNull();
    expect(findForbiddenSecretInText('if (lower.startsWith("sb_secret_")) return true;')).toBeNull();
  });
});
