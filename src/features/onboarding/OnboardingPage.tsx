import { DEFAULT_TIMEZONE } from '@shared/domain';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/app/auth-context';
import { useCompleteOnboarding, useProfile } from '@/features/placements/api';
import type { OnboardingPayload } from '@/features/placements/types';
import { OnboardingWizard } from './OnboardingWizard';

const SKIP_KEY = 'ojt-flow-onboarding-skipped';

export function OnboardingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: profile, isLoading } = useProfile();
  const completeOnboarding = useCompleteOnboarding();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
        <div className="h-64 w-full max-w-[560px] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  const initialName =
    profile?.full_name ??
    (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ??
    '';

  const handleComplete = async (payload: OnboardingPayload) => {
    setErrorMsg(null);
    try {
      await completeOnboarding.mutateAsync(payload);
      try {
        sessionStorage.removeItem(SKIP_KEY);
      } catch {
        // ignore storage restrictions
      }
      toast.success('OJT placement ready');
      navigate('/app', { replace: true });
    } catch {
      setErrorMsg('Could not save your setup right now. Check your connection and try again.');
    }
  };

  const handleSkip = () => {
    try {
      sessionStorage.setItem(SKIP_KEY, 'true');
    } catch {
      // ignore storage restrictions
    }
    navigate('/app', { replace: true });
  };

  return (
    <OnboardingWizard
      initialFullName={initialName}
      initialTimezone={profile?.timezone ?? DEFAULT_TIMEZONE}
      isSubmitting={completeOnboarding.isPending}
      errorMessage={errorMsg}
      onComplete={handleComplete}
      onSkip={handleSkip}
    />
  );
}
