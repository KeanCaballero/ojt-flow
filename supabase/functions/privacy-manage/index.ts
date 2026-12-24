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
    const [profileRes, placementsRes, eventsRes, journalsRes, shareLinksRes, membershipsRes] =
      await Promise.all([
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
          .order('recorded_at', { ascending: true }),
        admin
          .from('daily_accomplishments')
          .select('*')
          .eq('user_id', user.id)
          .order('entry_date', { ascending: true }),
        admin
          .from('report_share_links')
          .select('id, placement_id, title, range_start, range_end, expires_at, revoked_at, created_at')
          .eq('created_by', user.id)
          .order('created_at', { ascending: false }),
        admin
          .from('organization_members')
          .select('organization_id, role, status, joined_at')
          .eq('user_id', user.id),
      ]);

    return jsonResponse({
      schema_version: '1.0',
      exported_at: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email ?? null,
      },
      data: {
        profile: profileRes.data ?? null,
        placements: placementsRes.data ?? [],
        attendance_events: eventsRes.data ?? [],
        daily_accomplishments: journalsRes.data ?? [],
        share_links: shareLinksRes.data ?? [],
        organization_memberships: membershipsRes.data ?? [],
      },
    });
  }

  // action === 'delete_account'
  if (parsed.data.confirm_text.trim() !== 'DELETE') {
    return jsonResponse({ error: 'Type DELETE exactly to confirm permanent account deletion.' }, 400);
  }

  // Best-effort purge of user's private journal attachments in Storage
  try {
    const { data: files } = await admin.storage.from('journal-attachments').list(user.id, {
      limit: 1000,
    });
    if (files && files.length > 0) {
      const paths = files.map((f) => `${user.id}/${f.name}`);
      await admin.storage.from('journal-attachments').remove(paths);
    }
  } catch {
    // Non-fatal: continue deleting auth user & cascading rows
  }

  const { error: deleteErr } = await admin.auth.admin.deleteUser(user.id);
  if (deleteErr) {
    return jsonResponse({ error: deleteErr.message || 'Unable to delete account.' }, 500);
  }

  return jsonResponse({ deleted: true });
});
