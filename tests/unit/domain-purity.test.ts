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

const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'node:* builtin import', regex: /['"]node:/ },
  { label: 'React import', regex: /from\s+['"]react/ },
  { label: 'window global', regex: /\bwindow\./ },
  { label: 'document global', regex: /\bdocument\./ },
  { label: 'localStorage global', regex: /\blocalStorage\b/ },
  { label: 'indexedDB global', regex: /\bindexedDB\b/ },
];

describe('shared/domain pure-TS portability guard (Review Focus #5)', () => {
  it('contains TypeScript modules with zero Node, DOM, or React dependencies', () => {
    const domainDir = resolve('shared/domain');
    const files = collectTsFiles(domainDir);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      for (const { label, regex } of FORBIDDEN_PATTERNS) {
        expect(source, `${file} must not reference ${label}`).not.toMatch(regex);
      }
    }
  });
});
