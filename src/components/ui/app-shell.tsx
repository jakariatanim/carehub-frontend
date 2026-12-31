'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ALargeSmall,
  ArrowUp,
  Bell,
  CalendarClock,
  FileText,
  History,
  Home,
  LayoutGrid,
  ListChecks,
  LogIn,
  LogOut,
  Menu,
  Minus,
  Pill,
  Plus,
  Settings,
  Shield,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { t } from '@/i18n';
import { apiFetch } from '@/lib/api';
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
  const router = useRouter();
  const {
    user,
    authReady,
    lang,
    fontScale,
    unreadCount,
    clearSession,
    toggleLang,
    setFontScale,
    increaseFont,
    decreaseFont,
    refreshUnreadCount,
  } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
      setIsScrolled(window.scrollY > 16);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  // Keep header alert badge live when authenticated and password reset is not pending
  useLiveEvents(Boolean(user && !user.mustChangePassword), (ev) => {
    if (ev.event === 'alerts_updated' || ev.event === 'poll_tick') {
      void refreshUnreadCount();
    }
  });

  const handleLogout = async () => {
    setMoreOpen(false);
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // clear local session regardless
    }
    clearSession();
    router.push('/login');
  };

  const role: UserRole | null = user?.role ?? null;

  const desktopNav: NavLinkItem[] =
    role === 'ADMIN'
      ? [
          { href: '/admin', label: t(lang, 'navAdmin'), Icon: Shield },
          { href: '/admin/catalog', label: t(lang, 'navCatalog'), Icon: LayoutGrid },
          { href: '/medicines', label: lang === 'bn' ? 'ওষুধ' : 'Medicines', Icon: Pill },
          { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
          { href: '/settings', label: t(lang, 'navSettings'), Icon: Settings },
        ]
      : role === 'CAREGIVER'
        ? [
            { href: '/caregiver/dashboard', label: t(lang, 'navDashboard'), Icon: Home },
            { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
            { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
            { href: '/settings', label: t(lang, 'navSettings'), Icon: Settings },
          ]
        : role === 'PATIENT'
          ? [
              { href: '/patient/today', label: t(lang, 'navToday'), Icon: CalendarClock },
              { href: '/patient/prescriptions', label: t(lang, 'navPrescriptions'), Icon: FileText },
              { href: '/patient/history', label: t(lang, 'navHistory'), Icon: History },
              { href: '/patient/summary-card', label: t(lang, 'navSummaryCard'), Icon: FileText },
              { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
              { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
            ]
          : [
              { href: '/#features', label: lang === 'bn' ? 'মূল সুবিধা' : 'Features', Icon: Sparkles },
              { href: '/#caregiver', label: lang === 'bn' ? 'কেয়ারগিভার' : 'Caregiver', Icon: ListChecks },
              { href: '/#how-it-works', label: lang === 'bn' ? 'কীভাবে কাজ করে' : 'How It Works', Icon: ListChecks },
              { href: '/#privacy', label: lang === 'bn' ? 'নিরাপত্তা' : 'Privacy', Icon: Shield },
            ];

  const mobileNav: NavLinkItem[] =
    role === 'ADMIN'
      ? [
          { href: '/admin', label: t(lang, 'navAdmin'), Icon: Shield },
          { href: '/admin/catalog', label: t(lang, 'navCatalog'), Icon: LayoutGrid },
          { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
        ]
      : role === 'CAREGIVER'
        ? [
            { href: '/caregiver/dashboard', label: t(lang, 'navDashboard'), Icon: Home },
            { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
            { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
          ]
        : role === 'PATIENT'
          ? [
              { href: '/patient/today', label: t(lang, 'navToday'), Icon: CalendarClock },
              { href: '/patient/history', label: t(lang, 'navHistory'), Icon: History },
              { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
            ]
          : [
              { href: '/', label: lang === 'bn' ? 'হোম' : 'Home', Icon: Home },
              { href: '/medicines', label: lang === 'bn' ? 'ওষুধ' : 'Medicines', Icon: Pill },
              { href: '/login', label: t(lang, 'login'), Icon: LogIn },
              { href: '/register', label: t(lang, 'register'), Icon: UserPlus },
            ];

  const moreMenuItems: NavLinkItem[] =
    role === 'PATIENT'
      ? [
          { href: '/patient/prescriptions', label: t(lang, 'navPrescriptions'), Icon: FileText },
          { href: '/patient/summary-card', label: t(lang, 'navSummaryCard'), Icon: FileText },
          { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell, badge: unreadCount },
          { href: '/settings', label: t(lang, 'navSettings'), Icon: Settings },
        ]
      : role === 'CAREGIVER'
        ? [{ href: '/settings', label: t(lang, 'navSettings'), Icon: Settings }]
        : [
            { href: '/medicines', label: lang === 'bn' ? 'ওষুধ' : 'Medicines', Icon: Pill },
            { href: '/settings', label: t(lang, 'navSettings'), Icon: Settings },
          ];

  const isRouteActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(href + '/');
  };

  const roleLabel =
    role === 'ADMIN'
      ? lang === 'bn'
        ? 'অ্যাডমিন'
        : 'Admin'
      : role === 'CAREGIVER'
        ? lang === 'bn'
          ? 'কেয়ারগিভার'
          : 'Caregiver'
        : role === 'PATIENT'
          ? lang === 'bn'
            ? 'রোগী'
            : 'Patient'
          : '';

  const isLandingPage = pathname === '/' && (!authReady || !user);

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={`no-print sticky top-0 z-30 transition-all duration-300 ${
          isScrolled
            ? 'border-b border-[var(--border)]/50 bg-[var(--navbar)]/75 backdrop-blur-xl'
            : 'border-b border-transparent bg-[var(--navbar)]'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-3 sm:px-5">
          {/* Left: Logo */}
          <Link
            href="/"
            className="flex shrink-0 items-center py-1 transition-opacity duration-200 hover:opacity-80"
          >
            <img src="/logo.png" alt="CareHub" className="h-7 w-auto object-contain sm:h-8" />
          </Link>

          {/* Center: Clean text-only nav links on desktop (logged-out); icons only for logged-in role nav */}
          <nav aria-label="Primary Navigation" className="hidden items-center gap-1 xl:flex">
            {desktopNav.map(({ href, label, Icon, badge }) => {
              const active = !href.includes('#') && isRouteActive(href);
              const showIcon = Boolean(role);
              return (
                <Link
                  key={href}
                  href={href}
                  data-active={active ? 'true' : 'false'}
                  className={`ch-nav-link inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors duration-200 ${
                    active
                      ? 'font-bold text-[var(--primary)]'
                      : 'font-medium text-[var(--ink)] hover:text-[var(--primary)]'
                  }`}
                >
                  {showIcon && <Icon className="h-4 w-4 shrink-0" />}
                  <span>{label}</span>
                  {badge !== undefined && badge > 0 && (
                    <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--danger)] px-1.5 text-xs font-bold text-white">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Quiet utilities + divider + ghost Login (with icon) + solid Emerald Register (with icon) */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {/* Subtle 3-level Font Size control: [ − | ALargeSmall | + ] */}
            <div
              role="group"
              aria-label={lang === 'bn' ? 'ফন্টের সাইজ' : 'Font size'}
              className="inline-flex h-9 items-center overflow-hidden rounded-full border border-[var(--border)]/70 bg-[var(--card)]/80"
            >
              <button
                type="button"
                onClick={decreaseFont}
                disabled={fontScale === 0}
                aria-label={lang === 'bn' ? 'ফন্ট ছোট করুন' : 'Decrease font size'}
                title={lang === 'bn' ? 'ফন্ট ছোট করুন' : 'Decrease font size'}
                className="inline-flex h-full w-8 cursor-pointer items-center justify-center text-[var(--ink)] transition-colors duration-200 hover:bg-[var(--canvas)] hover:text-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-35"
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
                className={`inline-flex h-full min-w-[34px] cursor-pointer flex-col items-center justify-center border-x border-[var(--border)]/45 px-1.5 leading-none transition-colors duration-200 hover:bg-[var(--canvas)] ${
                  fontScale > 0 ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                }`}
              >
                <ALargeSmall className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="mt-0.5 flex items-center gap-0.5" aria-hidden="true">
                  {[0, 1, 2].map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-1 rounded-full transition-all duration-200 ${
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
                className="inline-flex h-full w-8 cursor-pointer items-center justify-center text-[var(--ink)] transition-colors duration-200 hover:bg-[var(--canvas)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Clean borderless Language toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap text-[var(--ink)] transition-colors duration-200 hover:bg-[var(--card)] hover:text-[var(--primary)] sm:text-sm"
            >
              {lang === 'bn' ? 'বাং | EN' : 'EN | বাং'}
            </button>

            {/* Desktop auth/user controls */}
            {authReady && !user && (
              <div className="hidden items-center gap-2 xl:flex">
                <span aria-hidden="true" className="h-5 w-px bg-[var(--border)]/70" />
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold whitespace-nowrap text-[var(--on-accent)] transition-all duration-200 hover:-translate-y-0.5 hover:opacity-90 active:translate-y-0"
                >
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>{t(lang, 'login')}</span>
                </Link>
              </div>
            )}

            {authReady && user && (
              <div className="hidden items-center gap-1.5 xl:flex">
                <Link
                  href="/settings"
                  title={t(lang, 'navSettings')}
                  className="inline-flex min-h-[40px] max-w-[230px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--primary)]"
                >
                  <Settings className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                  <span className="truncate">{user.name}</span>
                  <span className="shrink-0 rounded bg-[var(--navbar)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--primary)] border border-[var(--border)]">
                    {roleLabel}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  aria-label={t(lang, 'logout')}
                  title={t(lang, 'logout')}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-2 text-[var(--danger)] hover:bg-[var(--navbar)]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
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
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[var(--accent)] px-3 text-sm font-semibold text-[var(--on-accent)]"
            >
              {lang === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Change Password'}
            </Link>
          </div>
        </div>
      )}

      <main
        className={
          isLandingPage
            ? 'w-full flex-1 pb-16 xl:pb-0'
            : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 xl:pb-8'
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
                  চিকিৎসকের পরামর্শ ছাড়া ওষুধ শুরু, পরিবর্তন বা বন্ধ করবেন না; জরুরি অবস্থায়
                  নিকটস্থ হাসপাতালে যোগাযোগ করুন।
                </>
              ) : (
                <>
                  <strong className="font-semibold text-white">
                    CareHub is not a doctor, pharmacy, or substitute for medical care.
                  </strong>{' '}
                  Medicine prices, generic alternatives, and interaction details are for general
                  awareness only. Never start, change, or stop any medicine without consulting a
                  doctor; in an emergency, contact the nearest hospital.
                </>
              )}
            </p>
          </div>
        </div>

        {/* Main Centered 3-Column Block (Hugged to content so left & right space are equal) */}
        <div className="mx-auto flex max-w-7xl justify-center px-4 py-10 sm:px-6 sm:py-12">
          <div className="grid w-full max-w-4xl grid-cols-1 gap-8 md:w-auto md:max-w-none md:grid-cols-[auto_auto_auto] md:items-center md:gap-0">
            {/* Column 1: CareHub Brand (clean logo, no box/border) & Compact Tagline */}
            <div className="space-y-3 md:pr-12 lg:pr-16">
              <Link
                href="/"
                className="inline-flex w-fit items-center transition-opacity duration-200 hover:opacity-85"
              >
                <img src="/logo.png" alt="CareHub" className="h-8 w-auto object-contain" />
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
              <ul className="space-y-3 whitespace-nowrap text-[0.95rem] font-medium text-[var(--muted)]">
                <li>
                  <Link
                    href="/"
                    className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                  >
                    {lang === 'bn' ? 'হোম' : 'Home'}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#features"
                    className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                  >
                    {lang === 'bn' ? 'মূল সুবিধা' : 'Core Features'}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#roles"
                    className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                  >
                    {lang === 'bn' ? 'রোগী ও কেয়ারগিভার' : 'Patient & Caregiver'}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#how-it-works"
                    className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                  >
                    {lang === 'bn' ? 'কীভাবে কাজ করে' : 'How It Works'}
                  </Link>
                </li>
              </ul>
            </nav>

            {/* Column 3: Safety, Medicines & Account Links */}
            <nav
              aria-label={lang === 'bn' ? 'অন্যান্য লিংকসমূহ' : 'More links'}
              className="md:border-l md:border-[var(--border)]/60 md:pl-12 lg:pl-16"
            >
              <ul className="space-y-3 whitespace-nowrap text-[0.95rem] font-medium text-[var(--muted)]">
                <li>
                  <Link
                    href="/#privacy"
                    className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                  >
                    {lang === 'bn' ? 'তথ্য সুরক্ষা ও গোপনীয়তা' : 'Privacy & Data Safety'}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/medicines"
                    className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                  >
                    {lang === 'bn' ? 'ওষুধ ও সাশ্রয়ী বিকল্প' : 'Medicines & Alternatives'}
                  </Link>
                </li>
                {user ? (
                  <>
                    <li>
                      <Link
                        href={roleHomePath(user.role)}
                        className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                      >
                        {lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/settings"
                        className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                      >
                        {lang === 'bn' ? 'সেটিংস' : 'Settings'}
                      </Link>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <Link
                        href="/login"
                        className="block py-0.5 transition-colors hover:text-[var(--primary)]"
                      >
                        {t(lang, 'login')}
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/register"
                        className="block py-0.5 font-bold text-[var(--accent)] transition-opacity hover:opacity-80"
                      >
                        {t(lang, 'register')}
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </nav>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="border-t border-[var(--border)] bg-[var(--navbar)] pb-20 xl:pb-0">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 text-xs font-medium text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>
              {lang === 'bn'
                ? '© ২০২৬ CareHub। সর্বস্বত্ব সংরক্ষিত'
                : '© 2026 CareHub. All rights reserved'}
            </span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex cursor-pointer items-center gap-1.5 self-start font-semibold text-[var(--ink)] transition-colors hover:text-[var(--primary)] sm:self-auto"
            >
              <span>{lang === 'bn' ? 'উপরে ফিরুন' : 'Back to top'}</span>
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile & Tablet bottom navigation (4 items per role) */}
      <nav
        aria-label="Bottom Navigation"
        className="no-print fixed right-0 bottom-0 left-0 z-30 h-16 border-t border-[var(--border)] bg-[var(--navbar)] xl:hidden"
      >
        <div className="grid h-full grid-cols-4">
          {mobileNav.map(({ href, label, Icon, badge }) => {
            const active = isRouteActive(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMoreOpen(false)}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-xs ${
                  active ? 'font-bold text-[var(--primary)]' : 'font-medium text-[var(--muted)]'
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" />
                  {badge !== undefined && badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold text-white">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate px-1">{label}</span>
              </Link>
            );
          })}

          {role && (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-xs ${
                moreOpen ? 'font-bold text-[var(--primary)]' : 'font-medium text-[var(--muted)]'
              }`}
            >
              <Menu className="h-5 w-5" />
              <span>{t(lang, 'navMore')}</span>
            </button>
          )}
        </div>
      </nav>

      {/* Slide-up "More" menu drawer for mobile & tablet logged-in users */}
      {moreOpen && role && (
        <div
          className="no-print fixed inset-0 z-40 flex items-end bg-black/40 xl:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-[var(--border)] bg-[var(--card)] p-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-[var(--ink)]">{user?.name}</p>
                <p className="text-xs text-[var(--muted)]">{roleLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {moreMenuItems.map(({ href, label, Icon, badge }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMoreOpen(false)}
                  className="flex min-h-[48px] items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] px-4 py-2 text-base font-medium text-[var(--ink)]"
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-5 w-5 text-[var(--primary)]" />
                    <span>{label}</span>
                  </span>
                  {badge !== undefined && badge > 0 && (
                    <span className="rounded-full bg-[var(--danger)] px-2 py-0.5 text-xs font-bold text-white">
                      {badge}
                    </span>
                  )}
                </Link>
              ))}

              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex min-h-[48px] items-center gap-2 rounded-lg border border-[var(--danger)] bg-[var(--card)] px-4 py-2 text-base font-semibold text-[var(--danger)]"
              >
                <LogOut className="h-5 w-5" />
                <span>{t(lang, 'logout')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
