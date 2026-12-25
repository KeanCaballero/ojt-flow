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

const exportBodySchema = z.object({
  action: z.literal('export_all'),
});

const deleteBodySchema = z.object({
  action: z.literal('delete_account'),
  confirm_text: z.string(),
});

const bodySchema = z.discriminatedUnion('action', [exportBodySchema, deleteBodySchema]);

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

  if (parsed.data.action === 'export_all') {
    const [
      profileRes,
      placementsRes,
      eventsRes,
      adjustmentsRes,
      journalsRes,
      shareLinksRes,
      membershipsRes,
    ] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin
        .from('ojt_placements')
        .select('*, work_schedules(*)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true }),
      admin
        .from('attendance_events')
        .select('*')
        .eq('user_id', user.id)
        .order('client_recorded_at', { ascending: true }),
      admin
        .from('attendance_adjustments')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true }),
      admin
        .from('daily_accomplishments')
        .select('*')
        .eq('user_id', user.id)
        .order('entry_date', { ascending: true }),
      admin
        .from('verification_share_links')
        .select('id, placement_id, label, period_start, period_end, expires_at, revoked_at, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      admin
        .from('organization_members')
        .select('organization_id, role, status, joined_at, left_at')
        .eq('user_id', user.id),
    ]);

    const firstQueryErr =
      profileRes.error ||
      placementsRes.error ||
      eventsRes.error ||
      adjustmentsRes.error ||
      journalsRes.error ||
      shareLinksRes.error ||
      membershipsRes.error;

    if (firstQueryErr) {
      return jsonResponse({ error: firstQueryErr.message || 'Unable to export personal data.' }, 500);
    }

    return jsonResponse({
      schema_version: '1.1',
      exported_at: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email ?? null,
      },
      data: {
        profile: profileRes.data ?? null,
        placements: placementsRes.data ?? [],
        attendance_events: eventsRes.data ?? [],
        attendance_adjustments: adjustmentsRes.data ?? [],
        daily_accomplishments: journalsRes.data ?? [],
        verification_share_links: shareLinksRes.data ?? [],
        organization_memberships: membershipsRes.data ?? [],
      },
    });
  }

  // action === 'delete_account'
  if (parsed.data.confirm_text.trim() !== 'DELETE') {
    return jsonResponse({ error: 'Type DELETE exactly to confirm permanent account deletion.' }, 400);
  }

  // 1. Erase DB rows via service_role RPC (enables app.allow_erasure for immutable ledger tables,
  //    guards sole org_admin, returns exact ojt-attachments paths, and scrubs/deletes profile)
  const { data: eraseRes, error: eraseErr } = await admin.rpc('service_erase_user_account', {
    p_user_id: user.id,
  });

  if (eraseErr) {
    return jsonResponse(
      { error: eraseErr.message || 'Unable to erase account data.' },
      eraseErr.code === '22023' ? 400 : 500,
    );
  }

  // 2. Best-effort purge of exact storage attachment paths in 'ojt-attachments'
  const storagePaths = Array.isArray((eraseRes as { storage_paths?: unknown } | null)?.storage_paths)
    ? ((eraseRes as { storage_paths: string[] }).storage_paths).filter((p) => typeof p === 'string' && p.length > 0)
    : [];
  if (storagePaths.length > 0) {
    try {
      await admin.storage.from('ojt-attachments').remove(storagePaths);
    } catch {
      // Non-fatal: DB rows are already erased
    }
  }

  // 3. Permanently delete auth.users record
  const { error: deleteErr } = await admin.auth.admin.deleteUser(user.id);
  if (deleteErr) {
    return jsonResponse({ error: deleteErr.message || 'Unable to delete auth account.' }, 500);
  }

  return jsonResponse({ deleted: true });
});
