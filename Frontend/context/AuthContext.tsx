'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { authAPI } from '@/services/api';
import apiClient from '@/services/apiClient';
import {
  AUTH_EXPIRED_EVENT,
  clearStoredSession,
  getStoredSession,
  getStoredToken,
  setStoredSession,
} from '@/services/session';
import {
  resolveAuthTokenState,
  resolvePersistedAuthToken,
} from '@/services/authTokenState';
import { clearStoredWorkspaceSelection } from '@/services/workspace';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  primaryRoleKey?: string;
  canonicalRole?: string;
  companyId?: string;
  tenantId?: string;
  effectivePermissions?: Array<{ module?: string; actions?: string[] }>;
  [key: string]: any;
}

interface LoginPayload {
  token?: string;
  accessToken?: string;
  refreshToken?: string;
  user?: User | null;
  tenantId?: string;
  companyId?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (tokenOrPayload: string | LoginPayload, userData?: User | null) => Promise<User>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasRole: (roles: string | string[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  const clearLocalAuthState = () => {
    clearStoredSession();
    clearStoredWorkspaceSelection();
    delete apiClient.defaults.headers.common.Authorization;
    setToken(null);
    setUser(null);
  };

  const applyAuthenticatedUser = (
    nextUser: User | null,
    nextToken: string | null | undefined = undefined
  ) => {
    if (!nextUser) {
      clearLocalAuthState();
      return;
    }

    const { persistedToken, activeToken } = resolveAuthTokenState(
      nextToken,
      getStoredToken()
    );

    setStoredSession({
      token: persistedToken,
      refreshToken: null,
      user: nextUser,
      tenantId: nextUser?.tenantId || nextUser?.companyId,
    });

    if (activeToken) {
      apiClient.defaults.headers.common.Authorization = `Bearer ${activeToken}`;
    } else {
      delete apiClient.defaults.headers.common.Authorization;
    }

    setToken(activeToken);
    setUser(nextUser);
  };

  useEffect(() => {
    const storedSession = getStoredSession();
    const hasStoredSession = Boolean(storedSession.token || storedSession.user);
    if (storedSession.token) {
      apiClient.defaults.headers.common.Authorization = `Bearer ${storedSession.token}`;
      setToken(storedSession.token);
    }
    if (storedSession.user) {
      setUser(storedSession.user as User | null);
    }

    let isMounted = true;

    const hydrateSession = async () => {
      if (!hasStoredSession) {
        setIsLoading(false);
        return;
      }

      try {
        const response = await authAPI.getMe();
        if (!isMounted) {
          return;
        }

        const currentUser = response?.data?.data || null;
        applyAuthenticatedUser(currentUser);
      } catch (error) {
        if (!isMounted) {
          return;
        }

        clearLocalAuthState();
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    hydrateSession();

    const handleAuthExpired = (event: Event) => {
      clearLocalAuthState();
      const nextEvent = event as CustomEvent<{ reason?: string }>;
      const nextUrl = nextEvent?.detail?.reason
        ? `/session-expired?reason=${encodeURIComponent(nextEvent.detail.reason)}`
        : '/session-expired';
      router.replace(nextUrl);
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);

    return () => {
      isMounted = false;
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    };
  }, [router]);

  const login = async (
    tokenOrPayload: string | LoginPayload,
    userData: User | null = null
  ) => {
    const payload =
      typeof tokenOrPayload === 'string'
        ? {
          token: tokenOrPayload,
          user: userData,
        }
        : tokenOrPayload || {};

    const fallbackUser = payload.user || userData || null;
    setIsLoading(true);

    try {
      const bearerToken = payload.token || payload.accessToken || null;
      if (bearerToken) {
        apiClient.defaults.headers.common.Authorization = `Bearer ${bearerToken}`;
      }

      // Prime the session immediately so workspace-aware routing and follow-up navigations
      // can use the new token/user before the auth/me refresh round-trip completes.
      if (bearerToken || fallbackUser) {
        setStoredSession({
          token: resolvePersistedAuthToken(bearerToken),
          refreshToken: null,
          user: fallbackUser,
          tenantId:
            payload.tenantId ||
            payload.companyId ||
            fallbackUser?.tenantId ||
            fallbackUser?.companyId ||
            null,
        });
        setToken(resolvePersistedAuthToken(bearerToken) || null);
        if (fallbackUser) {
          setUser(fallbackUser);
        }
      }

      const profileResponse = await authAPI.getMe();
      const nextUser = profileResponse?.data?.data || fallbackUser;

      if (!nextUser) {
        throw new Error('Authentication session could not be restored.');
      }

      applyAuthenticatedUser(nextUser, bearerToken);
      return nextUser;
    } catch (error) {
      delete apiClient.defaults.headers.common.Authorization;
      clearLocalAuthState();
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      // Clear local state even if the network request fails.
    } finally {
      delete apiClient.defaults.headers.common.Authorization;
      clearLocalAuthState();
      router.push('/login');
    }
  };

  const hasRole = (roles: string | string[]) => {
    if (!user) return false;
    const roleArray = (Array.isArray(roles) ? roles : [roles]).map((role) =>
      String(role || '').trim().toLowerCase()
    );
    const resolvedRoles = [
      user.role,
      user.primaryRoleKey,
      user.canonicalRole,
    ]
      .map((role) => String(role || '').trim().toLowerCase())
      .filter(Boolean);

    return resolvedRoles.some((role) => roleArray.includes(role));
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isAuthenticated: !!user, isLoading, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
