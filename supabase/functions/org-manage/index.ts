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

function generateRawToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const createOrgBodySchema = z.object({
  action: z.literal('create_org'),
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,47}$/),
  industry: z.string().trim().max(80).nullable().optional(),
  timezone: z.string().trim().default('Asia/Manila'),
  allow_supervisor_qr: z.boolean().default(true),
});

const createInviteBodySchema = z.object({
  action: z.literal('create_invite'),
  organization_id: z.string().uuid(),
  email: z.string().trim().toLowerCase().email(),
  invited_role: z.enum(['org_admin', 'supervisor', 'intern']).default('intern'),
  expires_in_days: z.number().int().min(1).max(30).default(7),
});

const detachMemberBodySchema = z.object({
  action: z.literal('detach_member'),
  organization_id: z.string().uuid(),
  target_user_id: z.string().uuid(),
});

const leaveOrgBodySchema = z.object({
  action: z.literal('leave_organization'),
  organization_id: z.string().uuid(),
});

const bodySchema = z.discriminatedUnion('action', [
  createOrgBodySchema,
  createInviteBodySchema,
  detachMemberBodySchema,
  leaveOrgBodySchema,
]);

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

  if (parsed.data.action === 'create_org') {
    const { data: org, error: orgErr } = await admin
      .from('organizations')
      .insert({
        name: parsed.data.name,
        slug: parsed.data.slug,
        industry: parsed.data.industry ?? null,
        default_timezone: parsed.data.timezone,
        settings: { allow_supervisor_qr: parsed.data.allow_supervisor_qr },
        created_by: user.id,
      })
      .select('*')
      .single();

    if (orgErr || !org) {
      return jsonResponse(
        { error: orgErr?.message?.includes('duplicate') ? 'That organization slug is already taken.' : orgErr?.message ?? 'Failed to create organization.' },
        400,
      );
    }

    const { error: memErr } = await admin.from('organization_members').insert({
      organization_id: org.id,
      user_id: user.id,
      role: 'org_admin',
      status: 'active',
    });

    if (memErr) {
      await admin.from('organizations').delete().eq('id', org.id);
      return jsonResponse({ error: 'Failed to assign admin membership.' }, 500);
    }

    await admin.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_label: 'org_admin',
      organization_id: org.id,
      entity_type: 'organization',
      entity_id: org.id,
      action: 'organization_created',
      after_state: { name: org.name, slug: org.slug },
    });

    return jsonResponse({ organization: org }, 201);
  }

  const orgId = parsed.data.organization_id;

  // Self-service Leave Organization (allowed for any active member; sole org_admin guarded)
  if (parsed.data.action === 'leave_organization') {
    const { data: selfMem } = await admin
      .from('organization_members')
      .select('id, role, status')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();

    if (!selfMem) {
      return jsonResponse({ error: 'You are not an active member of this organization.' }, 404);
    }

    if (selfMem.role === 'org_admin') {
      const { count } = await admin
        .from('organization_members')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('role', 'org_admin')
        .eq('status', 'active');
      if ((count ?? 0) <= 1) {
        return jsonResponse(
          { error: 'Assign another Organization Admin before leaving this organization.' },
          400,
        );
      }
    }

    const { error: leaveErr } = await admin
      .from('organization_members')
      .update({ status: 'left', left_at: new Date().toISOString() })
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .eq('status', 'active');

    if (leaveErr) {
      return jsonResponse({ error: leaveErr.message || 'Unable to leave organization.' }, 500);
    }

    const { data: detachedCount, error: detachErr } = await admin.rpc(
      'service_detach_member_placements',
      {
        p_org_id: orgId,
        p_user_id: user.id,
      },
    );
    if (detachErr) {
      return jsonResponse({ error: detachErr.message || 'Unable to detach placements.' }, 500);
    }

    await admin.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_label: selfMem.role,
      organization_id: orgId,
      entity_type: 'organization_member',
      entity_id: user.id,
      action: 'organization_member_left',
      after_state: { detached_placements: detachedCount ?? 0 },
    });

    return jsonResponse({ left: true, detached_placements: detachedCount ?? 0 });
  }

  // Verify caller is active org_admin for create_invite & detach_member
  const { data: callerMem } = await admin
    .from('organization_members')
    .select('id, role, status')
    .eq('organization_id', orgId)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .eq('role', 'org_admin')
    .maybeSingle();

  if (!callerMem) {
    return jsonResponse({ error: 'Only an active Organization Admin can perform this action.' }, 403);
  }

  if (parsed.data.action === 'create_invite') {
    const rawToken = generateRawToken();
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(
      Date.now() + parsed.data.expires_in_days * 24 * 3600 * 1000,
    ).toISOString();

    const { data: invite, error: invErr } = await admin
      .from('organization_invitations')
      .insert({
        organization_id: orgId,
        email: parsed.data.email,
        invited_role: parsed.data.invited_role,
        token_hash: tokenHash,
        status: 'pending',
        invited_by: user.id,
        expires_at: expiresAt,
      })
      .select('*')
      .single();

    if (invErr || !invite) {
      return jsonResponse({ error: invErr?.message ?? 'Failed to create invitation.' }, 400);
    }

    await admin.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_label: 'org_admin',
      organization_id: orgId,
      entity_type: 'organization_invitation',
      entity_id: invite.id,
      action: 'organization_invite_created',
      after_state: { email: invite.email, invited_role: invite.invited_role },
    });

    return jsonResponse({ invitation: invite, raw_token: rawToken }, 201);
  }

  // detach_member
  const targetUserId = parsed.data.target_user_id;
  if (targetUserId === user.id) {
    const { count } = await admin
      .from('organization_members')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', orgId)
      .eq('role', 'org_admin')
      .eq('status', 'active');
    if ((count ?? 0) <= 1) {
      return jsonResponse({ error: 'Cannot detach the last active Organization Admin.' }, 400);
    }
  }

  const { error: removeErr } = await admin
    .from('organization_members')
    .update({ status: 'removed', left_at: new Date().toISOString() })
    .eq('organization_id', orgId)
    .eq('user_id', targetUserId)
    .eq('status', 'active');

  if (removeErr) {
    return jsonResponse({ error: removeErr.message || 'Unable to remove member.' }, 500);
  }

  const { data: detachedCount, error: detachErr } = await admin.rpc(
    'service_detach_member_placements',
    {
      p_org_id: orgId,
      p_user_id: targetUserId,
    },
  );
  if (detachErr) {
    return jsonResponse({ error: detachErr.message || 'Unable to detach member placements.' }, 500);
  }

  await admin.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_label: 'org_admin',
    organization_id: orgId,
    entity_type: 'organization_member',
    entity_id: targetUserId,
    action: 'organization_member_detached',
    after_state: { detached_placements: detachedCount ?? 0 },
  });

  return jsonResponse({ detached: true, detached_placements: detachedCount ?? 0 });
});
