import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const EVENT_TYPES = ['time_in', 'break_in', 'break_out', 'time_out'] as const;
const CAPTURE_METHODS = ['manual', 'qr_kiosk', 'qr_window', 'offline_manual'] as const;
const MAX_SESSION_MS = 18 * 3600 * 1000;
const DUPLICATE_COOLDOWN_MS = 120 * 1000;
const DELAYED_SYNC_SECONDS = 900;
const CLOCK_SKEW_SECONDS = -120;

const eventSchema = z.object({
  client_event_id: z.string().uuid(),
  placement_id: z.string().uuid(),
  event_type: z.enum(EVENT_TYPES),
  capture_method: z.enum(CAPTURE_METHODS).default('manual'),
  client_recorded_at: z.string().datetime({ offset: true }),
  is_offline_captured: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
});

const batchSchema = z.object({
  events: z.array(eventSchema).min(1).max(50),
});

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

interface MiniEvent {
  id: string;
  event_type: (typeof EVENT_TYPES)[number];
  effective_ts: string;
}

interface DerivedShift {
  status: 'idle' | 'working' | 'on_break';
  openTimeInMs: number | null;
  lastEventType: (typeof EVENT_TYPES)[number] | null;
  lastEventMs: number | null;
}

function deriveShiftFromEvents(events: MiniEvent[]): DerivedShift {
  const sorted = [...events].sort((a, b) => Date.parse(a.effective_ts) - Date.parse(b.effective_ts));
  let status: 'idle' | 'working' | 'on_break' = 'idle';
  let openTimeInMs: number | null = null;
  let lastEventType: (typeof EVENT_TYPES)[number] | null = null;
  let lastEventMs: number | null = null;

  for (const ev of sorted) {
    const ms = Date.parse(ev.effective_ts);
    lastEventType = ev.event_type;
    lastEventMs = ms;

    if (ev.event_type === 'time_in') {
      if (status === 'idle' || (openTimeInMs !== null && ms - openTimeInMs > MAX_SESSION_MS)) {
        status = 'working';
        openTimeInMs = ms;
      }
    } else if (ev.event_type === 'break_in' && status === 'working') {
      status = 'on_break';
    } else if (ev.event_type === 'break_out' && status === 'on_break') {
      status = 'working';
    } else if (ev.event_type === 'time_out' && (status === 'working' || status === 'on_break')) {
      status = 'idle';
      openTimeInMs = null;
    }
  }

  return { status, openTimeInMs, lastEventType, lastEventMs };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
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
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = batchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }

  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const placementIds = Array.from(new Set(parsed.data.events.map((e) => e.placement_id)));
  const { data: placements, error: placementErr } = await admin
    .from('ojt_placements')
    .select('id, user_id, organization_id, timezone, status, org_detached_at')
    .in('id', placementIds);

  if (placementErr) {
    return jsonResponse({ error: 'Failed to load placement metadata' }, 500);
  }

  const placementMap = new Map(
    (placements ?? []).map((p) => [p.id as string, p]),
  );

  // Sort incoming batch chronologically by client_recorded_at
  const orderedEvents = [...parsed.data.events].sort(
    (a, b) => Date.parse(a.client_recorded_at) - Date.parse(b.client_recorded_at),
  );

  const serverNowIso = new Date().toISOString();
  const serverNowMs = Date.parse(serverNowIso);
  const results: Array<Record<string, unknown>> = [];

  for (const item of orderedEvents) {
    const placement = placementMap.get(item.placement_id);
    if (!placement || placement.user_id !== user.id) {
      results.push({
        client_event_id: item.client_event_id,
        status: 'rejected',
        reason: 'placement_not_found',
      });
      continue;
    }

    if (placement.status !== 'active' || placement.org_detached_at !== null) {
      results.push({
        client_event_id: item.client_event_id,
        status: 'rejected',
        reason: 'placement_inactive',
      });
      continue;
    }

    // 1. Idempotency check
    const { data: existing } = await admin
      .from('attendance_events')
      .select('*')
      .eq('client_event_id', item.client_event_id)
      .maybeSingle();

    if (existing) {
      if (existing.user_id !== user.id) {
        results.push({
          client_event_id: item.client_event_id,
          status: 'rejected',
          reason: 'client_event_id_conflict',
        });
      } else {
        results.push({
          client_event_id: item.client_event_id,
          status: 'duplicate_idempotent',
          event: existing,
        });
      }
      continue;
    }

    // 2. Load recent 48h events & void adjustments to evaluate shift state machine
    const sinceIso = new Date(serverNowMs - 48 * 3600 * 1000).toISOString();
    const { data: recentRaw } = await admin
      .from('attendance_events')
      .select('id, event_type, client_recorded_at, server_received_at, is_offline_captured')
      .eq('placement_id', item.placement_id)
      .gte('server_received_at', sinceIso)
      .order('server_received_at', { ascending: true });

    const { data: recentAdj } = await admin
      .from('attendance_adjustments')
      .select('target_event_id, adjustment_type, effective_event_type, adjusted_timestamp')
      .eq('placement_id', item.placement_id)
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: true });

    const voidedIds = new Set<string>();
    const overrideMap = new Map<string, string>();
    const syntheticEvents: MiniEvent[] = [];

    for (const adj of recentAdj ?? []) {
      if (adj.adjustment_type === 'void_duplicate_event' && adj.target_event_id) {
        voidedIds.add(adj.target_event_id);
      } else if (adj.adjustment_type === 'override_timestamp' && adj.target_event_id && adj.adjusted_timestamp) {
        overrideMap.set(adj.target_event_id, adj.adjusted_timestamp);
      } else if (adj.adjustment_type === 'add_missing_event' && adj.effective_event_type && adj.adjusted_timestamp) {
        syntheticEvents.push({
          id: `syn-${adj.adjusted_timestamp}`,
          event_type: adj.effective_event_type,
          effective_ts: adj.adjusted_timestamp,
        });
      }
    }

    const activeRecent: MiniEvent[] = [
      ...(recentRaw ?? [])
        .filter((r) => !voidedIds.has(r.id))
        .map((r) => ({
          id: r.id as string,
          event_type: r.event_type as (typeof EVENT_TYPES)[number],
          effective_ts:
            overrideMap.get(r.id as string) ??
            (r.is_offline_captured ? (r.client_recorded_at as string) : (r.server_received_at as string)),
        })),
      ...syntheticEvents,
    ];

    const shift = deriveShiftFromEvents(activeRecent);
    const clientMs = Date.parse(item.client_recorded_at);
    const effectiveNowIso = item.is_offline_captured ? item.client_recorded_at : serverNowIso;
    const effectiveNowMs = Date.parse(effectiveNowIso);
    const syncDriftSeconds = Math.round((serverNowMs - clientMs) / 1000);

    const anomalyFlags: string[] = [];
    if (item.is_offline_captured) {
      if (syncDriftSeconds > DELAYED_SYNC_SECONDS) {
        anomalyFlags.push('delayed_sync');
      }
      if (syncDriftSeconds < CLOCK_SKEW_SECONDS) {
        anomalyFlags.push('clock_skew');
      }
    }

    // 120s duplicate cooldown
    if (
      shift.lastEventType === item.event_type &&
      shift.lastEventMs !== null &&
      Math.abs(effectiveNowMs - shift.lastEventMs) < DUPLICATE_COOLDOWN_MS
    ) {
      if (!item.is_offline_captured) {
        results.push({
          client_event_id: item.client_event_id,
          status: 'rejected',
          reason: 'duplicate_cooldown',
        });
        continue;
      }
      anomalyFlags.push('duplicate_cooldown');
    }

    // State transition check
    let sequenceBlockedReason: string | null = null;
    let flaggedPriorMissingOut = false;

    if (item.event_type === 'time_in') {
      if (shift.status !== 'idle') {
        if (shift.openTimeInMs !== null && effectiveNowMs - shift.openTimeInMs > MAX_SESSION_MS) {
          flaggedPriorMissingOut = true;
        } else {
          sequenceBlockedReason = 'already_clocked_in';
        }
      }
    } else if (item.event_type === 'break_in') {
      if (shift.status !== 'working') {
        sequenceBlockedReason = shift.status === 'on_break' ? 'already_on_break' : 'not_clocked_in';
      }
    } else if (item.event_type === 'break_out') {
      if (shift.status !== 'on_break') {
        sequenceBlockedReason = 'not_on_break';
      }
    } else if (item.event_type === 'time_out') {
      if (shift.status === 'idle') {
        sequenceBlockedReason = 'not_clocked_in';
      }
    }

    if (sequenceBlockedReason) {
      if (!item.is_offline_captured) {
        results.push({
          client_event_id: item.client_event_id,
          status: 'rejected',
          reason: sequenceBlockedReason,
        });
        continue;
      }
      anomalyFlags.push('sequence_conflict');
    }

    const capturedLocalDate = toLocalDate(effectiveNowIso, placement.timezone as string);
    const captureMethod = item.is_offline_captured ? 'offline_manual' : item.capture_method;

    const { data: inserted, error: insertErr } = await admin
      .from('attendance_events')
      .insert({
        client_event_id: item.client_event_id,
        placement_id: item.placement_id,
        user_id: user.id,
        organization_id: placement.organization_id,
        event_type: item.event_type,
        capture_method: captureMethod,
        client_recorded_at: item.client_recorded_at,
        server_received_at: serverNowIso,
        captured_local_date: capturedLocalDate,
        is_offline_captured: item.is_offline_captured,
        sync_drift_seconds: syncDriftSeconds,
        anomaly_flags: anomalyFlags,
        notes: item.notes ?? null,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      results.push({
        client_event_id: item.client_event_id,
        status: 'rejected',
        reason: insertErr?.message ?? 'insert_failed',
      });
      continue;
    }

    await admin.from('audit_logs').insert({
      actor_user_id: user.id,
      actor_label: 'intern',
      organization_id: placement.organization_id,
      placement_id: item.placement_id,
      entity_type: 'attendance_event',
      entity_id: inserted.id,
      action: item.is_offline_captured ? 'offline_attendance_synced' : 'attendance_event_recorded',
      after_state: {
        event_type: inserted.event_type,
        capture_method: inserted.capture_method,
        captured_local_date: inserted.captured_local_date,
        anomaly_flags: inserted.anomaly_flags,
        flagged_prior_missing_out: flaggedPriorMissingOut,
      },
    });

    results.push({
      client_event_id: item.client_event_id,
      status: 'inserted',
      anomaly_flags: anomalyFlags,
      flagged_prior_missing_out: flaggedPriorMissingOut,
      event: inserted,
    });
  }

  return jsonResponse({
    server_time: serverNowIso,
    results,
  });
});
