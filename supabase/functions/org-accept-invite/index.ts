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

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

const previewSchema = z.object({
  action: z.literal('preview'),
  token: z.string().trim().min(16).max(256),
});

const acceptSchema = z.object({
  action: z.literal('accept'),
  token: z.string().trim().min(16).max(256),
  placement_mode: z.enum(['link_existing', 'create_new']).default('create_new'),
  existing_placement_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(100).optional(),
  required_hours: z.number().min(10).max(5000).optional(),
});

const bodySchema = z.discriminatedUnion('action', [previewSchema, acceptSchema]);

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

  const tokenHash = await sha256Hex(parsed.data.token);
  const { data: invite, error: invErr } = await admin
    .from('organization_invitations')
    .select('*, organizations(id, name, slug, default_timezone)')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (invErr || !invite) {
    return jsonResponse({ error: 'Invitation not found or invalid link.' }, 404);
  }

  if (invite.status !== 'pending') {
    return jsonResponse({ error: `This invitation is already ${invite.status}.` }, 400);
  }

  if (Date.parse(invite.expires_at as string) < Date.now()) {
    return jsonResponse({ error: 'This invitation has expired. Ask your admin for a new link.' }, 400);
  }

  const org = invite.organizations as {
    id: string;
    name: string;
    slug: string;
    default_timezone: string;
  } | null;
  if (!org) {
    return jsonResponse({ error: 'Organization no longer exists.' }, 404);
  }

  const emailMatches =
    typeof user.email === 'string' &&
    user.email.trim().toLowerCase() === String(invite.email).trim().toLowerCase();

  if (parsed.data.action === 'preview') {
    return jsonResponse({
      invitation: {
        id: invite.id,
        organization_id: org.id,
        organization_name: org.name,
        organization_slug: org.slug,
        invited_role: invite.invited_role,
        invited_email: invite.email,
        expires_at: invite.expires_at,
        email_matches: emailMatches,
      },
    });
  }

  if (!emailMatches) {
    return jsonResponse(
      {
        error: `This invite was sent to ${invite.email}. Sign in with that email address to accept.`,
      },
      403,
    );
  }

  // Upsert active organization membership
  const { data: existingMem } = await admin
    .from('organization_members')
    .select('id')
    .eq('organization_id', org.id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (existingMem) {
    const { error: reactivateErr } = await admin
      .from('organization_members')
      .update({ role: invite.invited_role, status: 'active', left_at: null })
      .eq('id', existingMem.id);
    if (reactivateErr) {
      return jsonResponse({ error: 'Failed to reactivate organization membership.' }, 500);
    }
  } else {
    const { error: memErr } = await admin.from('organization_members').insert({
      organization_id: org.id,
      user_id: user.id,
      role: invite.invited_role,
      status: 'active',
    });
    if (memErr) {
      return jsonResponse({ error: 'Failed to join organization.' }, 500);
    }
  }

  // Mark invite accepted
  await admin
    .from('organization_invitations')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('id', invite.id);

  let placement = null;
  if (invite.invited_role === 'intern') {
    if (parsed.data.placement_mode === 'link_existing' && parsed.data.existing_placement_id) {
      const { data: linked, error: linkErr } = await admin.rpc('service_link_placement_to_org', {
        p_placement_id: parsed.data.existing_placement_id,
        p_org_id: org.id,
        p_user_id: user.id,
      });
      if (linkErr) {
        return jsonResponse({ error: linkErr.message }, 400);
      }
      placement = linked;
    } else {
      const orgTz = org.default_timezone || 'Asia/Manila';
      const today = toLocalDate(new Date().toISOString(), orgTz);

      // Clear existing primary flag first to respect uq_ojt_placements_user_primary
      await admin
        .from('ojt_placements')
        .update({ is_primary: false })
        .eq('user_id', user.id)
        .eq('is_primary', true);

      const { data: created, error: plErr } = await admin
        .from('ojt_placements')
        .insert({
          user_id: user.id,
          organization_id: org.id,
          company_name: org.name,
          title: parsed.data.title ?? 'OJT Intern',
          required_hours: parsed.data.required_hours ?? 486,
          start_date: today,
          timezone: orgTz,
          status: 'active',
          is_primary: true,
          linked_to_org_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (plErr || !created) {
        return jsonResponse({ error: plErr?.message ?? 'Failed to create org placement.' }, 500);
      }

      await admin.from('work_schedules').insert({
        placement_id: created.id,
        effective_from: today,
        work_days: [1, 2, 3, 4, 5],
        scheduled_start_time: '08:00:00',
        scheduled_end_time: '17:00:00',
        is_overnight: false,
        break_policy: 'auto_deduct_fallback',
        default_break_minutes: 60,
        auto_break_threshold_minutes: 300,
        late_grace_minutes: 5,
        rounding_minutes: 1,
        count_overtime: false,
        max_creditable_minutes_per_day: 480,
      });
      placement = created;
    }
  }

  await admin.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_label: invite.invited_role,
    organization_id: org.id,
    placement_id: placement?.id ?? null,
    entity_type: 'organization_invitation',
    entity_id: invite.id,
    action: 'organization_invite_accepted',
    after_state: {
      role: invite.invited_role,
      placement_mode: parsed.data.placement_mode,
    },
  });

  return jsonResponse({
    accepted: true,
    organization: org,
    role: invite.invited_role,
    placement,
  });
});
