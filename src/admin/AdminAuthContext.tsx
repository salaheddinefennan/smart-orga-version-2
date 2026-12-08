import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getSupabaseBrowserClient, isSupabaseClientConfigured } from '../lib/supabase';
import type { IntegrationStatus } from '../types/smartorga';

export interface AuthBootstrapState {
  mode: 'supabase' | 'local_preview';
  needsFirstRunSetup: boolean;
  envPasscodeConfigured: boolean;
  claimedEmail?: string;
  integrations: IntegrationStatus;
}

interface AdminAuthContextValue {
  token: string | null;
  adminEmail: string | null;
  authState: AuthBootstrapState | null;
  checking: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  claimFirstRun: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  logout: () => Promise<void>;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Keep admin token strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [authState, setAuthState] = useState<AuthBootstrapState | null>(null);
  const [checking, setChecking] = useState(true);

  const loadAuthStatus = useCallback(async () => {
    setChecking(true);
    try {
      const resp = await fetch('/api/admin/auth/status');
      const state = (await resp.json()) as AuthBootstrapState;
      setAuthState(state);

      if (state.mode === 'supabase' && isSupabaseClientConfigured) {
        const supa = getSupabaseBrowserClient();
        if (supa) {
          const { data } = await supa.auth.getSession();
          if (data.session?.access_token) {
            setToken(data.session.access_token);
            setAdminEmail(data.session.user.email || null);
          }
        }
      }
    } catch {
      // Handled by UI error state
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  const login = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (authState?.mode === 'supabase') {
        const supa = getSupabaseBrowserClient();
        if (!supa) return { ok: false, error: 'Client Supabase non configuré.' };
        const { data, error } = await supa.auth.signInWithPassword({ email, password });
        if (error || !data.session) {
          return { ok: false, error: error?.message || 'Identifiants invalides.' };
        }
        setToken(data.session.access_token);
        setAdminEmail(data.user.email || email);
        return { ok: true };
      }

      const resp = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (!resp.ok) return { ok: false, error: json.error || 'Connexion refusée.' };
      setToken(json.token);
      setAdminEmail(json.email);
      return { ok: true };
    },
    [authState?.mode],
  );

  const claimFirstRun = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const resp = await fetch('/api/admin/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (!resp.ok) return { ok: false, error: json.error || 'Impossible d’initialiser le compte.' };
      setToken(json.token);
      setAdminEmail(json.email);
      setAuthState((prev) => (prev ? { ...prev, needsFirstRunSetup: false, claimedEmail: json.email } : prev));
      return { ok: true };
    },
    [],
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      if (authState?.mode === 'supabase') {
        const supa = getSupabaseBrowserClient();
        if (supa) {
          const { error } = await supa.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/admin`,
          });
          if (error) return { ok: false, message: error.message };
          return {
            ok: true,
            message: 'Un lien de réinitialisation a été envoyé à votre adresse e-mail Supabase.',
          };
        }
      }
      return {
        ok: false,
        message:
          'En mode aperçu local, configurez ADMIN_PASSCODE dans les variables d’environnement ou connectez Supabase Auth pour activer la récupération par e-mail.',
      };
    },
    [authState?.mode],
  );

  const logout = useCallback(async () => {
    if (authState?.mode === 'supabase') {
      const supa = getSupabaseBrowserClient();
      if (supa) await supa.auth.signOut().catch(() => undefined);
    }
    setToken(null);
    setAdminEmail(null);
  }, [authState?.mode]);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const resp = await fetch(url, { ...init, headers });
      if (resp.status === 401) {
        setToken(null);
        setAdminEmail(null);
      }
      return resp;
    },
    [token],
  );

  return (
    <AdminAuthContext.Provider
      value={{
        token,
        adminEmail,
        authState,
        checking,
        login,
        claimFirstRun,
        requestPasswordReset,
        logout,
        adminFetch,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
