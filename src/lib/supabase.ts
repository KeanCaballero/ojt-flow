import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { parseClientEnv, type ClientEnv } from './env';

let cachedClient: SupabaseClient<Database> | null = null;

export function getClientEnv(): ClientEnv | null {
  const parsed = parseClientEnv(import.meta.env as Record<string, string | boolean | undefined>);
  return parsed.ok ? parsed.env : null;
}

export function getSupabaseClient(): SupabaseClient<Database> {
  if (cachedClient) {
    return cachedClient;
  }

  const parsed = parseClientEnv(import.meta.env as Record<string, string | boolean | undefined>);
  if (!parsed.ok) {
    throw new Error(
      `Supabase client environment invalid: missing ${parsed.missingKeys.join(', ')}`,
    );
  }

  cachedClient = createClient<Database>(
    parsed.env.supabaseUrl,
    parsed.env.supabasePublishableKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  );

  return cachedClient;
}
