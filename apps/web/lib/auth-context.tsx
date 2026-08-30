'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { apiClient, ApiError, setToken } from './api-client';
import type { CreditBalance, User } from './types';

interface AuthState {
  user: User | null;
  credits: CreditBalance | null;
  status: 'loading' | 'authenticated' | 'unauthenticated';
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
  /** Re-fetch the current user + credit balance (e.g. after a render reserves credits). */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>({
    user: null,
    credits: null,
    status: 'loading',
  });

  const loadMe = useCallback(async (signal?: AbortSignal) => {
    try {
      const { user, credits } = await apiClient.me(signal);
      setState({ user, credits, status: 'authenticated' });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      // 401 / network / no token → treat as logged out.
      if (err instanceof ApiError && err.statusCode !== 401) {
        // keep unauthenticated but the error surfaces elsewhere
      }
      setState({ user: null, credits: null, status: 'unauthenticated' });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadMe(controller.signal);
    return () => controller.abort();
  }, [loadMe]);

  const finishAuth = useCallback(async (token: string, user: User) => {
    setToken(token);
    setState((s) => ({ ...s, user, status: 'authenticated' }));
    // Pull fresh credit balance right after auth.
    try {
      const { credits } = await apiClient.me();
      setState((s) => ({ ...s, credits }));
    } catch {
      /* non-fatal */
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { token, user } = await apiClient.login({ email, password });
      await finishAuth(token, user);
    },
    [finishAuth],
  );

  const register = useCallback(
    async (email: string, password: string, name?: string) => {
      const { token, user } = await apiClient.register({ email, password, name });
      await finishAuth(token, user);
    },
    [finishAuth],
  );

  const logout = useCallback(() => {
    setToken(null);
    setState({ user: null, credits: null, status: 'unauthenticated' });
    router.push('/login');
  }, [router]);

  const refresh = useCallback(async () => {
    await loadMe();
  }, [loadMe]);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout, refresh }),
    [state, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
