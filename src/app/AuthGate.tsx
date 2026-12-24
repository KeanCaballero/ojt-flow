import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './auth-context';

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        data-testid="auth-loading"
        aria-busy="true"
        aria-label="Loading workspace"
        className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4"
      >
        <div className="w-full max-w-md space-y-4">
          <div className="h-8 w-36 rounded-[10px] bg-[var(--bg-subtle)]" />
          <div className="h-40 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="h-4 w-28 rounded bg-[var(--bg-subtle)]" />
            <div className="mt-4 h-10 w-44 rounded bg-[var(--bg-subtle)]" />
            <div className="mt-6 h-11 w-full rounded-[10px] bg-[var(--bg-subtle)]" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/auth/login" replace state={{ from }} />;
  }

  return <>{children}</>;
}
