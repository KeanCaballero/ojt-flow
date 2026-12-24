import { loginSchema } from '@shared/domain';
import { ChevronDown, Eye, EyeOff, FlaskConical, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { getClientEnv } from '@/lib/supabase';
import { AuthLayout } from './AuthLayout';

const DEMO_QA_ACCOUNTS = [
  {
    label: 'Personal Intern · BS Accountancy',
    detail: 'Maya Santos • Reyes & Navarro Advisory PH (Personal Mode)',
    email: 'intern.demo@ojtflow.app',
  },
  {
    label: 'Org Intern · BS Hospitality Mgmt',
    detail: 'Paolo Mendoza • Pacific Grand Hotel PH (Org Mode)',
    email: 'org.intern.demo@ojtflow.app',
  },
  {
    label: 'Supervisor / Admin · Operations',
    detail: 'Marco Reyes • Queue & QR Kiosk',
    email: 'supervisor.demo@ojtflow.app',
  },
] as const;

export function LoginPage() {
  const { user, isLoading, signIn, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = (location.state as { from?: unknown } | null)?.from;
  const from =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : '/app';
  const enableGoogleAuth = getClientEnv()?.enableGoogleAuth ?? false;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isLoading && user) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const result = await signIn(parsed.data.email, parsed.data.password);
    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    navigate(from, { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    const result = await signInWithGoogle();
    if (result.error) {
      setFormError(result.error);
    }
  };

  return (
    <AuthLayout
      activeTab="signin"
      title="Sign in to OJT Flow"
      subtitle="Pick up right where you left off with your internship hours."
      footer={
        <>
          New to OJT Flow?{' '}
          <Link
            to="/auth/register"
            className="font-medium text-[var(--accent-primary)] hover:underline"
          >
            Create a free account
          </Link>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-[10px] border border-[var(--status-flagged-fg)]/30 bg-[var(--status-flagged-bg)] px-3.5 py-2.5 text-sm text-[var(--status-flagged-fg)]"
          >
            {formError}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="login-email" className="block text-sm font-medium">
            Email address
          </label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            hasError={Boolean(fieldErrors.email)}
          />
          {fieldErrors.email && (
            <p className="text-xs text-[var(--status-flagged-fg)]">{fieldErrors.email}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="block text-sm font-medium">
              Password
            </label>
            <Link
              to="/auth/forgot-password"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative flex items-center">
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hasError={Boolean(fieldErrors.password)}
              className="pr-11"
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
              className="pressable absolute right-1 inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p className="text-xs text-[var(--status-flagged-fg)]">{fieldErrors.password}</p>
          )}
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Sign In
        </Button>

        {/* Collapsible 1-Tap Demo QA Account Autofill */}
        <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <button
            type="button"
            onClick={() => setShowDemoAccounts((v) => !v)}
            aria-expanded={showDemoAccounts}
            className="pressable flex min-h-10 w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              Try a Demo QA Account (1-tap fill)
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                showDemoAccounts ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showDemoAccounts && (
            <div className="animate-panel-in space-y-1.5 border-t border-[var(--border-hairline)] p-2.5">
              {DEMO_QA_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setEmail(acct.email);
                    setPassword('DemoPass2026!');
                    setFieldErrors({});
                    setFormError(null);
                  }}
                  className="pressable hover-surface flex w-full items-center justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{acct.label}</p>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">{acct.detail}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-self-fg)]">
                    Fill
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {enableGoogleAuth && (
          <>
            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--border-hairline)]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-[var(--bg-surface)] px-2 text-[var(--text-muted)]">or</span>
              </div>
            </div>
            <Button variant="secondary" onClick={() => void handleGoogleSignIn()} className="w-full">
              Continue with Google
            </Button>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
