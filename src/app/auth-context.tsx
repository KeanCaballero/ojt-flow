import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Database } from '@/lib/database.types';
import { getClientEnv, getSupabaseClient } from '@/lib/supabase';

export interface AuthActionResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
}

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (params: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  resetPasswordForEmail: (email: string) => Promise<AuthActionResult>;
  updatePassword: (password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  client?: SupabaseClient<Database>;
}

export function AuthProvider({ children, client }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const supabase = useMemo(() => client ?? getSupabaseClient(), [client]);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setIsLoading(false);
      });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setIsLoading(false);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return { error: 'Invalid email or password. Please check your credentials and try again.' };
      }
      return { error: null };
    },
    [supabase],
  );

  const signUp = useCallback(
    async (params: {
      fullName: string;
      email: string;
      password: string;
    }): Promise<AuthActionResult> => {
      const env = getClientEnv();
      const { data, error } = await supabase.auth.signUp({
        email: params.email,
        password: params.password,
        options: {
          emailRedirectTo: env ? `${env.appUrl}/app` : undefined,
          data: {
            full_name: params.fullName,
            privacy_accepted: true,
          },
        },
      });
      if (error) {
        return {
          error: 'Unable to create your account right now. Please check your details and try again.',
        };
      }
      return {
        error: null,
        needsEmailConfirmation: !data.session,
      };
    },
    [supabase],
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    const env = getClientEnv();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: env ? `${env.appUrl}/app` : undefined,
      },
    });
    if (error) {
      return { error: 'Unable to start Google sign-in right now.' };
    }
    return { error: null };
  }, [supabase]);

  const resetPasswordForEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      const env = getClientEnv();
      await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: env ? `${env.appUrl}/auth/reset-password` : undefined,
      });
      // Always return generic success to avoid email enumeration
      return { error: null };
    },
    [supabase],
  );

  const updatePassword = useCallback(
    async (password: string): Promise<AuthActionResult> => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        return {
          error: 'Could not update your password. Request a fresh reset link and try again.',
        };
      }
      return { error: null };
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      queryClient.clear();
      setSession(null);
    }
  }, [queryClient, supabase]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isLoading,
      signIn,
      signUp,
      signInWithGoogle,
      resetPasswordForEmail,
      updatePassword,
      signOut,
    }),
    [
      session,
      isLoading,
      signIn,
      signUp,
      signInWithGoogle,
      resetPasswordForEmail,
      updatePassword,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
