import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ALL_PUBLIC_TABLES = [
  'profiles',
  'organizations',
  'organization_members',
  'organization_invitations',
  'ojt_placements',
  'work_schedules',
  'holidays',
  'supervisor_assignments',
  'qr_sessions',
  'attendance_events',
  'correction_requests',
  'attendance_adjustments',
  'qr_scan_attempts',
  'supervisor_approvals',
  'audit_logs',
  'daily_accomplishments',
  'accomplishment_attachments',
  'accomplishment_comments',
  'report_templates',
  'notifications',
  'push_subscriptions',
  'verification_share_links',
] as const;

const COLUMN_GUARDED_TABLES = [
  'profiles',
  'ojt_placements',
  'notifications',
  'correction_requests',
  'qr_sessions',
  'organization_invitations',
  'verification_share_links',
] as const;

const IMMUTABLE_TABLES = [
  'attendance_events',
  'attendance_adjustments',
  'supervisor_approvals',
  'audit_logs',
] as const;

function readAllMigrations(): { files: string[]; sql: string } {
  const migrationsDir = resolve('supabase/migrations');
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const sql = files.map((f) => readFileSync(join(migrationsDir, f), 'utf8')).join('\n\n');
  return { files, sql };
}

describe('M1 Supabase migrations static security & schema audit (Review Focus #3)', () => {
  it('ships all 11 ordered SQL migrations and exposes only public in supabase/config.toml', () => {
    const { files } = readAllMigrations();
    expect(files.length).toBe(11);
    expect(files[0]).toContain('001_');
    expect(files[1]).toContain('002_');
    expect(files[2]).toContain('003_');
    expect(files[3]).toContain('004_');
    expect(files[4]).toContain('005_');
    expect(files[5]).toContain('006_');
    expect(files[6]).toContain('007_');
    expect(files[7]).toContain('008_');
    expect(files[8]).toContain('009_');
    expect(files[9]).toContain('010_');
    expect(files[10]).toContain('011_');

    const configToml = readFileSync(resolve('supabase/config.toml'), 'utf8');
    expect(configToml).toMatch(/schemas\s*=\s*\[\s*"public"\s*\]/);
    expect(configToml).not.toContain('"app_secrets"');
    expect(configToml).not.toContain('"private"');
  });

  it('creates all 22 public tables with ENABLE and FORCE ROW LEVEL SECURITY', () => {
    const { sql } = readAllMigrations();
    for (const table of ALL_PUBLIC_TABLES) {
      expect(sql, `missing table public.${table}`).toMatch(
        new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.${table}\\b`, 'i'),
      );
      expect(sql, `missing ENABLE RLS on public.${table}`).toMatch(
        new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`, 'i'),
      );
      expect(sql, `missing FORCE RLS on public.${table}`).toMatch(
        new RegExp(`alter\\s+table\\s+public\\.${table}\\s+force\\s+row\\s+level\\s+security`, 'i'),
      );
    }
  });

  it('isolates app_secrets with zero client grants, avoids deprecated auth.role(), and wraps auth.uid()', () => {
    const { sql } = readAllMigrations();
    expect(sql).toMatch(/create\s+schema\s+(?:if\s+not\s+exists\s+)?app_secrets/i);
    expect(sql).toMatch(
      /revoke\s+all\s+on\s+schema\s+app_secrets\s+from\s+public,\s*anon,\s*authenticated/i,
    );
    expect(sql).toMatch(/create\s+table\s+(?:if\s+not\s+exists\s+)?app_secrets\.qr_session_secrets/i);
    expect(sql).not.toMatch(/auth\.role\s*\(\s*\)/i);
    expect(sql).toMatch(/\(\s*select\s+auth\.uid\(\)\s*\)/i);
  });

  it('installs column-guard triggers, immutability triggers, optimistic version trigger, privacy consent stamping, and RPCs', () => {
    const { sql } = readAllMigrations();
    for (const table of COLUMN_GUARDED_TABLES) {
      expect(sql, `missing BEFORE UPDATE guard trigger on public.${table}`).toMatch(
        new RegExp(`before\\s+update\\s+on\\s+public\\.${table}\\b`, 'i'),
      );
    }
    for (const table of IMMUTABLE_TABLES) {
      expect(sql, `missing immutability trigger on public.${table}`).toMatch(
        new RegExp(`before\\s+update\\s+or\\s+delete\\s+on\\s+public\\.${table}\\b`, 'i'),
      );
    }
    expect(sql).toMatch(/privacy_accepted_at/i);
    expect(sql).toMatch(/version_conflict/i);
    expect(sql).toMatch(/create\s+(?:or\s+replace\s+)?function\s+public\.get_peer_profiles/i);
    expect(sql).toMatch(
      /create\s+(?:or\s+replace\s+)?function\s+public\.create_self_reminder_notification/i,
    );
  });

  it('configures private ojt-attachments bucket and seeds PH holidays + 4 default report templates', () => {
    const { sql } = readAllMigrations();
    expect(sql).toMatch(/'ojt-attachments'/);
    expect(sql).toContain("'dtr_csc48'");
    expect(sql).toContain("'dtr_standard'");
    expect(sql).toContain("'weekly_accomplishment'");
    expect(sql).toContain("'monthly_summary'");
    expect(sql).toContain("'PH'");
  });
});

