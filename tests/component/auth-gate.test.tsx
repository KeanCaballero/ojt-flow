import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthGate } from '@/app/AuthGate';
import { AuthContext, AuthProvider, useAuth, type AuthContextValue } from '@/app/auth-context';

function LoginProbe() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? 'none';
  return <div data-testid="login-probe">Login Page (from: {from})</div>;
}

function renderWithAuth(authValue: AuthContextValue, initialPath = '/app/attendance') {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/auth/login" element={<LoginProbe />} />
            <Route
              path="/app/*"
              element={
                <AuthGate>
                  <div>Secret Dashboard</div>
                </AuthGate>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const baseAuth: AuthContextValue = {
  user: null,
  session: null,
  isLoading: false,
  signIn: vi.fn(),
  signUp: vi.fn(),
  signInWithGoogle: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updatePassword: vi.fn(),
  signOut: vi.fn(),
};

describe('AuthGate hydration safety & redirect preservation (Review Focus #4)', () => {
  it('shows neutral loading skeleton during hydration and NEVER flashes protected children', () => {
    renderWithAuth({ ...baseAuth, isLoading: true });
    expect(screen.getByTestId('auth-loading')).toBeInTheDocument();
    expect(screen.queryByText('Secret Dashboard')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated visitors to /auth/login preserving location.state.from', () => {
    renderWithAuth({ ...baseAuth, isLoading: false, user: null }, '/app/attendance?tab=history');
    expect(screen.getByTestId('login-probe')).toHaveTextContent(
      'Login Page (from: /app/attendance?tab=history)',
    );
    expect(screen.queryByText('Secret Dashboard')).not.toBeInTheDocument();
  });

  it('renders protected children once authenticated', () => {
    renderWithAuth({
      ...baseAuth,
      isLoading: false,
      user: { id: 'user-1', email: 'intern@example.com' } as AuthContextValue['user'],
    });
    expect(screen.getByText('Secret Dashboard')).toBeInTheDocument();
  });

  it('clears TanStack Query cache and signs out via Supabase when AuthProvider.signOut is called', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    queryClient.setQueryData(['profile', 'user-1'], { fullName: 'Juan' });
    const clearSpy = vi.spyOn(queryClient, 'clear');

    const supabaseSignOut = vi.fn().mockResolvedValue({ error: null });
    const fakeSupabase = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: {
            session: {
              user: { id: 'user-1', email: 'intern@example.com' },
            },
          },
          error: null,
        }),
        onAuthStateChange: vi.fn().mockReturnValue({
          data: { subscription: { unsubscribe: vi.fn() } },
        }),
        signOut: supabaseSignOut,
      },
    };

    function SignOutProbe() {
      const { user: currentUser, signOut } = useAuth();
      return (
        <div>
          <span data-testid="auth-user">{currentUser?.email ?? 'signed-out'}</span>
          <button type="button" onClick={() => void signOut()}>
            Sign Out
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider client={fakeSupabase as unknown as Parameters<typeof AuthProvider>[0]['client']}>
          <SignOutProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-user')).toHaveTextContent('intern@example.com');
    });

    await user.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(supabaseSignOut).toHaveBeenCalledTimes(1);
    });
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(['profile', 'user-1'])).toBeUndefined();
  });
});
