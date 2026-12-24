export interface ClientEnv {
  supabaseUrl: string;
  supabasePublishableKey: string;
  appUrl: string;
  enableGoogleAuth: boolean;
}

export type ParseClientEnvResult =
  | { ok: true; env: ClientEnv }
  | { ok: false; missingKeys: string[]; reason?: string };

const FORBIDDEN_ROLE_TOKEN = ['service', 'role'].join('_');
const PLACEHOLDER_KEY_PATTERNS = [
  /^(your[-_]|placeholder|changeme|replace[-_]?me|paste[-_])/i,
  /^<.*>$/,
];
const PLACEHOLDER_HOST_PATTERNS = [
  /^your[-_]?project\./i,
  /^example\.supabase\.co$/i,
  /placeholder/i,
  /[<>]/,
];

function parseHttpUrl(value: string): URL | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function looksLikePlaceholderHost(hostname: string): boolean {
  return PLACEHOLDER_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
}

function looksLikePlaceholderKey(key: string): boolean {
  return key.length < 12 || PLACEHOLDER_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

function looksLikeServerSecretKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (lower.startsWith('sb_secret_') || lower.includes(FORBIDDEN_ROLE_TOKEN)) {
    return true;
  }

  // Inspect JWT payload role claim if key is a 3-segment JWT
  const segments = key.split('.');
  if (segments.length === 3 && segments[1]) {
    try {
      const normalized = segments[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
      const decoded = atob(padded);
      const payload = JSON.parse(decoded) as { role?: unknown };
      if (typeof payload.role === 'string' && payload.role.toLowerCase() === FORBIDDEN_ROLE_TOKEN) {
        return true;
      }
    } catch {
      // Ignore non-JWT publishable keys
    }
  }

  return false;
}

export function parseClientEnv(
  raw: Record<string, string | boolean | undefined>,
): ParseClientEnvResult {
  const supabaseUrl = typeof raw.VITE_SUPABASE_URL === 'string' ? raw.VITE_SUPABASE_URL.trim() : '';
  const supabasePublishableKey =
    typeof raw.VITE_SUPABASE_PUBLISHABLE_KEY === 'string'
      ? raw.VITE_SUPABASE_PUBLISHABLE_KEY.trim()
      : '';
  const appUrlRaw = typeof raw.VITE_APP_URL === 'string' ? raw.VITE_APP_URL.trim() : '';
  const googleFlag = String(raw.VITE_ENABLE_GOOGLE_AUTH ?? 'false').toLowerCase() === 'true';

  const missingKeys: string[] = [];
  if (!supabaseUrl) {
    missingKeys.push('VITE_SUPABASE_URL');
  }
  if (!supabasePublishableKey) {
    missingKeys.push('VITE_SUPABASE_PUBLISHABLE_KEY');
  }

  if (missingKeys.length > 0) {
    return {
      ok: false,
      missingKeys,
      reason: 'Required Supabase environment variables are missing.',
    };
  }

  const parsedSupabaseUrl = parseHttpUrl(supabaseUrl);
  if (!parsedSupabaseUrl || looksLikePlaceholderHost(parsedSupabaseUrl.hostname)) {
    return {
      ok: false,
      missingKeys: ['VITE_SUPABASE_URL'],
      reason: 'VITE_SUPABASE_URL must be a valid non-placeholder http(s) URL.',
    };
  }

  if (looksLikeServerSecretKey(supabasePublishableKey)) {
    return {
      ok: false,
      missingKeys: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
      reason: 'Server secret keys must never be placed in client-side VITE_* variables.',
    };
  }

  if (looksLikePlaceholderKey(supabasePublishableKey)) {
    return {
      ok: false,
      missingKeys: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
      reason: 'VITE_SUPABASE_PUBLISHABLE_KEY appears to be an unconfigured placeholder value.',
    };
  }

  const parsedAppUrl = appUrlRaw ? parseHttpUrl(appUrlRaw) : null;
  const appUrl =
    parsedAppUrl && !looksLikePlaceholderHost(parsedAppUrl.hostname)
      ? parsedAppUrl.origin
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost:5173';

  return {
    ok: true,
    env: {
      supabaseUrl: parsedSupabaseUrl.origin,
      supabasePublishableKey,
      appUrl,
      enableGoogleAuth: googleFlag,
    },
  };
}
