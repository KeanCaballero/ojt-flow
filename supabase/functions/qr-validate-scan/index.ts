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

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function toLocalDate(isoUtc: string, timezone: string): string {
  const tz = timezone && timezone.trim().length > 0 ? timezone : 'Asia/Manila';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(isoUtc));
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

const bodySchema = z.object({
  action: z.enum(['preview', 'commit']),
  sid: z.string().uuid(),
  slot: z.number().int().positive(),
  exp: z.number().int().positive(),
  sig: z.string().regex(/^[0-9a-f]{64}$/i),
  event_type: z.enum(['time_in', 'break_in', 'break_out', 'time_out']).optional(),
});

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
    return jsonResponse({ error: 'Invalid QR payload.' }, 400);
  }

  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { sid, slot, exp, sig } = parsed.data;
  const nonceHash = await sha256Hex(`${sid}:${slot}:${sig}`);

  const { data: session } = await admin
    .from('qr_sessions')
    .select('*, organizations(id, name)')
    .eq('id', sid)
    .maybeSingle();

  if (!session || !session.is_active || Date.parse(session.expires_at as string) <= Date.now()) {
    await admin.from('qr_scan_attempts').insert({
      qr_session_id: session?.id ?? null,
      organization_id: session?.organization_id ?? null,
      user_id: user.id,
      window_slot: slot,
      nonce_hash: nonceHash,
      outcome: 'session_revoked',
    });
    return jsonResponse({ error: 'This QR kiosk session is expired or revoked.' }, 400);
  }

  if (Math.floor(Date.now() / 1000) > exp) {
    await admin.from('qr_scan_attempts').insert({
      qr_session_id: session.id,
      organization_id: session.organization_id,
      user_id: user.id,
      window_slot: slot,
      nonce_hash: nonceHash,
      outcome: 'expired',
    });
    return jsonResponse({ error: 'QR code expired. Please scan the current code on screen.' }, 400);
  }

  const { data: secretHex } = await admin.rpc('service_get_qr_secret_hex', {
    p_session_id: session.id,
  });
  if (!secretHex) {
    return jsonResponse({ error: 'QR verification key unavailable.' }, 500);
  }

  const expectedSig = await hmacSha256Hex(
    String(secretHex),
    `ojtflow:v1:${sid}:${slot}:${exp}`,
  );
  if (!timingSafeEqualHex(expectedSig.toLowerCase(), sig.toLowerCase())) {
    await admin.from('qr_scan_attempts').insert({
      qr_session_id: session.id,
      organization_id: session.organization_id,
      user_id: user.id,
      window_slot: slot,
      nonce_hash: nonceHash,
      outcome: 'invalid_signature',
    });
    return jsonResponse({ error: 'Invalid QR signature.' }, 403);
  }

  // Verify caller is still an active member of this organization (defense-in-depth)
  const { data: membership } = await admin
    .from('organization_members')
    .select('id')
    .eq('organization_id', session.organization_id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle();

  if (!membership) {
    await admin.from('qr_scan_attempts').insert({
      qr_session_id: session.id,
      organization_id: session.organization_id,
      user_id: user.id,
      window_slot: slot,
      nonce_hash: nonceHash,
      outcome: 'not_member',
    });
    return jsonResponse({ error: 'You are not an active member of this organization.' }, 403);
  }

  // Verify caller has active placement in this org
  const { data: placement } = await admin
    .from('ojt_placements')
    .select('id, organization_id, company_name, timezone')
    .eq('organization_id', session.organization_id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .is('org_detached_at', null)
    .maybeSingle();

  if (!placement) {
    await admin.from('qr_scan_attempts').insert({
      qr_session_id: session.id,
      organization_id: session.organization_id,
      user_id: user.id,
      window_slot: slot,
      nonce_hash: nonceHash,
      outcome: 'no_active_placement',
    });
    return jsonResponse({ error: 'You do not have an active placement in this organization.' }, 403);
  }

  // Determine suggested action from most recent event in last 18h
  const sinceIso = new Date(Date.now() - 18 * 3600 * 1000).toISOString();
  const { data: recentEvents } = await admin
    .from('attendance_events')
    .select('event_type')
    .eq('placement_id', placement.id)
    .gte('server_received_at', sinceIso)
    .order('server_received_at', { ascending: false })
    .limit(1);

  const lastType = recentEvents?.[0]?.event_type ?? null;
  const suggestedAction: 'time_in' | 'break_out' | 'time_out' =
    !lastType || lastType === 'time_out'
      ? 'time_in'
      : lastType === 'break_in'
        ? 'break_out'
        : 'time_out';

  const resolvedAction = parsed.data.event_type ?? suggestedAction;
  const orgName = (session.organizations as { name?: string } | null)?.name ?? placement.company_name;

  if (parsed.data.action === 'preview') {
    await admin.from('qr_scan_attempts').insert({
      qr_session_id: session.id,
      organization_id: session.organization_id,
      user_id: user.id,
      placement_id: placement.id,
      window_slot: slot,
      nonce_hash: nonceHash,
      resolved_action: resolvedAction,
      outcome: 'preview',
    });
    return jsonResponse({
      valid: true,
      organization_name: orgName,
      kiosk_label: session.label,
      placement_id: placement.id,
      suggested_action: suggestedAction,
    });
  }

  // Commit: insert attendance_event & enforce atomic replay protection via uq_qr_scan_rotating_replay
  const serverNowIso = new Date().toISOString();
  const capturedLocalDate = toLocalDate(serverNowIso, placement.timezone as string);

  const { data: scanRow, error: scanErr } = await admin
    .from('qr_scan_attempts')
    .insert({
      qr_session_id: session.id,
      organization_id: session.organization_id,
      user_id: user.id,
      placement_id: placement.id,
      window_slot: slot,
      nonce_hash: nonceHash,
      resolved_action: resolvedAction,
      outcome: 'accepted',
    })
    .select('id')
    .single();

  if (scanErr || !scanRow) {
    return jsonResponse({ error: 'This QR code slot was already used for this action.' }, 409);
  }

  const { data: inserted, error: evtErr } = await admin
    .from('attendance_events')
    .insert({
      client_event_id: crypto.randomUUID(),
      placement_id: placement.id,
      user_id: user.id,
      organization_id: session.organization_id,
      event_type: resolvedAction,
      capture_method: 'qr_kiosk',
      client_recorded_at: serverNowIso,
      server_received_at: serverNowIso,
      captured_local_date: capturedLocalDate,
      is_offline_captured: false,
      sync_drift_seconds: 0,
      anomaly_flags: [],
      qr_session_id: session.id,
    })
    .select('*')
    .single();

  if (evtErr || !inserted) {
    return jsonResponse({ error: evtErr?.message ?? 'Failed to record QR punch.' }, 500);
  }

  await admin.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_label: 'intern',
    organization_id: session.organization_id,
    placement_id: placement.id,
    entity_type: 'attendance_event',
    entity_id: inserted.id,
    action: 'qr_attendance_recorded',
    after_state: { event_type: resolvedAction, qr_session_id: session.id, slot },
  });

  return jsonResponse({
    committed: true,
    event: inserted,
  });
});
