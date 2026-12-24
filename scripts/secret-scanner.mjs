const PLAINTEXT_MARKERS = [/service_role/i, /SUPABASE_SERVICE_ROLE_KEY/, /sb_secret_[A-Za-z0-9_-]{8,}/];
const JWT_REGEX = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

/**
 * Inspects a built asset string for plaintext secret markers, sb_secret_ keys,
 * or base64url-encoded JWTs carrying role === "service_role".
 * Returns a human-readable violation reason or null when clean.
 */
export function findForbiddenSecretInText(content) {
  for (const marker of PLAINTEXT_MARKERS) {
    if (marker.test(content)) {
      return `Forbidden secret marker ${marker}`;
    }
  }

  for (const match of content.matchAll(JWT_REGEX)) {
    const token = match[0];
    const payloadPart = token.split('.')[1];
    if (!payloadPart) continue;
    try {
      const json = Buffer.from(payloadPart, 'base64url').toString('utf8');
      const parsed = JSON.parse(json);
      if (typeof parsed.role === 'string' && parsed.role.toLowerCase() === 'service_role') {
        return 'Encoded Supabase service_role JWT detected';
      }
    } catch {
      // Non-JSON base64 segment; ignore
    }
  }

  return null;
}
