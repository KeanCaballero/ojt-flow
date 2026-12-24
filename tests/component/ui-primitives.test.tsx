import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/Dialog';
import { EnvErrorScreen } from '@/components/ui/EnvErrorScreen';
import { ThemeProvider, useTheme } from '@/components/ui/ThemeProvider';
import { parseClientEnv } from '@/lib/env';

function ThemeProbe() {
  const { theme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <button type="button" onClick={() => setTheme('dark')}>
        Switch Dark
      </button>
    </div>
  );
}

describe('Client environment parsing & EnvErrorScreen (Review Focus #1)', () => {
  it('returns structured missingKeys without throwing when env vars are missing or placeholders', () => {
    const emptyResult = parseClientEnv({});
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.missingKeys).toContain('VITE_SUPABASE_URL');
      expect(emptyResult.missingKeys).toContain('VITE_SUPABASE_PUBLISHABLE_KEY');
    }

    const badUrlResult = parseClientEnv({
      VITE_SUPABASE_URL: 'not-a-valid-url',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo',
    });
    expect(badUrlResult.ok).toBe(false);

    const validResult = parseClientEnv({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo_key_123',
      VITE_ENABLE_GOOGLE_AUTH: 'true',
    });
    expect(validResult.ok).toBe(true);
    if (validResult.ok) {
      expect(validResult.env.supabaseUrl).toBe('https://demo.supabase.co');
      expect(validResult.env.enableGoogleAuth).toBe(true);
    }
  });

  it('rejects any accidental server secret or privileged JWT passed into VITE_SUPABASE_PUBLISHABLE_KEY', () => {
    const leaked = parseClientEnv({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'service_role_secret_leak',
    });
    expect(leaked.ok).toBe(false);

    const secretPrefix = parseClientEnv({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_abc123',
    });
    expect(secretPrefix.ok).toBe(false);

    const jwtPayload = btoa(JSON.stringify({ role: 'service_role' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const jwtLeaked = parseClientEnv({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: `eyJhbGciOiJIUzI1NiJ9.${jwtPayload}.sig`,
    });
    expect(jwtLeaked.ok).toBe(false);
  });

  it('rejects non-http(s) URL schemes and placeholder URLs or keys (#7)', () => {
    expect(
      parseClientEnv({
        VITE_SUPABASE_URL: 'ftp://demo.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_real_key_123456',
      }).ok,
    ).toBe(false);

    expect(
      parseClientEnv({
        VITE_SUPABASE_URL: 'https://your-project.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_real_key_123456',
      }).ok,
    ).toBe(false);

    expect(
      parseClientEnv({
        VITE_SUPABASE_URL: 'https://demo.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'your-publishable-key',
      }).ok,
    ).toBe(false);

    expect(
      parseClientEnv({
        VITE_SUPABASE_URL: 'https://demo.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: '<paste-key-here>',
      }).ok,
    ).toBe(false);
  });

  it('renders calm setup guidance in EnvErrorScreen without stack traces', () => {
    render(<EnvErrorScreen missingKeys={['VITE_SUPABASE_URL']} />);
    expect(screen.getByRole('heading', { name: /environment setup required/i })).toBeInTheDocument();
    expect(screen.getByText(/VITE_SUPABASE_URL/)).toBeInTheDocument();
  });
});

describe('Accessible Radix UI primitives & ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.head.innerHTML = '<meta name="theme-color" content="#FAFAF9" />';
  });

  it('renders Button with accessible name, 44px minimum touch target, and disabled state', () => {
    render(
      <Button variant="primary" disabled>
        Clock In
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Clock In' });
    expect(btn).toBeDisabled();
    expect(btn.className).toContain('min-h-11');
  });

  it('opens Dialog on trigger click, exposes role="dialog", and closes on Escape', async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open Audit</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Audit Trail</DialogTitle>
          <DialogDescription>Immutable shift timeline</DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole('button', { name: 'Open Audit' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Audit Trail')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('persists theme preference, toggles .dark class, and updates theme-color meta tag', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Switch Dark' }));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(localStorage.getItem('ojt-flow-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(
      '#111315',
    );
  });
});
