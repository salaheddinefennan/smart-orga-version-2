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

  const verifyAdminSession = useCallback(async (accessToken: string): Promise<{ ok: boolean; email?: string; error?: string }> => {
    try {
      const resp = await fetch('/api/admin/auth/me', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const contentType = resp.headers.get('content-type') || '';
      const json = contentType.includes('application/json') ? await resp.json() : null;
      if (!resp.ok) {
        return {
          ok: false,
          error:
            json?.error ||
            (resp.status === 403
              ? 'Accès refusé : ce compte ne dispose pas des droits administrateur.'
              : 'Session administrateur invalide ou expirée.'),
        };
      }
      return { ok: true, email: json?.email };
    } catch {
      return { ok: false, error: 'Impossible de vérifier les autorisations administrateur.' };
    }
  }, []);

  const loadAuthStatus = useCallback(async () => {
    setChecking(true);
    try {
      const resp = await fetch('/api/admin/auth/status');
      const contentType = resp.headers.get('content-type') || '';
      if (!resp.ok || !contentType.includes('application/json')) {
        throw new Error('Statut authentification indisponible');
      }
      const state = (await resp.json()) as AuthBootstrapState;
      setAuthState(state);

      if (state.mode === 'supabase' && isSupabaseClientConfigured) {
        const supa = getSupabaseBrowserClient();
        if (supa) {
          const { data } = await supa.auth.getSession();
          if (data.session?.access_token) {
            const check = await verifyAdminSession(data.session.access_token);
            if (check.ok) {
              setToken(data.session.access_token);
              setAdminEmail(check.email || data.session.user.email || null);
            } else {
              await supa.auth.signOut().catch(() => undefined);
              setToken(null);
              setAdminEmail(null);
            }
          }
        }
      }
    } catch {
      // Handled by UI error state
    } finally {
      setChecking(false);
    }
  }, [verifyAdminSession]);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    if (authState?.mode !== 'supabase' || !isSupabaseClientConfigured) return;
    const supa = getSupabaseBrowserClient();
    if (!supa) return;

    const { data } = supa.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.access_token) {
        setToken(null);
        setAdminEmail(null);
        return;
      }
      if (event === 'TOKEN_REFRESHED') {
        setToken(session.access_token);
        setAdminEmail(session.user.email || null);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, [authState?.mode]);

  const login = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (authState?.mode === 'supabase') {
        const supa = getSupabaseBrowserClient();
        if (!supa) return { ok: false, error: 'Client Supabase non configuré.' };
        const { data, error } = await supa.auth.signInWithPassword({ email, password });
        if (error || !data.session) {
          return { ok: false, error: error?.message || 'Identifiants invalides.' };
        }
        const check = await verifyAdminSession(data.session.access_token);
        if (!check.ok) {
          await supa.auth.signOut().catch(() => undefined);
          setToken(null);
          setAdminEmail(null);
          return { ok: false, error: check.error };
        }
        setToken(data.session.access_token);
        setAdminEmail(check.email || data.user.email || email);
        return { ok: true };
      }

      const resp = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const contentType = resp.headers.get('content-type') || '';
      const json = contentType.includes('application/json') ? await resp.json() : {};
      if (!resp.ok) return { ok: false, error: json.error || 'Connexion refusée.' };
      setToken(json.token);
      setAdminEmail(json.email);
      return { ok: true };
    },
    [authState?.mode, verifyAdminSession],
  );

  const claimFirstRun = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const resp = await fetch('/api/admin/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const contentType = resp.headers.get('content-type') || '';
      const json = contentType.includes('application/json') ? await resp.json() : {};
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
