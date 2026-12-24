import { forgotPasswordSchema } from '@shared/domain';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AuthLayout } from './AuthLayout';

export function ForgotPasswordPage() {
  const { resetPasswordForEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.email?.[0] ?? 'Enter a valid email address');
      return;
    }

    setFieldError(null);
    setSubmitting(true);
    await resetPasswordForEmail(parsed.data.email);
    setSubmitting(false);
    setSubmitted(true);
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email address and we'll send a password recovery link."
      footer={
        <Link to="/auth/login" className="font-medium text-[var(--accent-primary)] hover:underline">
          Back to Sign In
        </Link>
      }
    >
      {submitted ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            If an account exists for <strong className="text-[var(--text-primary)]">{email}</strong>
            , a password reset link was sent.
          </p>
          <Button variant="secondary" asChild className="w-full">
            <Link to="/auth/login">Return to Sign In</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="block text-sm font-medium">
              Email address
            </label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              hasError={Boolean(fieldError)}
            />
            {fieldError && <p className="text-xs text-[var(--status-flagged-fg)]">{fieldError}</p>}
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Send Reset Link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
