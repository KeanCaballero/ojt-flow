/**
 * M1 Live Supabase RLS, Column-Guard & App-Secrets Verification Suite (Review Focus #3)
 *
 * Runs against a dedicated local Supabase stack (`npx supabase start`) or dedicated
 * non-production Dev Supabase project (`ojt-flow-dev`).
 *
 * Env required when executing live:
 *   SUPABASE_TEST_URL=http://127.0.0.1:54321 (or dev project URL)
 *   SUPABASE_TEST_PUBLISHABLE_KEY=<anon/publishable key>
 *   SUPABASE_TEST_INTERN_A_EMAIL / SUPABASE_TEST_INTERN_A_PASSWORD
 *   SUPABASE_TEST_INTERN_B_EMAIL / SUPABASE_TEST_INTERN_B_PASSWORD
 *
 * Never point this suite at production credentials or another app's project.
 */
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const TEST_URL = process.env.SUPABASE_TEST_URL;
const TEST_KEY = process.env.SUPABASE_TEST_PUBLISHABLE_KEY;
const INTERN_A_EMAIL = process.env.SUPABASE_TEST_INTERN_A_EMAIL;
const INTERN_A_PASSWORD = process.env.SUPABASE_TEST_INTERN_A_PASSWORD;
const INTERN_B_EMAIL = process.env.SUPABASE_TEST_INTERN_B_EMAIL;
const INTERN_B_PASSWORD = process.env.SUPABASE_TEST_INTERN_B_PASSWORD;

const hasLiveEnv = Boolean(
  TEST_URL &&
    TEST_KEY &&
    INTERN_A_EMAIL &&
    INTERN_A_PASSWORD &&
    INTERN_B_EMAIL &&
    INTERN_B_PASSWORD,
);

const describeLive = hasLiveEnv ? describe : describe.skip;

async function signInAs(email: string, password: string) {
  const client = createClient(TEST_URL!, TEST_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    throw new Error(`Failed to authenticate test user ${email}: ${error?.message ?? 'no user'}`);
  }
  return { client, user: data.user };
}

describeLive('M1 live Supabase RLS, immutability, column-guard & app_secrets isolation', () => {
  it('1. provisions profile on signup with id = auth.uid() and default Asia/Manila timezone', async () => {
    const { client, user } = await signInAs(INTERN_A_EMAIL!, INTERN_A_PASSWORD!);
    const { data, error } = await client
      .from('profiles')
      .select('id, auth_user_id, timezone')
      .eq('id', user.id)
      .single();

    expect(error).toBeNull();
    expect(data?.id).toBe(user.id);
    expect(data?.auth_user_id).toBe(user.id);
    expect(data?.timezone).toBe('Asia/Manila');
  });

  it('2. blocks Intern B from reading or updating Intern A profile', async () => {
    const internA = await signInAs(INTERN_A_EMAIL!, INTERN_A_PASSWORD!);
    const internB = await signInAs(INTERN_B_EMAIL!, INTERN_B_PASSWORD!);

    const { data: readRows } = await internB.client
      .from('profiles')
      .select('id')
      .eq('id', internA.user.id);
    expect(readRows ?? []).toHaveLength(0);

    const { data: updatedRows } = await internB.client
      .from('profiles')
      .update({ full_name: 'Tampered Name' })
      .eq('id', internA.user.id)
      .select('id');
    expect(updatedRows ?? []).toHaveLength(0);
  });

  it('3. rejects direct profiles column tampering (deleted_at / auth_user_id) via BEFORE UPDATE guard', async () => {
    const { client, user } = await signInAs(INTERN_A_EMAIL!, INTERN_A_PASSWORD!);

    const { error: deleteAtErr } = await client
      .from('profiles')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', user.id);
    expect(deleteAtErr).not.toBeNull();

    const { error: authUidErr } = await client
      .from('profiles')
      .update({ auth_user_id: null })
      .eq('id', user.id);
    expect(authUidErr).not.toBeNull();

    const { error: emailErr } = await client
      .from('profiles')
      .update({ email: 'spoofed@example.com' })
      .eq('id', user.id);
    expect(emailErr).not.toBeNull();
  });

  it('4. blocks authenticated users from accessing app_secrets.qr_session_secrets', async () => {
    const { client } = await signInAs(INTERN_A_EMAIL!, INTERN_A_PASSWORD!);
    const { error } = await client.schema('app_secrets').from('qr_session_secrets').select('*');
    expect(error).not.toBeNull();
  });

  it('5. allows Personal ojt_placements INSERT, blocks non-null organization_id & direct org column tampering', async () => {
    const { client, user } = await signInAs(INTERN_A_EMAIL!, INTERN_A_PASSWORD!);

    const { data: created, error: createErr } = await client
      .from('ojt_placements')
      .insert({
        user_id: user.id,
        company_name: 'RLS Test Studio',
        required_hours: 486,
        start_date: '2026-06-01',
      })
      .select('id')
      .single();
    expect(createErr).toBeNull();
    expect(created?.id).toBeTruthy();

    const fakeOrgId = '00000000-0000-4000-8000-000000000099';
    const { error: insertOrgErr } = await client.from('ojt_placements').insert({
      user_id: user.id,
      organization_id: fakeOrgId,
      company_name: 'Forged Org Placement',
      required_hours: 486,
      start_date: '2026-06-01',
    });
    expect(insertOrgErr).not.toBeNull();

    const { error: tamperErr } = await client
      .from('ojt_placements')
      .update({ organization_id: fakeOrgId, include_pre_org_in_approved: true })
      .eq('id', created!.id);
    expect(tamperErr).not.toBeNull();
  });

  it('6. rejects direct client INSERT into immutable attendance_events', async () => {
    const { client, user } = await signInAs(INTERN_A_EMAIL!, INTERN_A_PASSWORD!);
    const { error } = await client.from('attendance_events').insert({
      client_event_id: crypto.randomUUID(),
      placement_id: crypto.randomUUID(),
      user_id: user.id,
      event_type: 'time_in',
      capture_method: 'manual',
      client_recorded_at: new Date().toISOString(),
      captured_local_date: '2026-06-01',
    });
    expect(error).not.toBeNull();
  });

  it('7. exposes seeded PH holidays and 4 system default report templates to authenticated users', async () => {
    const { client } = await signInAs(INTERN_A_EMAIL!, INTERN_A_PASSWORD!);

    const { data: holidays, error: holidayErr } = await client
      .from('holidays')
      .select('id, country_code')
      .eq('country_code', 'PH');
    expect(holidayErr).toBeNull();
    expect((holidays ?? []).length).toBeGreaterThanOrEqual(10);

    const { data: templates, error: tmplErr } = await client
      .from('report_templates')
      .select('report_type')
      .eq('is_system_default', true);
    expect(tmplErr).toBeNull();
    expect(templates?.map((t) => t.report_type).sort()).toEqual([
      'dtr_csc48',
      'dtr_standard',
      'monthly_summary',
      'weekly_accomplishment',
    ]);
  });
});