describe('M1 SQL review security hardening assertions (Findings #1-#6, #11)', () => {
  it('#1 locks supervisor_assignments to matching org placement/members and validates org in is_assigned_supervisor + get_peer_profiles', () => {
    const { sql } = readAllMigrations();
    expect(sql).toMatch(/before\s+update\s+on\s+public\.supervisor_assignments\b/i);
    expect(sql).toMatch(/supervisor_assignments_insert_admin[\s\S]*assigned_by\s*=\s*\(\s*select\s+auth\.uid\(\)\s*\)/i);
    expect(sql).toMatch(/is_assigned_supervisor[\s\S]*join\s+public\.ojt_placements\s+p/i);
    expect(sql).toMatch(/get_peer_profiles[\s\S]*join\s+public\.ojt_placements\s+p/i);
  });

  it('#2 avoids PostgreSQL NULL <> true trap in guard_daily_accomplishment_version and scopes update_own to owner placement', () => {
    const { sql } = readAllMigrations();
    expect(sql).not.toMatch(/current_setting\('app\.trusted_mutation',\s*true\)\s*<>\s*'true'/i);
    expect(sql).toMatch(
      /guard_daily_accomplishment_version[\s\S]*current_setting\('app\.trusted_mutation',\s*true\)\s+is\s+distinct\s+from\s+'true'/i,
    );
    expect(sql).toMatch(
      /daily_accomplishments_update_own[\s\S]*with\s+check[\s\S]*p\.user_id\s*=\s*\(\s*select\s+auth\.uid\(\)\s*\)/i,
    );
  });

  it('#3 enforces report_templates exclusive ownership and locks accomplishment_comments immutable columns', () => {
    const { sql } = readAllMigrations();
    expect(sql).toMatch(/chk_report_templates_exclusive_owner/i);
    expect(sql).toMatch(/before\s+update\s+on\s+public\.accomplishment_comments\b/i);
  });

  it('#4 eliminates unsafe ::uuid casts in Storage RLS policies and blocks detached-placement overwrites', () => {
    const { sql } = readAllMigrations();
    expect(sql).not.toMatch(/storage\.foldername\(name\)\)\[\d\]\)::uuid/i);
    expect(sql).toMatch(/ojt_attachments_update_owner[\s\S]*org_detached_at\s+is\s+null/i);
  });

  it('#5 avoids throwing ::boolean casts on raw_user_meta_data and org settings JSON', () => {
    const { sql } = readAllMigrations();
    expect(sql).not.toMatch(/raw_user_meta_data->>'privacy_accepted'\)::boolean/i);
    expect(sql).not.toMatch(/o\.settings->>'allow_supervisor_qr'\)::boolean/i);
  });

  it('#6 protects id/created_at and repeat revocation across all column guards and coalesces NULL auth.uid()', () => {
    const { sql } = readAllMigrations();
    expect(sql).toMatch(/guard_ojt_placements_update[\s\S]*coalesce\(old\.user_id\s*=\s*v_uid,\s*false\)/i);
    expect(sql).toMatch(/guard_qr_sessions_update[\s\S]*old\.is_active\s*<>\s*true/i);
    expect(sql).toMatch(/guard_verification_share_links_update[\s\S]*old\.revoked_at\s+is\s+not\s+null/i);
    expect(sql).toMatch(/guard_correction_requests_update[\s\S]*new\.created_at\s+is\s+distinct\s+from\s+old\.created_at/i);
  });

  it('#11 blocks direct client profiles.email tampering and syncs auth.users email changes via trigger', () => {
    const { sql } = readAllMigrations();
    expect(sql).toMatch(/guard_profiles_update[\s\S]*new\.email\s+is\s+distinct\s+from\s+old\.email/i);
    expect(sql).toMatch(/after\s+update\s+of\s+email\s+on\s+auth\.users/i);
  });

  it('defines atomic public.set_primary_placement RPC in migration 007 (Q6)', () => {
    const { sql } = readAllMigrations();
    expect(sql).toMatch(/create\s+(?:or\s+replace\s+)?function\s+public\.set_primary_placement/i);
    expect(sql).toMatch(/security\s+invoker/i);
  });
});
