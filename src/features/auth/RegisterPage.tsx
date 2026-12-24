import { registerSchema } from '@shared/domain';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { getClientEnv } from '@/lib/supabase';
import { AuthLayout } from './AuthLayout';

function getPasswordStrength(value: string): { label: string; score: number } {
  if (!value) return { label: '', score: 0 };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/[0-9]/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 1;
  const labels = ['Too short', 'Fair', 'Good', 'Strong', 'Strong'];
  return { label: labels[score] ?? 'Fair', score };
}

export function RegisterPage() {
  const { user, isLoading, signUp, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const enableGoogleAuth = getClientEnv()?.enableGoogleAuth ?? false;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    privacyAccepted?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  if (!isLoading && user) {
    return <Navigate to="/app" replace />;
  }

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      privacyAccepted,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        fullName: flat.fullName?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
        privacyAccepted: flat.privacyAccepted?.[0],
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const result = await signUp({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      password: parsed.data.password,
    });
    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    if (result.needsEmailConfirmation) {
      setVerificationSent(true);
      return;
    }

    navigate('/app', { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    const result = await signInWithGoogle();
    if (result.error) {
      setFormError(result.error);
    }
  };

  if (verificationSent) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle="We sent a verification link so you can confirm your OJT Flow account."
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Open the link sent to <strong className="text-[var(--text-primary)]">{email}</strong> to
            finish activating your private workspace.
          </p>
          <Button variant="secondary" asChild className="w-full">
            <Link to="/auth/login">Return to Sign In</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      activeTab="signup"
      title="Create your account"
      subtitle="Free personal workspace — no company invite needed to start."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/auth/login" className="font-medium text-[var(--accent-primary)] hover:underline">
            Sign in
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
          <label htmlFor="register-name" className="block text-sm font-medium">
            Full name
          </label>
          <Input
            id="register-name"
            type="text"
            autoComplete="name"
            placeholder="Juan Dela Cruz"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            hasError={Boolean(fieldErrors.fullName)}
          />
          {fieldErrors.fullName && (
            <p className="text-xs text-[var(--status-flagged-fg)]">{fieldErrors.fullName}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="register-email" className="block text-sm font-medium">
            Email address
          </label>
          <Input
            id="register-email"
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
          <label htmlFor="register-password" className="block text-sm font-medium">
            Password
          </label>
          <div className="relative flex items-center">
            <Input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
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
          {password.length > 0 && (
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Strength: {strength.label}</span>
              <span className="tabular-nums">{password.length} chars</span>
            </div>
          )}
          {fieldErrors.password && (
            <p className="text-xs text-[var(--status-flagged-fg)]">{fieldErrors.password}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={privacyAccepted}
              onChange={(e) => setPrivacyAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[var(--border-hairline)] accent-[var(--accent-primary)]"
            />
            <span>
              I agree to the{' '}
              <Link
                to="/privacy"
                className="font-medium text-[var(--accent-primary)] hover:underline"
              >
                Privacy Policy
              </Link>{' '}
              and{' '}
              <Link
                to="/terms"
                className="font-medium text-[var(--accent-primary)] hover:underline"
              >
                Terms of Use
              </Link>
              .
            </span>
          </label>
          {fieldErrors.privacyAccepted && (
            <p className="text-xs text-[var(--status-flagged-fg)]">{fieldErrors.privacyAccepted}</p>
          )}
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Create Account
        </Button>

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
            <Button
              variant="secondary"
              onClick={() => void handleGoogleSignIn()}
              className="w-full"
            >
              Continue with Google
            </Button>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
