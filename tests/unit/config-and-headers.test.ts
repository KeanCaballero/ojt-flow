import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('M1 config, design tokens, and Vercel security headers', () => {
  it('enforces SPA rewrite and strict security headers in vercel.json', () => {
    const raw = readFileSync(resolve('vercel.json'), 'utf8');
    const cfg = JSON.parse(raw);
    expect(cfg.rewrites).toEqual(
      expect.arrayContaining([expect.objectContaining({ destination: '/index.html' })]),
    );
    const headers: Array<{ key: string; value: string }> = cfg.headers[0].headers;
    const byKey = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    expect(byKey['X-Content-Type-Options']).toBe('nosniff');
    expect(byKey['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(byKey['Permissions-Policy']).toContain('camera=(self)');
    expect(byKey['Permissions-Policy']).toContain('geolocation=()');
    expect(byKey['Permissions-Policy']).toContain('microphone=()');
    const csp = byKey['Content-Security-Policy-Report-Only'] ?? byKey['Content-Security-Policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("font-src 'self'");
  });

  it('defines light and dark palette tokens and custom easings in tokens.css', () => {
    const css = readFileSync(resolve('src/styles/tokens.css'), 'utf8');
    expect(css).toContain('--bg-canvas: #fafaf9');
    expect(css).toContain('--bg-canvas: #111315');
    expect(css).toContain('--accent-primary: #0f766e');
    expect(css).toContain('--ease-out: cubic-bezier(0.23, 1, 0.32, 1)');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('declares empty-only placeholders in .env.example without secrets', () => {
    const envExample = readFileSync(resolve('.env.example'), 'utf8');
    expect(envExample).toContain('VITE_SUPABASE_URL=');
    expect(envExample).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=');
    expect(envExample).toContain('VITE_ENABLE_GOOGLE_AUTH=');
    expect(envExample).not.toMatch(/service_role/i);
  });
});
