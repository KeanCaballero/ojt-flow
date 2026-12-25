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

const approvePeriodSchema = z.object({
  action: z.literal('review_attendance'),
  organization_id: z.string().uuid(),
  placement_id: z.string().uuid(),
  intern_user_id: z.string().uuid(),
  scope_type: z.enum(['day', 'week']),
  period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  decision: z.enum(['approved', 'flagged']),
  comment: z.string().trim().max(500).nullable().optional(),
  snapshot_minutes: z.number().int().min(0),
});

const reviewCorrectionSchema = z.object({
  action: z.literal('review_correction'),
  correction_request_id: z.string().uuid(),
  decision: z.enum(['approved', 'rejected']),
  review_comment: z.string().trim().max(500).nullable().optional(),
});

const bodySchema = z.discriminatedUnion('action', [approvePeriodSchema, reviewCorrectionSchema]);

async function canReviewPlacement(
  admin: ReturnType<typeof createClient>,
  orgId: string,
  placementId: string,
  reviewerId: string,
): Promise<'org_admin' | 'supervisor' | null> {
  const { data: mem } = await admin
    .from('organization_members')
    .select('role, status')
    .eq('organization_id', orgId)
    .eq('user_id', reviewerId)
    .eq('status', 'active')
    .maybeSingle();

  if (!mem) return null;
  if (mem.role === 'org_admin') return 'org_admin';
  if (mem.role === 'supervisor') {
    const { data: assign } = await admin
      .from('supervisor_assignments')
      .select('id')
      .eq('organization_id', orgId)
      .eq('placement_id', placementId)
      .eq('supervisor_user_id', reviewerId)
      .eq('is_active', true)
      .maybeSingle();
    return assign ? 'supervisor' : null;
  }
  return null;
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

  if (parsed.data.action === 'review_attendance') {
    const d = parsed.data;
    if (d.decision === 'flagged' && (!d.comment || d.comment.trim().length < 3)) {
      return jsonResponse({ error: 'Flagging requires a comment (at least 3 characters).' }, 400);
    }

    const actorRole = await canReviewPlacement(admin, d.organization_id, d.placement_id, user.id);
    if (!actorRole) {
      return jsonResponse({ error: 'Forbidden: you are not assigned to review this placement.' }, 403);
    }

    // Weekly approval guard: refuse approving a week if any day's LATEST decision inside is still 'flagged'
    if (d.scope_type === 'week' && d.decision === 'approved') {
      const { data: dayApprovals } = await admin
        .from('supervisor_approvals')
        .select('period_start, decision, created_at')
        .eq('placement_id', d.placement_id)
        .eq('scope_type', 'day')
        .gte('period_start', d.period_start)
        .lte('period_end', d.period_end)
        .order('created_at', { ascending: false });

      const latestByDay = new Map<string, string>();
      for (const row of dayApprovals ?? []) {
        const dayKey = String(row.period_start);
        if (!latestByDay.has(dayKey)) {
          latestByDay.set(dayKey, String(row.decision));
        }
      }
      const hasUnresolvedFlag = Array.from(latestByDay.values()).some((dec) => dec === 'flagged');

      if (hasUnresolvedFlag) {
        return jsonResponse(
          { error: 'Resolve flagged days individually before approving the entire week.' },
          400,
        );
      }
    }

    const { data: approval, error: apErr } = await admin
      .from('supervisor_approvals')
      .insert({
        organization_id: d.organization_id,
        placement_id: d.placement_id,
        intern_user_id: d.intern_user_id,
        supervisor_user_id: user.id,
        scope_type: d.scope_type,
        period_start: d.period_start,
        period_end: d.period_end,
        decision: d.decision,
        comment: d.comment ?? null,
        snapshot_minutes: d.snapshot_minutes,
      })
      .select('*')
      .single();

    if (apErr || !approval) {
      return jsonResponse({ error: apErr?.message ?? 'Failed to save review decision.' }, 500);
    }

    await admin.from('notifications').insert({
      user_id: d.intern_user_id,
      organization_id: d.organization_id,
      type: d.decision === 'approved' ? 'attendance_approved' : 'attendance_flagged',
      title: d.decision === 'approved' ? 'Attendance approved' : 'Attendance flagged for review',
      body:
        d.comment ??
        `${d.period_start}${d.period_end !== d.period_start ? ` to ${d.period_end}` : ''} was ${d.decision}.`,
      action_url: '/app/attendance',
    });

    await admin.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_label: actorRole,
      organization_id: d.organization_id,
      placement_id: d.placement_id,
      entity_type: 'supervisor_approval',
      entity_id: approval.id,
      action: `attendance_${d.decision}`,
      after_state: { period_start: d.period_start, period_end: d.period_end, decision: d.decision },
    });

    return jsonResponse({ approval }, 201);
  }

  // review_correction
  const rc = parsed.data;
  if (rc.decision === 'rejected' && (!rc.review_comment || rc.review_comment.trim().length < 3)) {
    return jsonResponse({ error: 'Rejecting a correction requires a comment (at least 3 chars).' }, 400);
  }

  const { data: reqRow } = await admin
    .from('correction_requests')
    .select('*')
    .eq('id', rc.correction_request_id)
    .maybeSingle();

  if (!reqRow) return jsonResponse({ error: 'Correction request not found.' }, 404);
  if (reqRow.status !== 'pending') {
    return jsonResponse({ error: `Correction request is already ${reqRow.status}.` }, 400);
  }

  const actorRole = await canReviewPlacement(
    admin,
    reqRow.organization_id as string,
    reqRow.placement_id as string,
    user.id,
  );
  if (!actorRole) {
    return jsonResponse({ error: 'Forbidden: not authorized to review this correction.' }, 403);
  }

  const { data: updatedReq, error: updErr } = await admin.rpc('service_review_correction_request', {
    p_request_id: reqRow.id,
    p_status: rc.decision,
    p_reviewer_id: user.id,
    p_comment: rc.review_comment ?? null,
  });

  if (updErr) {
    return jsonResponse({ error: updErr.message }, 400);
  }

  let adjustment = null;
  if (rc.decision === 'approved') {
    const payload = (reqRow.requested_payload ?? {}) as Record<string, unknown>;
    const { data: adj, error: adjErr } = await admin
      .from('attendance_adjustments')
      .insert({
        placement_id: reqRow.placement_id,
        user_id: reqRow.user_id,
        business_date: reqRow.business_date,
        target_event_id: reqRow.target_event_id,
        correction_request_id: reqRow.id,
        adjustment_type: reqRow.requested_type,
        effective_event_type: (payload.effective_event_type as string | null) ?? null,
        adjusted_timestamp: (payload.adjusted_timestamp as string | null) ?? null,
        minutes_delta:
          typeof payload.minutes_delta === 'number' ? payload.minutes_delta : null,
        reason: reqRow.reason,
        applied_by: user.id,
        actor_role: actorRole,
      })
      .select('*')
      .single();

    if (adjErr) {
      return jsonResponse({ error: adjErr.message }, 500);
    }
    adjustment = adj;
  }

  await admin.from('notifications').insert({
    user_id: reqRow.user_id,
    organization_id: reqRow.organization_id,
    type: rc.decision === 'approved' ? 'correction_approved' : 'correction_rejected',
    title:
      rc.decision === 'approved'
        ? 'Correction request approved'
        : 'Correction request rejected',
    body: rc.review_comment ?? `Your correction for ${reqRow.business_date} was ${rc.decision}.`,
    action_url: '/app/attendance',
  });

  await admin.from('audit_logs').insert({
    actor_user_id: user.id,
    actor_label: actorRole,
    organization_id: reqRow.organization_id,
    placement_id: reqRow.placement_id,
    entity_type: 'correction_request',
    entity_id: reqRow.id,
    action: `correction_request_${rc.decision}`,
    after_state: { decision: rc.decision, adjustment_id: adjustment?.id ?? null },
  });

  return jsonResponse({ request: updatedReq, adjustment });
});
