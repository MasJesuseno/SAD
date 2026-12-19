import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

export interface AuthEmployee {
  id: number;
  nip: string;
  fullName: string;
  photoUrl?: string | null;
  currentBranchId: number;
  currentCounterId: number | null;
  currentBranch?: { id: number; code: string; name: string };
  currentCounter?: { id: number; code: string; name: string } | null;
}

export interface AuthUser {
  id: number;
  username: string;
  fullName?: string;
  email: string | null;
  photoUrl?: string | null;
  activeFrom?: string | null;
  activeUntil?: string | null;
  currentBranch?: { id: number; code: string; name: string } | null;
  currentCounter?: { id: number; code: string; name: string } | null;
  employee: AuthEmployee | null;
  roles: Array<{ id: number; code: string; name: string; scopeLevel: string }>;
  permissions: string[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string, captchaId: string, captchaAnswer: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('lazismu_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => {
        localStorage.removeItem('lazismu_token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string, captchaId: string, captchaAnswer: string) => {
    const res = await api.post('/auth/login', { username, password, captchaId, captchaAnswer });
    localStorage.setItem('lazismu_token', res.data.token);
    setUser(res.data.user);
  };

  const logout = () => {
    localStorage.removeItem('lazismu_token');
    setUser(null);
  };

  const refreshUser = async () => {
    const token = localStorage.getItem('lazismu_token');
    if (!token) return;
    const res = await api.get('/auth/me');
    setUser(res.data);
  };

  const hasPermission = (perm: string) => {
    if (!user) return false;
    if (user.roles.some((r) => r.code === 'SUPER_ADMIN')) return true;
    return user.permissions.includes(perm);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
