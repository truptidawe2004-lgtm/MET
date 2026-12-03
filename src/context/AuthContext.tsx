import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiFetch, setSessionToken } from '../lib/api';
import type { AuthUser, BootstrapStatus, PortalConfig, UserRole } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  bootstrap: BootstrapStatus | null;
  portalConfig: PortalConfig;
  sessionNotice: string | null;
  isLoadingBootstrap: boolean;
  clearSessionNotice: () => void;
  refreshBootstrap: () => Promise<void>;
  signIn: (campusId: string, password: string) => Promise<AuthUser>;
  setupAdmin: (campusId: string, password: string) => Promise<AuthUser>;
  registerCampusUser: (campusId: string, password: string, role: Exclude<UserRole, 'admin'>) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  handleAuthFailure: (err: unknown) => 'expired' | 'forbidden' | 'unavailable' | 'other';
}

const DEFAULT_CONFIG: PortalConfig = {
  allowPublicBoardRead: true,
  requireModeration: false,
  supportContactText: '',
  supportHoursText: '',
  sessionTimeoutMinutes: 30,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootstrap, setBootstrap] = useState<BootstrapStatus | null>(null);
  const [isLoadingBootstrap, setIsLoadingBootstrap] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapStatus>('/api/auth/bootstrap-status');
      setBootstrap(data);
    } catch {
      // Handled gracefully by pages
    } finally {
      setIsLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  const signIn = useCallback(async (campusId: string, password: string) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ campusId, password }),
    });
    setSessionToken(res.token);
    setUser(res.user);
    setSessionNotice(null);
    return res.user;
  }, []);

  const setupAdmin = useCallback(async (campusId: string, password: string) => {
    const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify({ campusId, password }),
    });
    setSessionToken(res.token);
    setUser(res.user);
    setSessionNotice(null);
    await refreshBootstrap();
    return res.user;
  }, [refreshBootstrap]);

  const registerCampusUser = useCallback(
    async (campusId: string, password: string, role: Exclude<UserRole, 'admin'>) => {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ campusId, password, role }),
      });
      setSessionToken(res.token);
      setUser(res.user);
      setSessionNotice(null);
      await refreshBootstrap();
      return res.user;
    },
    [refreshBootstrap]
  );

  const signOut = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Always clear local session even if server already expired it
    } finally {
      setSessionToken(null);
      setUser(null);
    }
  }, []);

  const handleAuthFailure = useCallback((err: unknown): 'expired' | 'forbidden' | 'unavailable' | 'other' => {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        setSessionToken(null);
        setUser(null);
        setSessionNotice(err.message);
        return 'expired';
      }
      if (err.status === 403) {
        if (err.code === 'ACCOUNT_DISABLED') {
          setSessionToken(null);
          setUser(null);
          setSessionNotice(err.message);
        }
        return 'forbidden';
      }
      if (err.status === 503) {
        return 'unavailable';
      }
    }
    return 'other';
  }, []);

  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        bootstrap,
        portalConfig: bootstrap?.portalConfig || DEFAULT_CONFIG,
        sessionNotice,
        isLoadingBootstrap,
        clearSessionNotice,
        refreshBootstrap,
        signIn,
        setupAdmin,
        registerCampusUser,
        signOut,
        handleAuthFailure,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
