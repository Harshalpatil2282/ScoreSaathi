import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SupportedLanguage } from '@scoresaathi/shared';
import { api, setAccessToken, setOnAuthExpired } from '../services/api';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  preferredLanguage: SupportedLanguage;
  monthlyIncomeInr: number | null;
  monthlyBudgetInr: number | null;
  targetUtilisationPct: number;
  emailVerified: boolean;
  isDemoAccount?: boolean;
  createdAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    preferredLanguage: SupportedLanguage;
    acceptPrivacyConsent: true;
    acceptAiConsent: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setOnAuthExpired(clearSession);
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/users/me');
      const d = res.data?.data;
      if (d) {
        setUser({
          id: d.id,
          email: d.email,
          fullName: d.fullName,
          preferredLanguage: d.preferredLanguage,
          monthlyIncomeInr: d.profile?.monthlyIncomeInr ?? null,
          monthlyBudgetInr: d.profile?.monthlyBudgetInr ?? null,
          targetUtilisationPct: d.profile?.targetUtilisationPct ?? 30,
          emailVerified: d.emailVerified,
          isDemoAccount: d.isDemoAccount,
          createdAt: d.createdAt,
        });
      }
    } catch {
      clearSession();
    }
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const res = await api.post('/auth/refresh');
        const token = res.data?.data?.accessToken;
        const userData = res.data?.data?.user;
        if (active && token && userData) {
          setAccessToken(token);
          setUser(userData);
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    setAccessToken(res.data.data.accessToken);
    setUser(res.data.data.user);
  }, []);

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      preferredLanguage: SupportedLanguage;
      acceptPrivacyConsent: true;
      acceptAiConsent: boolean;
    }) => {
      const res = await api.post('/auth/register', payload);
      setAccessToken(res.data.data.accessToken);
      setUser(res.data.data.user);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
