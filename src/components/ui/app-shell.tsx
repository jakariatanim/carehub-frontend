'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  ALargeSmall,
  ArrowUp,
  Bell,
  CalendarClock,
  FileText,
  HelpCircle,
  History,
  Home,
  LayoutGrid,
  LogIn,
  Minus,
  Pill,
  Plus,
  Printer,
  Shield,
  Sparkles,
  User,
  UserCircle,
  Users,
} from 'lucide-react';
import { t } from '@/i18n';
import { API_URL, apiFetch, getStoredToken } from '@/lib/api';
import { roleHomePath, useApp, type UserRole } from '@/lib/app-context';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';

interface NavLinkItem {
  href: string;
  label: string;
  Icon: typeof Home;
  badge?: number;
  locked?: boolean;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    authReady,
    lang,
    fontScale,
    unreadCount,
    toggleLang,
    setFontScale,
    increaseFont,
    decreaseFont,
    refreshUnreadCount,
  } = useApp();
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const avatarObjectUrlRef = useRef<string | null>(null);
  const restoringRef = useRef(false);

  useEffect(() => {
    const clearAvatar = () => {
      if (avatarObjectUrlRef.current) {
        URL.revokeObjectURL(avatarObjectUrlRef.current);
        avatarObjectUrlRef.current = null;
      }
      setAvatarUrl(null);
    };

    if (!authReady || !user?.id || user.mustChangePassword) {
      clearAvatar();
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;

    const loadAvatarBlob = async () => {
      const token = getStoredToken();
      if (!token) {
        clearAvatar();
        return;
      }
      activeController?.abort();
      const ctrl = new AbortController();
      activeController = ctrl;
      try {
        const res = await fetch(`${API_URL}/api/v1/settings/avatar`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: ctrl.signal,
        });
        if (!res.ok) {
          if (!cancelled) clearAvatar();
          return;
        }
        const blob = await res.blob();
        if (cancelled || ctrl.signal.aborted) return;
        if (avatarObjectUrlRef.current) {
          URL.revokeObjectURL(avatarObjectUrlRef.current);
        }
        const url = URL.createObjectURL(blob);
        avatarObjectUrlRef.current = url;
        setAvatarUrl(url);
      } catch {
        if (!cancelled && !ctrl.signal.aborted) clearAvatar();
      }
    };

    const syncFromServer = async () => {
      try {
        const sRes = await apiFetch<{
          success: true;
          data: { settings: { hasAvatar?: boolean } };
        }>('/api/v1/settings');
        if (cancelled) return;
        if (sRes.data.settings.hasAvatar) {
          await loadAvatarBlob();
        } else {
          clearAvatar();
        }
      } catch {
        if (!cancelled) clearAvatar();
      }
    };

    const onAvatarUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ hasAvatar?: boolean }>).detail;
      if (detail && detail.hasAvatar === false) {
        clearAvatar();
      } else {
        void loadAvatarBlob();
      }
    };

    void syncFromServer();
    window.addEventListener('carehub-avatar-updated', onAvatarUpdated);
    return () => {
      cancelled = true;
      activeController?.abort();
      window.removeEventListener('carehub-avatar-updated', onAvatarUpdated);
      clearAvatar();
    };
  }, [authReady, user?.id, user?.mustChangePassword]);
  const currentPathRef = useRef(pathname);
  const frozenScrollRef = useRef<number | null>(null);

  // Site-wide scroll position memory (StrictMode-safe, works for Browser Back + in-app Links)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    const saveY = (path: string, y: number) => {
      if (!Number.isFinite(y) || y < 0) return;
      try {
        window.sessionStorage.setItem(`carehub_scroll_${path}`, String(Math.round(y)));
      } catch {
        // ignore storage quota errors
      }
    };

    // Snapshot scroll position BEFORE link click / browser auto-scroll jumps the viewport
    const onPointerDown = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('a[href]')) {
        const y = Math.round(window.scrollY);
        frozenScrollRef.current = y;
        saveY(currentPathRef.current, y);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const target = e.target as HTMLElement | null;
        if (target?.closest('a[href]')) {
          const y = Math.round(window.scrollY);
          frozenScrollRef.current = y;
          saveY(currentPathRef.current, y);
        }
      }
    };

    const onPopState = () => {
      // Browser Back/Forward doesn't fire pointerdown inside the page; snapshot outgoing path now
      if (!restoringRef.current && frozenScrollRef.current === null) {
        saveY(currentPathRef.current, window.scrollY);
      }
    };

    const onPageHide = () => {
      if (!restoringRef.current) {
        saveY(currentPathRef.current, window.scrollY);
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // Restore saved scroll position whenever `pathname` changes (idempotent across React StrictMode!)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    currentPathRef.current = pathname;
    frozenScrollRef.current = null;

    if (window.location.hash) {
      restoringRef.current = false;
      return;
    }

    const key = `carehub_scroll_${pathname}`;
    let savedY = 0;
    try {
      savedY = Number(window.sessionStorage.getItem(key) || '0');
    } catch {
      savedY = 0;
    }

    // If this route has no saved scroll, jump cleanly to top
    if (!Number.isFinite(savedY) || savedY <= 0) {
      restoringRef.current = false;
      return;
    }

    restoringRef.current = true;
    let cancelled = false;
    let finished = false;
    let userScrolled = false;

    const finish = () => {
      if (cancelled || finished) return;
      finished = true;
      restoringRef.current = false;
      observer.disconnect();
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearInterval(pollId);
      window.clearTimeout(maxTimer);
    };

    const jumpInstant = (y: number) => {
      // 'instant' overrides CSS `scroll-behavior: smooth` on <html>
      window.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
    };

    const tryRestore = () => {
      if (cancelled || finished || userScrolled) return;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (maxScroll >= savedY - 12) {
        jumpInstant(Math.min(savedY, maxScroll));
        if (Math.abs(window.scrollY - Math.min(savedY, maxScroll)) <= 20) {
          finish();
        }
      }
    };

    const onManualScroll = () => {
      userScrolled = true;
      finish();
    };
    // Only stop restoring on deliberate fresh input AFTER a tiny settle window (ignore click inertia)
    const armManualCancel = window.setTimeout(() => {
      if (cancelled || finished) return;
      window.addEventListener('wheel', onManualScroll, { passive: true, once: true });
      window.addEventListener('touchmove', onManualScroll, { passive: true, once: true });
    }, 350);

    const observer = new MutationObserver(() => tryRestore());
    observer.observe(document.body, { childList: true, subtree: true });

    const t0 = window.setTimeout(tryRestore, 16);
    const t1 = window.setTimeout(tryRestore, 120);
    const pollId = window.setInterval(tryRestore, 100);
    const maxTimer = window.setTimeout(() => {
      if (!finished && !userScrolled) {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll > 0) jumpInstant(Math.min(savedY, maxScroll));
      }
      finish();
    }, 2500);

    return () => {
      cancelled = true;
      window.clearTimeout(armManualCancel);
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearInterval(pollId);
      window.clearTimeout(maxTimer);
      observer.disconnect();
      window.removeEventListener('wheel', onManualScroll);
      window.removeEventListener('touchmove', onManualScroll);
    };
  }, [pathname]);

  useEffect(() => {
    const pathForEffect = pathname;
    const key = `carehub_scroll_${pathForEffect}`;
    let rafId = 0;
    const updateProgress = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
      setIsScrolled(window.scrollY > 16);
    };
    const onScroll = () => {
      updateProgress();
      // Snapshot Y synchronously for this exact path; never let a stale rAF write across routes
      if (
        restoringRef.current ||
        frozenScrollRef.current !== null ||
        currentPathRef.current !== pathForEffect
      ) {
        return;
      }
      const capturedY = Math.round(window.scrollY);
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        if (
          restoringRef.current ||
          frozenScrollRef.current !== null ||
          currentPathRef.current !== pathForEffect
        ) {
          return;
        }
        try {
          window.sessionStorage.setItem(key, String(capturedY));
        } catch {
          // ignore storage quota errors
        }
      });
    };
    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, [pathname]);

  // Keep header alert badge live when authenticated and password reset is not pending
  useLiveEvents(Boolean(user && !user.mustChangePassword), (ev) => {
    if (ev.event === 'alerts_updated' || ev.event === 'poll_tick') {
      void refreshUnreadCount();
    }
  });

  const role: UserRole | null = user?.role ?? null;

  const desktopNav: NavLinkItem[] =
    role === 'ADMIN'
      ? [
          { href: '/admin', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', Icon: Shield },
          { href: '/admin/catalog', label: t(lang, 'navCatalog'), Icon: LayoutGrid },
          { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
        ]
      : role === 'CAREGIVER'
        ? [
            { href: '/caregiver/dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', Icon: Home },
            {
              href: '/caregiver/dashboard#patients-section',
              label: lang === 'bn' ? 'রোগীদের তালিকা' : 'Patients',
              Icon: Users,
            },
            {
              href: '/caregiver/dashboard#refill-section',
              label: lang === 'bn' ? 'রিফিল ও সাশ্রয়' : 'Refills',
              Icon: Pill,
            },
            { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
            { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
          ]
        : role === 'PATIENT'
          ? [
              { href: '/patient/today', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', Icon: CalendarClock },
              { href: '/patient/prescriptions', label: t(lang, 'navPrescriptions'), Icon: FileText },
              { href: '/patient/history', label: t(lang, 'navHistory'), Icon: History },
              { href: '/patient/summary-card', label: t(lang, 'navSummaryCard'), Icon: Printer },
              { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
              { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
            ]
          : [
              { href: '/#features', label: lang === 'bn' ? 'মূল সুবিধা' : 'Features', Icon: Sparkles },
              { href: '/#roles', label: lang === 'bn' ? 'রোগী ও পরিবার' : 'Roles', Icon: Users },
              { href: '/#privacy', label: lang === 'bn' ? 'নিরাপত্তা' : 'Privacy', Icon: Shield },
              { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
              { href: '/faq', label: lang === 'bn' ? 'সাহায্য' : 'Help', Icon: HelpCircle },
            ];

  const mobileNav: NavLinkItem[] =
    role === 'ADMIN'
      ? [
          { href: '/admin', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', Icon: Shield },
          { href: '/admin/catalog', label: t(lang, 'navCatalog'), Icon: LayoutGrid },
          { href: '/medicines', label: lang === 'bn' ? 'ওষুধ' : 'Medicines', Icon: Pill },
          { href: '/settings', label: lang === 'bn' ? 'প্রোফাইল' : 'Profile', Icon: User },
        ]
      : role === 'CAREGIVER'
        ? [
            { href: '/caregiver/dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', Icon: Home },
            { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
            { href: '/medicines', label: lang === 'bn' ? 'ওষুধ' : 'Medicines', Icon: Pill },
            { href: '/settings', label: lang === 'bn' ? 'প্রোফাইল' : 'Profile', Icon: User },
          ]
        : role === 'PATIENT'
          ? [
              { href: '/patient/today', label: lang === 'bn' ? 'আজ' : 'Today', Icon: CalendarClock },
              { href: '/patient/prescriptions', label: lang === 'bn' ? 'তালিকা' : 'List', Icon: FileText },
              { href: '/medicines', label: lang === 'bn' ? 'ওষুধ' : 'Medicines', Icon: Pill },
              { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
              { href: '/settings', label: lang === 'bn' ? 'প্রোফাইল' : 'Profile', Icon: User },
            ]
          : [
              { href: '/', label: lang === 'bn' ? 'হোম' : 'Home', Icon: Home },
              { href: '/#features', label: lang === 'bn' ? 'সুবিধা' : 'Features', Icon: Sparkles },
              { href: '/medicines', label: lang === 'bn' ? 'ওষুধ' : 'Medicines', Icon: Pill },
              { href: '/login', label: t(lang, 'login'), Icon: LogIn },
            ];

  const isRouteActive = (href: string) => {
    if (href.includes('#')) return false;
    if (href === '/') return pathname === '/';
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(href + '/');
  };

  const isLandingPage = pathname === '/';
  const isLoginPage = pathname === '/login' && (!authReady || !user);

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={`no-print sticky top-0 z-30 transition-[background-color,border-color] duration-300 ${
          isScrolled
            ? 'border-b border-[var(--border)]/50 bg-[var(--navbar)]/85 backdrop-blur-xl'
            : 'border-b border-transparent bg-[var(--navbar)]'
        }`}
      >
        <div className="mx-auto flex min-h-[64px] max-w-7xl items-center justify-between gap-1 px-2 py-1.5 sm:gap-2 sm:px-3 lg:px-4">
          {/* Left: Logo — always navigates to main homepage */}
          <Link
            href="/"
            className="group flex min-h-[48px] shrink-0 items-center py-1 focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
          >
            <img
              src="/logo.webp"
              alt="CareHub"
              width={320}
              height={79}
              loading="eager"
              fetchPriority="high"
              decoding="sync"
              className="h-[26px] w-auto max-w-[104px] object-contain transition-transform duration-300 ease-out group-hover:scale-105 group-hover:-rotate-1 group-active:scale-95 sm:h-7 sm:max-w-none xl:h-8"
            />
          </Link>

          {/* Center: Clean text-only nav links on desktop matching the homepage (hidden on /login) */}
          {!isLoginPage && (
            <nav aria-label="Primary Navigation" className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 lg:flex xl:gap-1">
              {desktopNav.map(({ href, label, badge }) => {
                const active = !href.includes('#') && isRouteActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    data-active={active ? 'true' : 'false'}
                    className={`ch-nav-link inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-lg px-[8px] py-1.5 text-[14px] whitespace-nowrap transition-colors duration-200 xl:gap-1.5 xl:px-[11px] xl:text-[15px] ${
                      active
                        ? 'font-bold text-[var(--primary)]'
                        : 'font-medium text-[var(--ink)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <span>{label}</span>
                    {badge !== undefined && badge > 0 && (
                      <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--danger)] px-1.5 text-[11px] font-bold text-white">
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          )}

          {/* Right: Quiet utilities + divider + ghost Login + solid Emerald Register */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 xl:gap-2">
            {/* Subtle 3-level Font Size control: [ − | ALargeSmall | + ] */}
            <div
              role="group"
              aria-label={lang === 'bn' ? 'ফন্টের সাইজ' : 'Font size'}
              className="inline-flex min-h-[50px] items-center overflow-hidden rounded-full border border-[var(--border)]/70 bg-[var(--card)]/80"
            >
              <button
                type="button"
                onClick={decreaseFont}
                disabled={fontScale === 0}
                aria-label={lang === 'bn' ? 'ফন্ট ছোট করুন' : 'Decrease font size'}
                title={lang === 'bn' ? 'ফন্ট ছোট করুন' : 'Decrease font size'}
                className="inline-flex h-[48px] w-[38px] cursor-pointer items-center justify-center text-[var(--ink)] transition-colors duration-200 hover:bg-[var(--canvas)] hover:text-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-35 sm:w-[44px]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setFontScale(0)}
                aria-label={lang === 'bn' ? 'ডিফল্ট ফন্ট সাইজ' : 'Reset default font size'}
                title={
                  lang === 'bn'
                    ? `ফন্ট সাইজ: ${fontScale === 0 ? 'নরমাল' : fontScale === 1 ? 'বড়' : 'আরও বড়'} (ক্লিক করে নরমাল করুন)`
                    : `Font size: ${fontScale === 0 ? 'Normal' : fontScale === 1 ? 'Large' : 'Extra Large'} (click to reset)`
                }
                className={`inline-flex h-[48px] min-w-[34px] cursor-pointer flex-col items-center justify-center border-x border-[var(--border)]/45 px-1 leading-none transition-colors duration-200 hover:bg-[var(--canvas)] hover:text-[var(--primary)] sm:min-w-[38px] sm:px-1.5 ${
                  fontScale > 0 ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                }`}
              >
                <ALargeSmall className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="mt-0.5 flex items-center gap-0.5" aria-hidden="true">
                  {[0, 1, 2].map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-1 rounded-full transition-[width,background-color] duration-200 ${
                        lvl <= fontScale
                          ? 'w-1.5 bg-[var(--accent)]'
                          : 'w-1 bg-[var(--border-strong)]'
                      }`}
                    />
                  ))}
                </span>
              </button>
              <button
                type="button"
                onClick={increaseFont}
                disabled={fontScale === 2}
                aria-label={lang === 'bn' ? 'ফন্ট বড় করুন' : 'Increase font size'}
                title={lang === 'bn' ? 'ফন্ট বড় করুন' : 'Increase font size'}
                className="inline-flex h-[48px] w-[38px] cursor-pointer items-center justify-center text-[var(--ink)] transition-colors duration-200 hover:bg-[var(--canvas)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-35 sm:w-[44px]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Clean borderless Language toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex h-[48px] shrink-0 cursor-pointer items-center justify-center rounded-full px-2 text-[12px] font-semibold whitespace-nowrap text-[var(--ink)] transition-colors duration-200 hover:bg-[var(--card)] hover:text-[var(--primary)] sm:px-2.5 sm:text-[14px]"
            >
              {lang === 'bn' ? 'বাং | EN' : 'EN | বাং'}
            </button>

            {/* Desktop auth/user controls (hidden on /login to keep focus on the sign-in card) */}
            {!user && !isLoginPage && (
              <div className="hidden items-center gap-2 lg:flex">
                <span aria-hidden="true" className="hidden h-5 w-px bg-[var(--border)]/70 xl:block" />
                <Link
                  href="/login"
                  className="inline-flex h-[48px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[14px] font-semibold whitespace-nowrap text-[var(--on-accent)] transition-[color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
                >
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>{t(lang, 'login')}</span>
                </Link>
              </div>
            )}

            {authReady && user && (
              <div className="hidden items-center lg:flex">
                <Link
                  href="/settings"
                  title={lang === 'bn' ? 'প্রোফাইল ও সেটিংস' : 'Profile & Settings'}
                  className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--card)] pr-3.5 pl-1.5 text-[14px] font-semibold whitespace-nowrap text-[var(--ink)] transition-colors duration-200 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={lang === 'bn' ? 'প্রোফাইল' : 'Profile'}
                      className="h-8 w-8 shrink-0 rounded-full border border-[var(--border)] object-cover"
                    />
                  ) : (
                    <UserCircle className="h-6 w-6 shrink-0" strokeWidth={1.85} />
                  )}
                  <span>{lang === 'bn' ? 'প্রোফাইল' : 'Profile'}</span>
                </Link>
              </div>
            )}
          </div>
        </div>
        {/* Thin emerald scroll progress bar (Naturique-inspired) */}
        <div
          aria-hidden="true"
          className="h-[2.5px] w-full origin-left bg-[var(--accent)] transition-transform duration-75"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </header>

      {/* Forced password reset banner */}
      {user?.mustChangePassword && pathname !== '/settings' && (
        <div className="no-print border-b border-[var(--warn)] bg-[var(--navbar)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-[var(--ink)]">
            <p className="flex items-center gap-2 text-[var(--warn)]">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'নিরাপত্তার জন্য কাজ চালিয়ে যাওয়ার আগে আপনাকে অস্থায়ী পাসওয়ার্ড পরিবর্তন করতে হবে।'
                  : 'For security, you must change your temporary password before continuing.'}
              </span>
            </p>
            <Link
              href="/settings"
              className="inline-flex min-h-[48px] cursor-pointer items-center rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] transition-colors duration-200 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
            >
              {lang === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Change Password'}
            </Link>
          </div>
        </div>
      )}

      <main
        className={
          isLandingPage
            ? 'w-full flex-1'
            : isLoginPage
              ? 'mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 py-8'
              : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-10 lg:pb-8'
        }
      >
        {children}
      </main>

      <footer className="no-print border-t border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]">
        {/* Top Centered Fit-Content Deep Red Medical Disclaimer Box */}
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 sm:pt-10">
          <div
            role="note"
            aria-label={lang === 'bn' ? 'চিকিৎসা সতর্কবার্তা' : 'Medical Disclaimer'}
            style={{ backgroundColor: 'color-mix(in srgb, var(--danger) 72%, var(--ink))' }}
            className="mx-auto w-fit max-w-4xl rounded-2xl px-6 py-5 text-center text-white sm:px-8 sm:py-6"
          >
            <h2 className="ch-font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              {lang === 'bn' ? 'চিকিৎসা সতর্কবার্তা' : 'Medical Disclaimer'}
            </h2>
            <p className="mt-2 text-[1rem] leading-[1.7] text-white/95 sm:text-[1.08rem]">
              {lang === 'bn' ? (
                <>
                  <strong className="font-semibold text-white">
                    CareHub কোনো চিকিৎসক, ফার্মেসি বা চিকিৎসার বিকল্প নয়।
                  </strong>{' '}
                  ওষুধের দাম, জেনেরিক বিকল্প ও ইন্টারঅ্যাকশন তথ্য কেবল সাধারণ সচেতনতার জন্য।
                  চিকিৎসকের পরামর্শ ছাড়া ওষুধ শুরু, পরিবর্তন বা বন্ধ করবেন না; জরুরি অবস্থায়{' '}
                  <strong className="font-semibold text-white">৯৯৯</strong> অথবা নিকটস্থ হাসপাতালে
                  যোগাযোগ করুন।
                </>
              ) : (
                <>
                  <strong className="font-semibold text-white">
                    CareHub is not a doctor, pharmacy, or substitute for medical care.
                  </strong>{' '}
                  Medicine prices, generic alternatives, and interaction details are for general
                  awareness only. Never start, change, or stop any medicine without consulting a
                  doctor; in an emergency, call{' '}
                  <strong className="font-semibold text-white">999</strong> or contact the nearest
                  hospital.
                </>
              )}
            </p>
          </div>
        </div>

        {/* Main Centered 3-Column Block (Hugged to content so left & right space are equal) */}
        <div className="mx-auto flex max-w-7xl justify-center px-4 py-10 sm:px-6 sm:py-12">
          <div className="grid w-full max-w-4xl grid-cols-1 gap-8 md:w-auto md:max-w-none md:grid-cols-[auto_auto_auto] md:items-stretch md:gap-0">
            {/* Column 1: CareHub Brand (clean logo, no box/border) & Compact Tagline */}
            <div className="space-y-3 md:pr-12 lg:pr-16">
              <Link
                href="/"
                className="group inline-flex w-fit items-center focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
              >
                <img
                  src="/logo.webp"
                  alt="CareHub"
                  width={320}
                  height={79}
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-auto object-contain transition-transform duration-300 ease-out group-hover:scale-105 group-hover:-rotate-1 group-active:scale-95"
                />
              </Link>
              <p className="ch-font-display text-base font-bold text-[var(--primary)] sm:text-[1.05rem]">
                {lang === 'bn'
                  ? 'সঠিক সময়ে ওষুধ, পরিবারের নিশ্চয়তা'
                  : 'Right medicine, right on time'}
              </p>
              <p className="max-w-[285px] text-[0.92rem] font-normal leading-[1.72] text-[var(--muted)]">
                {lang === 'bn' ? (
                  <>
                    পরিবারের প্রতিদিনের ওষুধের সময়সূচি,
                    <br className="hidden sm:inline" /> মিসড-ডোজ ও ইন্টারঅ্যাকশন সতর্কতা,
                    <br className="hidden sm:inline" /> এবং একই জেনেরিকের সাশ্রয়ী বিকল্প—
                    <br className="hidden sm:inline" /> সবকিছুই সহজ বাংলায়, এক জায়গায়।
                  </>
                ) : (
                  <>
                    Daily family medicine schedules,
                    <br className="hidden sm:inline" /> missed-dose &amp; interaction alerts,
                    <br className="hidden sm:inline" /> and affordable generic options—
                    <br className="hidden sm:inline" /> clearly organized in one place.
                  </>
                )}
              </p>
            </div>

            {/* Column 2: Core Page Links */}
            <nav
              aria-label={lang === 'bn' ? 'মূল লিংকসমূহ' : 'Primary links'}
              className="md:border-l md:border-[var(--border)]/60 md:px-12 lg:px-16"
            >
              <ul className="space-y-3 text-[0.95rem] font-medium text-[var(--muted)] sm:whitespace-nowrap">
                {user ? (
                  <>
                    {user.role === 'PATIENT' ? (
                      <>
                        <li>
                          <Link
                            href="/patient/today"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {t(lang, 'navToday')}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/patient/prescriptions"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {t(lang, 'navPrescriptions')}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/patient/history"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'হিস্ট্রি ও প্রেশার/সুগার' : 'History & Vitals'}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/patient/summary-card"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {t(lang, 'navSummaryCard')}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'মূল হোমপেজ' : 'Home Page'}
                          </Link>
                        </li>
                      </>
                    ) : user.role === 'CAREGIVER' ? (
                      <>
                        <li>
                          <Link
                            href="/caregiver/dashboard"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'আমার ড্যাশবোর্ড' : 'My Dashboard'}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/caregiver/dashboard#patients-section"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'রোগীদের তালিকা' : 'Patient List'}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/caregiver/dashboard#refill-section"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'রিফিল ও সাশ্রয়' : 'Refills & Savings'}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'মূল হোমপেজ' : 'Home Page'}
                          </Link>
                        </li>
                      </>
                    ) : (
                      <li>
                        <Link
                          href={roleHomePath(user.role)}
                          className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                        >
                          {lang === 'bn' ? 'আমার ড্যাশবোর্ড' : 'My Dashboard'}
                        </Link>
                      </li>
                    )}
                    {user.role === 'ADMIN' && (
                      <>
                        <li>
                          <Link
                            href="/admin/catalog"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {t(lang, 'navCatalog')}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/admin/catalog?tab=users"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'ইউজার ম্যানেজমেন্ট' : 'User Management'}
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/admin/catalog?tab=interactions"
                            className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                          >
                            {lang === 'bn' ? 'ইন্টারঅ্যাকশন রুল' : 'Interaction Rules'}
                          </Link>
                        </li>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <li>
                      <Link
                        href="/#features"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {lang === 'bn' ? 'মূল সুবিধা' : 'Core Features'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/#roles"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {lang === 'bn' ? 'রোগী ও কেয়ারগিভার' : 'Patient & Caregiver'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/#how-it-works"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {lang === 'bn' ? 'কীভাবে শুরু করবেন' : 'How to Start'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/faq"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {lang === 'bn' ? 'সাধারণ প্রশ্ন ও সাপোর্ট' : 'FAQ & Support'}
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </nav>

            {/* Column 3: Safety, Medicines & Account Links */}
            <nav
              aria-label={lang === 'bn' ? 'অন্যান্য লিংকসমূহ' : 'More links'}
              className="md:border-l md:border-[var(--border)]/60 md:pl-12 lg:pl-16"
            >
              <ul className="space-y-3 text-[0.95rem] font-medium text-[var(--muted)] sm:whitespace-nowrap">
                <li>
                  <Link
                    href="/medicines"
                    className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                  >
                    {t(lang, 'navMedicines')}
                  </Link>
                </li>
                {user ? (
                  <>
                    {user.role !== 'ADMIN' && (
                      <li>
                        <Link
                          href="/notifications"
                          className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                        >
                          {t(lang, 'navAlerts')}
                        </Link>
                      </li>
                    )}
                    <li>
                      <Link
                        href="/faq"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {lang === 'bn' ? 'সাধারণ প্রশ্ন ও সাপোর্ট' : 'FAQ & Support'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/settings"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {user.role === 'ADMIN'
                          ? lang === 'bn'
                            ? 'অ্যাডমিন সেটিংস'
                            : 'Admin Settings'
                          : lang === 'bn'
                            ? 'সেটিংস ও কেয়ার সার্কেল'
                            : 'Settings & Care Circle'}
                      </Link>
                    </li>
                    {user.role === 'ADMIN' && (
                      <li>
                        <Link
                          href="/"
                          className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                        >
                          {lang === 'bn' ? 'মূল হোমপেজ' : 'Home Page'}
                        </Link>
                      </li>
                    )}
                  </>
                ) : (
                  <>
                    <li>
                      <Link
                        href="/#privacy"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {lang === 'bn' ? 'তথ্য সুরক্ষা ও গোপনীয়তা' : 'Privacy & Data Safety'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/login"
                        className="block py-0.5 transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4"
                      >
                        {t(lang, 'login')}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/register"
                        className="block py-0.5 font-bold text-[var(--accent)] transition-colors hover:text-[var(--primary)] hover:underline underline-offset-4"
                      >
                        {lang === 'bn' ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </nav>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="border-t border-[var(--border)] bg-[var(--navbar)] pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 text-sm font-medium text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>
              {lang === 'bn'
                ? '© ২০২৭ CareHub। সর্বস্বত্ব সংরক্ষিত'
                : '© 2027 CareHub. All rights reserved'}
            </span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 self-start px-2 font-semibold text-[var(--ink)] transition-colors hover:text-[var(--accent)] hover:underline underline-offset-4 sm:self-auto"
            >
              <span>{lang === 'bn' ? 'উপরে ফিরুন' : 'Back to top'}</span>
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile & Tablet bottom navigation (hidden on /login for zero distraction) */}
      {!isLoginPage && (
        <nav
          aria-label="Bottom Navigation"
          className="no-print fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border)] bg-[var(--navbar)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        >
        <div className={`grid min-h-[68px] ${role === 'PATIENT' ? 'grid-cols-5' : 'grid-cols-4'}`}>
          {mobileNav.map(({ href, label, Icon, badge }) => {
            const active = isRouteActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex min-h-[56px] cursor-pointer flex-col items-center justify-center gap-1 px-0.5 py-1.5 text-xs leading-tight transition-colors duration-200 hover:bg-[var(--card)] hover:text-[var(--primary)] active:bg-[var(--canvas)] ${
                  active ? 'font-bold text-[var(--primary)]' : 'font-medium text-[var(--muted)]'
                }`}
              >
                <span
                  className={`relative inline-flex h-8 w-11 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[var(--tint-indigo)]' : ''
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 2} />
                  {badge !== undefined && badge > 0 && (
                    <span className="absolute -top-1 -right-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-xs font-bold leading-none text-white tabular-nums">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate px-0.5 text-[12px] sm:text-xs">{label}</span>
              </Link>
            );
          })}
        </div>
        </nav>
      )}
    </div>
  );
}
