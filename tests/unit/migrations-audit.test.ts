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
  it('ships all 6 ordered SQL migrations and exposes only public in supabase/config.toml', () => {
    const { files } = readAllMigrations();
    expect(files.length).toBe(6);
    expect(files[0]).toContain('001_');
    expect(files[1]).toContain('002_');
    expect(files[2]).toContain('003_');
    expect(files[3]).toContain('004_');
    expect(files[4]).toContain('005_');
    expect(files[5]).toContain('006_');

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
