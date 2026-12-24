import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function randomHex(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hmacSha256Hex(secretHex: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    hexToBytes(secretHex),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const createSchema = z.object({
  action: z.literal('create'),
  organization_id: z.string().uuid(),
  label: z.string().trim().min(1).max(80),
  rotation_seconds: z.number().int().min(30).max(300).default(45),
  duration_hours: z.number().int().min(1).max(24).default(12),
});

const mintSchema = z.object({
  action: z.literal('mint_token'),
  qr_session_id: z.string().uuid(),
});

const revokeSchema = z.object({
  action: z.literal('revoke'),
  qr_session_id: z.string().uuid(),
});

const bodySchema = z.discriminatedUnion('action', [createSchema, mintSchema, revokeSchema]);

async function canManageOrgQr(
  admin: ReturnType<typeof createClient>,
  orgId: string,
  userId: string,
): Promise<boolean> {
  const { data: mem } = await admin
    .from('organization_members')
    .select('role, status')
    .eq('organization_id', orgId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle();

  if (!mem) return false;
  if (mem.role === 'org_admin') return true;
  if (mem.role === 'supervisor') {
    const { data: org } = await admin
      .from('organizations')
      .select('settings')
      .eq('id', orgId)
      .maybeSingle();
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    return String(settings.allow_supervisor_qr ?? '').toLowerCase() === 'true';
  }
  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing Authorization header' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return jsonResponse({ error: 'Server environment misconfigured' }, 500);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error: authErr,
  } = await userClient.auth.getUser();
  if (authErr || !user) return jsonResponse({ error: 'Unauthorized' }, 401);

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }

  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (parsed.data.action === 'create') {
    const allowed = await canManageOrgQr(admin, parsed.data.organization_id, user.id);
    if (!allowed) return jsonResponse({ error: 'Forbidden: cannot manage QR kiosks.' }, 403);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + parsed.data.duration_hours * 3600 * 1000);

    const { data: session, error: sessErr } = await admin
      .from('qr_sessions')
      .insert({
        organization_id: parsed.data.organization_id,
        created_by: user.id,
        label: parsed.data.label,
        mode: 'rotating_kiosk',
        rotation_seconds: parsed.data.rotation_seconds,
        starts_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
        is_active: true,
      })
      .select('*')
      .single();

    if (sessErr || !session) {
      return jsonResponse({ error: sessErr?.message ?? 'Failed to create QR session.' }, 500);
    }

    const secretHex = randomHex(32);
    const { error: secErr } = await admin.rpc('service_store_qr_secret', {
      p_session_id: session.id,
      p_secret_hex: secretHex,
    });
    if (secErr) {
      await admin.from('qr_sessions').delete().eq('id', session.id);
      return jsonResponse({ error: 'Failed to store QR HMAC secret.' }, 500);
    }

    await admin.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_label: 'qr_manager',
      organization_id: parsed.data.organization_id,
      entity_type: 'qr_session',
      entity_id: session.id,
      action: 'qr_session_created',
      after_state: { label: session.label, rotation_seconds: session.rotation_seconds },
    });

    return jsonResponse({ session }, 201);
  }

  const { data: session } = await admin
    .from('qr_sessions')
    .select('*')
    .eq('id', parsed.data.qr_session_id)
    .maybeSingle();

  if (!session) return jsonResponse({ error: 'QR session not found.' }, 404);

  const allowed = await canManageOrgQr(admin, session.organization_id as string, user.id);
  if (!allowed) return jsonResponse({ error: 'Forbidden.' }, 403);

  if (parsed.data.action === 'revoke') {
    await admin
      .from('qr_sessions')
      .update({ is_active: false, revoked_at: new Date().toISOString() })
      .eq('id', session.id);
    return jsonResponse({ revoked: true });
  }

  // mint_token
  if (!session.is_active || Date.parse(session.expires_at as string) <= Date.now()) {
    return jsonResponse({ error: 'QR session is inactive or expired.' }, 400);
  }

  const { data: secretHex, error: secErr } = await admin.rpc('service_get_qr_secret_hex', {
    p_session_id: session.id,
  });
  if (secErr || !secretHex) {
    return jsonResponse({ error: 'QR secret unavailable.' }, 500);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const rot = Number(session.rotation_seconds) || 45;
  const slot = Math.floor(nowSec / rot);
  const exp = (slot + 1) * rot + 10; // 10s clock/scan grace
  const message = `ojtflow:v1:${session.id}:${slot}:${exp}`;
  const sig = await hmacSha256Hex(String(secretHex), message);

  return jsonResponse({
    qr_string: `${message}:${sig}`,
    payload: { v: 1, sid: session.id, slot, exp, sig },
    rotation_seconds: rot,
    seconds_remaining: Math.max(1, (slot + 1) * rot - nowSec),
  });
});
