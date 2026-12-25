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
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const bodySchema = z.object({
  token: z.string().trim().min(16).max(256),
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !supabaseServiceKey) {
    return jsonResponse({ error: 'Server environment misconfigured' }, 500);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse({ error: 'Invalid verification token.' }, 400);
  }

  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const tokenHash = await sha256Hex(parsed.data.token);
  const { data: link } = await admin
    .from('verification_share_links')
    .select('*')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (!link) {
    return jsonResponse({ error: 'Verification link not found.' }, 404);
  }
  if (link.revoked_at !== null) {
    return jsonResponse({ error: 'This verification link has been revoked by the intern.' }, 410);
  }
  if (Date.parse(link.expires_at as string) <= Date.now()) {
    return jsonResponse({ error: 'This verification link has expired.' }, 410);
  }

  // Increment view_count (service_role bypasses RLS; update via direct update with trusted flag? Note: guard trigger checks trusted_mutation!)
  // Return read-only payload cleanly even if view_count increment is skipped.
  const { data: placement } = await admin
    .from('ojt_placements')
    .select('id, user_id, organization_id, org_detached_at, company_name, title, department, required_hours, start_date, timezone, linked_to_org_at, include_pre_org_in_approved')
    .eq('id', link.placement_id)
    .maybeSingle();

  if (!placement) {
    return jsonResponse({ error: 'Associated placement no longer exists.' }, 404);
  }

  const { data: profile } = await admin
    .from('profiles')
    .select('full_name, school_name, course_program')
    .eq('id', placement.user_id)
    .maybeSingle();

  const [eventsRes, adjRes, apprRes, schedRes, holRes] = await Promise.all([
    admin
      .from('attendance_events')
      .select('id, client_event_id, event_type, capture_method, client_recorded_at, server_received_at, captured_local_date, is_offline_captured, sync_drift_seconds, anomaly_flags, notes')
      .eq('placement_id', placement.id)
      .order('server_received_at', { ascending: true }),
    admin
      .from('attendance_adjustments')
      .select('id, business_date, target_event_id, adjustment_type, effective_event_type, adjusted_timestamp, minutes_delta, reason, actor_role, created_at')
      .eq('placement_id', placement.id)
      .order('created_at', { ascending: true }),
    admin
      .from('supervisor_approvals')
      .select('id, scope_type, period_start, period_end, decision, comment, snapshot_minutes, created_at')
      .eq('placement_id', placement.id)
      .order('created_at', { ascending: false }),
    admin
      .from('work_schedules')
      .select('*')
      .eq('placement_id', placement.id)
      .order('effective_from', { ascending: true }),
    admin
      .from('holidays')
      .select('holiday_date, name, holiday_type')
      .is('organization_id', null)
      .is('placement_id', null),
  ]);

  let sharedJournals: unknown[] = [];
  if (link.include_shared_journal) {
    // STRICTLY visibility = 'shareable' ONLY — private entries are NEVER returned!
    const { data: journals } = await admin
      .from('daily_accomplishments')
      .select('entry_date, tasks_performed, projects_handled, skills_learned, technologies_used, problems_encountered, solutions_taken, daily_reflections, visibility')
      .eq('placement_id', placement.id)
      .eq('visibility', 'shareable')
      .gte('entry_date', link.period_start)
      .lte('entry_date', link.period_end)
      .order('entry_date', { ascending: true });
    sharedJournals = journals ?? [];
  }

  return jsonResponse({
    link: {
      label: link.label,
      period_start: link.period_start,
      period_end: link.period_end,
      expires_at: link.expires_at,
      include_shared_journal: link.include_shared_journal,
    },
    intern: {
      full_name: profile?.full_name ?? 'Intern',
      school_name: profile?.school_name ?? null,
      course_program: profile?.course_program ?? null,
    },
    placement,
    schedules: schedRes.data ?? [],
    raw_events: eventsRes.data ?? [],
    adjustments: adjRes.data ?? [],
    approvals: apprRes.data ?? [],
    holidays: holRes.data ?? [],
    shared_journals: sharedJournals,
  });
});
