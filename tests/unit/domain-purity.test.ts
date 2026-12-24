import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.endsWith('.ts') || entry.endsWith('.tsx')) {
      results.push(fullPath);
    }
  }
  return results;
}

const ALLOWED_EXTERNAL_IMPORTS = new Set(['zod']);
const IMPORT_SPECIFIER_REGEX = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

const FORBIDDEN_GLOBALS: Array<{ label: string; regex: RegExp }> = [
  { label: 'window global', regex: /\bwindow\b/ },
  { label: 'document global', regex: /\bdocument\b/ },
  { label: 'navigator global', regex: /\bnavigator\b/ },
  { label: 'localStorage global', regex: /\blocalStorage\b/ },
  { label: 'sessionStorage global', regex: /\bsessionStorage\b/ },
  { label: 'indexedDB global', regex: /\bindexedDB\b/ },
  { label: 'HTMLElement global', regex: /\bHTMLElement\b/ },
  { label: 'process global', regex: /\bprocess\./ },
];

export function checkModulePurity(source: string): string[] {
  const violations: string[] = [];
  for (const match of source.matchAll(IMPORT_SPECIFIER_REGEX)) {
    const specifier = match[1] ?? '';
    const isRelative = specifier.startsWith('./') || specifier.startsWith('../');
    if (!isRelative && !ALLOWED_EXTERNAL_IMPORTS.has(specifier)) {
      violations.push(`disallowed import "${specifier}"`);
    }
  }
  for (const { label, regex } of FORBIDDEN_GLOBALS) {
    if (regex.test(source)) {
      violations.push(`forbidden ${label}`);
    }
  }
  return violations;
}

describe('shared/domain pure-TS portability guard (Review Focus #5 & Finding #10)', () => {
  it('enforces an explicit import allowlist (zod + relative only) and blocks Node/DOM globals', () => {
    const domainDir = resolve('shared/domain');
    const files = collectTsFiles(domainDir);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      expect(checkModulePurity(source), `${file} has portability violations`).toEqual([]);
    }
  });

  it('catches disallowed bare Node/client imports and browser globals', () => {
    expect(checkModulePurity("import fs from 'fs';")).toContain('disallowed import "fs"');
    expect(checkModulePurity("import { createClient } from '@supabase/supabase-js';")).toContain(
      'disallowed import "@supabase/supabase-js"',
    );
    expect(checkModulePurity('export const x = navigator.userAgent;')).toContain(
      'forbidden navigator global',
    );
  });
});
