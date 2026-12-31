'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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

export type FontScale = 0 | 1 | 2;

interface AppContextValue {
  user: AuthUser | null;
  token: string | null;
  authReady: boolean;
  lang: Lang;
  fontScale: FontScale;
  largeText: boolean;
  highContrast: boolean;
  unreadCount: number;
  setSession: (token: string, user: AuthUser) => void;
  updateUser: (partial: Partial<AuthUser>) => void;
  clearSession: () => void;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
  setFontScale: (next: FontScale) => void;
  increaseFont: () => void;
  decreaseFont: () => void;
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
  const [fontScale, setFontScaleState] = useState<FontScale>(0);
  const fontScaleRef = useRef<FontScale>(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const largeText = fontScale > 0;
  const highContrast = false;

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

    const rawScale = window.localStorage.getItem('carehub_font_scale');
    let initialScale: FontScale = 0;
    if (rawScale === '1' || rawScale === '2') {
      initialScale = Number(rawScale) as FontScale;
    } else if (rawScale === null && window.localStorage.getItem('carehub_large') === 'true') {
      initialScale = 1;
    }
    fontScaleRef.current = initialScale;
    setFontScaleState(initialScale);
    document.documentElement.dataset.fontScale = String(initialScale);
    document.documentElement.dataset.large = String(initialScale > 0);
    // Keep normal crisp contrast always (high-contrast harsh borders disabled per UX update)
    window.localStorage.setItem('carehub_contrast', 'false');
    document.documentElement.dataset.contrast = 'normal';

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

  // Refresh unread alert badge whenever an authenticated user becomes active
  // (covers fresh login and post-password-change, not only initial mount).
  useEffect(() => {
    if (!authReady) return;
    if (user && !user.mustChangePassword) {
      void refreshUnreadCount();
    } else {
      setUnreadCount(0);
    }
  }, [authReady, user?.id, user?.mustChangePassword, refreshUnreadCount]);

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
      if (e.key === 'carehub_font_scale') {
        const parsed = e.newValue === '1' ? 1 : e.newValue === '2' ? 2 : 0;
        fontScaleRef.current = parsed;
        setFontScaleState(parsed);
        document.documentElement.dataset.fontScale = String(parsed);
        document.documentElement.dataset.large = String(parsed > 0);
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

  const setFontScale = useCallback((next: FontScale) => {
    fontScaleRef.current = next;
    setFontScaleState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('carehub_font_scale', String(next));
      window.localStorage.setItem('carehub_large', String(next > 0));
      document.documentElement.dataset.fontScale = String(next);
      document.documentElement.dataset.large = String(next > 0);
    }
  }, []);

  const increaseFont = useCallback(() => {
    const prev = fontScaleRef.current;
    setFontScale((prev < 2 ? prev + 1 : 2) as FontScale);
  }, [setFontScale]);

  const decreaseFont = useCallback(() => {
    const prev = fontScaleRef.current;
    setFontScale((prev > 0 ? prev - 1 : 0) as FontScale);
  }, [setFontScale]);

  const toggleLarge = useCallback(() => {
    setFontScale(fontScaleRef.current > 0 ? 0 : 1);
  }, [setFontScale]);

  const toggleContrast = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('carehub_contrast', 'false');
      document.documentElement.dataset.contrast = 'normal';
    }
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      token,
      authReady,
      lang,
      fontScale,
      largeText,
      highContrast,
      unreadCount,
      setSession,
      updateUser,
      clearSession,
      setLang: applyLang,
      toggleLang,
      setFontScale,
      increaseFont,
      decreaseFont,
      toggleLarge,
      toggleContrast,
      refreshUnreadCount,
    }),
    [
      user,
      token,
      authReady,
      lang,
      fontScale,
      largeText,
      highContrast,
      unreadCount,
      setSession,
      updateUser,
      clearSession,
      applyLang,
      toggleLang,
      setFontScale,
      increaseFont,
      decreaseFont,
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
