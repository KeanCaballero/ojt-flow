import { resetPasswordSchema } from '@shared/domain';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AuthLayout } from './AuthLayout';

export function ResetPasswordPage() {
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updated, setUpdated] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const result = await updatePassword(parsed.data.password);
    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    setUpdated(true);
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password with at least 8 characters."
      footer={
        <Link to="/auth/login" className="font-medium text-[var(--accent-primary)] hover:underline">
          Back to Sign In
        </Link>
      }
    >
      {updated ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Your password has been updated cleanly. You can now continue into OJT Flow.
          </p>
          <Button asChild className="w-full">
            <Link to="/app">Continue to Workspace</Link>
          </Button>
        </div>
      ) : (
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
            <label htmlFor="reset-password" className="block text-sm font-medium">
              New password
            </label>
            <Input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hasError={Boolean(fieldErrors.password)}
            />
            {fieldErrors.password && (
              <p className="text-xs text-[var(--status-flagged-fg)]">{fieldErrors.password}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reset-confirm-password" className="block text-sm font-medium">
              Confirm new password
            </label>
            <Input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              hasError={Boolean(fieldErrors.confirmPassword)}
            />
            {fieldErrors.confirmPassword && (
              <p className="text-xs text-[var(--status-flagged-fg)]">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Update Password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
