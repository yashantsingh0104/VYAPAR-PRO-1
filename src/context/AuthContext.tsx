import React, { createContext, useCallback, useContext, useState } from 'react';
import type { Business, BusinessType, RolePermissions, User, UserRole } from '../shared/types.ts';

export interface BusinessWithRole extends Business {
  role: UserRole;
  permissions: RolePermissions;
}

interface AuthState {
  token: string | null;
  user: User | null;
  businesses: BusinessWithRole[];
  activeBusinessId: string | null;
}

interface AuthContextValue extends AuthState {
  activeBusiness: BusinessWithRole | null;
  catalogVersion: number;
  demoLogin: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: Record<string, string>) => Promise<void>;
  logout: () => void;
  switchBusiness: (businessId: string) => void;
  switchIndustryCatalog: (businessType: BusinessType) => Promise<{ productsCount: number; categoriesCount: number }>;
  refreshSession: () => Promise<void>;
  addBusinessLocally: (biz: BusinessWithRole) => void;
  updateActiveBusinessLocally: (biz: BusinessWithRole) => void;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Keep auth token strictly in React memory (never localStorage/sessionStorage)
  const [state, setState] = useState<AuthState>({
    token: null,
    user: null,
    businesses: [],
    activeBusinessId: null,
  });
  const [catalogVersion, setCatalogVersion] = useState(0);

  const activeBusiness =
    state.businesses.find((b) => b.id === state.activeBusinessId) || state.businesses[0] || null;

  const setSession = useCallback((token: string, user: User, businesses: BusinessWithRole[]) => {
    setState((prev) => ({
      token,
      user,
      businesses,
      activeBusinessId:
        prev.activeBusinessId && businesses.some((b) => b.id === prev.activeBusinessId)
          ? prev.activeBusinessId
          : businesses[0]?.id || null,
    }));
  }, []);

  const demoLogin = useCallback(async () => {
    const res = await fetch('/api/auth/demo', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Demo sign-in failed');
    setSession(data.token, data.user, data.businesses);
  }, [setSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sign-in failed');
      setSession(data.token, data.user, data.businesses);
    },
    [setSession]
  );

  const register = useCallback(
    async (payload: Record<string, string>) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      setSession(data.token, data.user, data.businesses);
    },
    [setSession]
  );

  const logout = useCallback(() => {
    setState({ token: null, user: null, businesses: [], activeBusinessId: null });
  }, []);

  const switchBusiness = useCallback((businessId: string) => {
    setState((prev) => ({ ...prev, activeBusinessId: businessId }));
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (state.token) headers.set('Authorization', `Bearer ${state.token}`);
      if (activeBusiness?.id) headers.set('X-Business-Id', activeBusiness.id);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setState({ token: null, user: null, businesses: [], activeBusinessId: null });
        throw new Error(data.error || 'Session expired or invalid');
      }
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [state.token, activeBusiness?.id]
  );

  const refreshSession = useCallback(async () => {
    if (!state.token) return;
    const data = await apiFetch<{ user: User; businesses: BusinessWithRole[] }>('/api/auth/me');
    setSession(state.token, data.user, data.businesses);
  }, [state.token, apiFetch, setSession]);

  const addBusinessLocally = useCallback((biz: BusinessWithRole) => {
    setState((prev) => ({
      ...prev,
      businesses: [...prev.businesses, biz],
      activeBusinessId: biz.id,
    }));
  }, []);

  const updateActiveBusinessLocally = useCallback((biz: BusinessWithRole) => {
    setState((prev) => ({
      ...prev,
      businesses: prev.businesses.map((b) => (b.id === biz.id ? biz : b)),
    }));
    setCatalogVersion((v) => v + 1);
  }, []);

  const switchIndustryCatalog = useCallback(
    async (businessType: BusinessType) => {
      const res = await apiFetch<{
        business: BusinessWithRole;
        productsCount: number;
        categoriesCount: number;
      }>('/api/businesses/switch-industry', {
        method: 'POST',
        body: JSON.stringify({ businessType }),
      });
      updateActiveBusinessLocally(res.business);
      return { productsCount: res.productsCount, categoriesCount: res.categoriesCount };
    },
    [apiFetch, updateActiveBusinessLocally]
  );

  return (
    <AuthContext.Provider
      value={{
        ...state,
        activeBusiness,
        catalogVersion,
        demoLogin,
        login,
        register,
        logout,
        switchBusiness,
        switchIndustryCatalog,
        refreshSession,
        addBusinessLocally,
        updateActiveBusinessLocally,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
