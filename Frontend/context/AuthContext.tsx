'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { authAPI } from '@/services/api';
import {
  AUTH_EXPIRED_EVENT,
  clearStoredSession,
  getStoredSession,
  setStoredSession,
} from '@/services/session';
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
  login: (tokenOrPayload: string | LoginPayload, userData?: User | null) => Promise<void>;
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
  const pathname = usePathname();

  const clearLocalAuthState = () => {
    clearStoredSession();
    clearStoredWorkspaceSelection();
    setToken(null);
    setUser(null);
  };

  const applyAuthenticatedUser = (nextUser: User | null, nextToken: string | null = 'session') => {
    if (!nextUser) {
      clearLocalAuthState();
      return;
    }

    setStoredSession({
      token: nextToken && nextToken !== 'session' ? nextToken : null,
      refreshToken: null,
      user: nextUser,
      tenantId: nextUser?.tenantId || nextUser?.companyId,
    });
    setToken(nextToken || 'session');
    setUser(nextUser);
  };

  useEffect(() => {
    const storedSession = getStoredSession();
    if (storedSession.user) {
      setUser(storedSession.user as User | null);
    }
    if (storedSession.token) {
      setToken(storedSession.token);
    }

    let isMounted = true;
    const isAuthRoute = pathname === '/login';
    const shouldSkipSessionHydration =
      isAuthRoute && !storedSession.user && !storedSession.token;

    if (shouldSkipSessionHydration) {
      setIsLoading(false);
      return () => {
        isMounted = false;
      };
    }

    const hydrateSession = async () => {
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

    const handleAuthExpired = () => {
      clearLocalAuthState();
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);

    return () => {
      isMounted = false;
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    };
  }, [pathname]);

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
      const profileResponse = await authAPI.getMe();
      const nextUser = profileResponse?.data?.data || fallbackUser;

      if (!nextUser) {
        throw new Error('Authentication session could not be restored.');
      }

      applyAuthenticatedUser(nextUser, payload.token || payload.accessToken || 'session');
    } catch (error) {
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
      clearLocalAuthState();
      router.push('/login');
    }
  };

  const hasRole = (roles: string | string[]) => {
    if (!user) return false;
    const roleArray = (Array.isArray(roles) ? roles : [roles]).map((role) =>
      String(role || '').trim().toLowerCase()
    );
    const resolvedRoles = [user.role, user.primaryRoleKey, user.canonicalRole]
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
