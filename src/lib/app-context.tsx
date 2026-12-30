'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { type Lang } from '@/i18n';
import {
  AUTH_INVALID_EVENT,
  apiFetch,
  clearStoredAuth,
  getStoredToken,
} from '@/lib/api';

export type UserRole = 'PATIENT' | 'CAREGIVER' | 'ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  phone?: string;
  email?: string | null;
  role: UserRole;
  timezone?: string;
  language?: Lang;
  mustChangePassword?: boolean;
}

interface AppContextValue {
  user: AuthUser | null;
  token: string | null;
  authReady: boolean;
  lang: Lang;
  largeText: boolean;
  highContrast: boolean;
  unreadCount: number;
  setSession: (token: string, user: AuthUser) => void;
  updateUser: (partial: Partial<AuthUser>) => void;
  clearSession: () => void;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
  toggleLarge: () => void;
  toggleContrast: () => void;
  refreshUnreadCount: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function roleHomePath(role: UserRole): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'CAREGIVER') return '/caregiver/dashboard';
  return '/patient/today';
}

function readStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem('carehub_user');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthUser;
    if (parsed && parsed.id && parsed.role) return parsed;
  } catch {
    // ignore corrupt localStorage
  }
  return null;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [lang, setLangState] = useState<Lang>('bn');
  const [largeText, setLargeText] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const applyLang = useCallback((next: Lang) => {
    setLangState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('carehub_lang', next);
      document.documentElement.lang = next;
    }
  }, []);

  const clearSession = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
    setUnreadCount(0);
  }, []);

  const setSession = useCallback((nextToken: string, nextUser: AuthUser) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('carehub_token', nextToken);
      window.localStorage.setItem('carehub_user', JSON.stringify(nextUser));
    }
    setToken(nextToken);
    setUser(nextUser);
    setAuthReady(true);
  }, []);

  const updateUser = useCallback((partial: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const merged = { ...prev, ...partial };
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('carehub_user', JSON.stringify(merged));
      }
      return merged;
    });
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    const activeToken = getStoredToken();
    if (!activeToken) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await apiFetch<{
        success: true;
        data: { unread_count: number };
      }>('/api/v1/alerts?unreadOnly=true');
      setUnreadCount(res.data.unread_count ?? 0);
    } catch {
      // ignore background badge refresh errors
    }
  }, []);

  useEffect(() => {
    const savedLang = window.localStorage.getItem('carehub_lang');
    const initialLang: Lang = savedLang === 'en' ? 'en' : 'bn';
    setLangState(initialLang);
    document.documentElement.lang = initialLang;

    const savedLarge = window.localStorage.getItem('carehub_large') === 'true';
    setLargeText(savedLarge);
    document.documentElement.dataset.large = String(savedLarge);

    const savedContrast = window.localStorage.getItem('carehub_contrast') === 'true';
    setHighContrast(savedContrast);
    document.documentElement.dataset.contrast = savedContrast ? 'high' : 'normal';

    const storedToken = getStoredToken();
    const storedUser = readStoredUser();

    if (!storedToken) {
      setAuthReady(true);
      return;
    }

    setToken(storedToken);
    if (storedUser) setUser(storedUser);

    let cancelled = false;
    apiFetch<{ success: true; data: { user: AuthUser } }>('/api/v1/auth/me')
      .then((res) => {
        if (cancelled) return;
        setUser(res.data.user);
        window.localStorage.setItem('carehub_user', JSON.stringify(res.data.user));
        setAuthReady(true);
        if (!res.data.user.mustChangePassword) {
          void refreshUnreadCount();
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearSession();
        setAuthReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession, refreshUnreadCount]);

  // Listen to revoked/expired token event or cross-tab localStorage changes
  useEffect(() => {
    const onAuthInvalid = () => {
      clearSession();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'carehub_lang') {
        const next: Lang = e.newValue === 'en' ? 'en' : 'bn';
        setLangState(next);
        document.documentElement.lang = next;
      }
      if (e.key === 'carehub_large') {
        const next = e.newValue === 'true';
        setLargeText(next);
        document.documentElement.dataset.large = String(next);
      }
      if (e.key === 'carehub_contrast') {
        const next = e.newValue === 'true';
        setHighContrast(next);
        document.documentElement.dataset.contrast = next ? 'high' : 'normal';
      }
      if (e.key === 'carehub_token' && !e.newValue) {
        setToken(null);
        setUser(null);
        setUnreadCount(0);
      }
    };

    window.addEventListener(AUTH_INVALID_EVENT, onAuthInvalid);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AUTH_INVALID_EVENT, onAuthInvalid);
      window.removeEventListener('storage', onStorage);
    };
  }, [clearSession]);

  const toggleLang = useCallback(() => {
    applyLang(lang === 'bn' ? 'en' : 'bn');
  }, [applyLang, lang]);

  const toggleLarge = useCallback(() => {
    setLargeText((prev) => {
      const next = !prev;
      window.localStorage.setItem('carehub_large', String(next));
      document.documentElement.dataset.large = String(next);
      return next;
    });
  }, []);

  const toggleContrast = useCallback(() => {
    setHighContrast((prev) => {
      const next = !prev;
      window.localStorage.setItem('carehub_contrast', String(next));
      document.documentElement.dataset.contrast = next ? 'high' : 'normal';
      return next;
    });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      token,
      authReady,
      lang,
      largeText,
      highContrast,
      unreadCount,
      setSession,
      updateUser,
      clearSession,
      setLang: applyLang,
      toggleLang,
      toggleLarge,
      toggleContrast,
      refreshUnreadCount,
    }),
    [
      user,
      token,
      authReady,
      lang,
      largeText,
      highContrast,
      unreadCount,
      setSession,
      updateUser,
      clearSession,
      applyLang,
      toggleLang,
      toggleLarge,
      toggleContrast,
      refreshUnreadCount,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
