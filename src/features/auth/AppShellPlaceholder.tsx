import { LogOut, Monitor, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useTheme, type ThemePreference } from '@/components/ui/ThemeProvider';

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function AppShellPlaceholder() {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    navigate('/auth/login', { replace: true });
  };

  return (
    <div className="safe-top safe-bottom min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <div>
              <p className="text-sm font-semibold leading-tight">OJT Flow</p>
              <p className="text-[11px] text-[var(--text-secondary)]">Personal Mode • M1 Shell</p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="min-h-11 px-3.5"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold tracking-tight">Workspace authenticated</h1>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Signed in as{' '}
                    <strong className="text-[var(--text-primary)]">{user?.email ?? 'Intern'}</strong>
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-xs font-medium text-[var(--status-self-fg)]">
                Personal Mode
              </span>
            </div>

            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Your M1 authentication session, Row Level Security foundation, and installable PWA
              shell are active. Next up in <strong>M2</strong>: the 3-step Personal OJT Onboarding
              Wizard, Multi-Placement switcher, Work Schedule editor, and live Home Dashboard.
            </p>

            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Appearance</p>
              <div className="inline-flex flex-wrap gap-2">
                {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                  <Button
                    key={value}
                    variant={theme === value ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setTheme(value)}
                    className="min-h-11 px-3.5"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
