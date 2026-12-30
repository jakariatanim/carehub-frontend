'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Contrast,
  FileText,
  History,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Pill,
  Settings,
  Shield,
  UserPlus,
  X,
} from 'lucide-react';
import { t } from '@/i18n';
import { apiFetch } from '@/lib/api';
import { useApp, type UserRole } from '@/lib/app-context';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { Disclaimer } from './disclaimer';

interface NavLinkItem {
  href: string;
  label: string;
  Icon: typeof Home;
  badge?: number;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    authReady,
    lang,
    largeText,
    highContrast,
    unreadCount,
    clearSession,
    toggleLang,
    toggleLarge,
    toggleContrast,
    refreshUnreadCount,
  } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);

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
              { href: '/', label: lang === 'bn' ? 'হোম' : 'Home', Icon: Home },
              { href: '/medicines', label: lang === 'bn' ? 'ওষুধ ও সাশ্রয়' : 'Medicines', Icon: Pill },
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
        ? [
            { href: '/caregiver/dashboard', label: t(lang, 'navDashboard'), Icon: Home },
            { href: '/settings', label: t(lang, 'navSettings'), Icon: Settings },
          ]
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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--navbar)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="flex shrink-0 items-center rounded-md bg-[var(--card)] px-2 py-1 border border-[var(--border)]"
            >
              <img src="/logo.svg" alt="CareHub" className="h-7 w-auto sm:h-8" />
            </Link>

            {/* Desktop horizontal role-aware navigation */}
            <nav aria-label="Primary Navigation" className="hidden items-center gap-1 xl:flex">
              {desktopNav.map(({ href, label, Icon, badge }) => {
                const active = isRouteActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`relative inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap transition ${
                      active
                        ? 'border border-[var(--primary)] bg-[var(--card)] font-bold text-[var(--primary)]'
                        : 'border border-transparent font-medium text-[var(--ink)] hover:bg-[var(--card)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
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
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Large font A+ toggle */}
            <button
              type="button"
              onClick={toggleLarge}
              aria-pressed={largeText}
              title={lang === 'bn' ? 'বড় ফন্ট চালু/বন্ধ' : 'Toggle large text'}
              className={`inline-flex min-h-[40px] min-w-[44px] items-center justify-center rounded-lg border px-2 text-sm font-semibold ${
                largeText
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)]'
              }`}
            >
              A+
            </button>

            {/* High contrast toggle */}
            <button
              type="button"
              onClick={toggleContrast}
              aria-pressed={highContrast}
              aria-label={lang === 'bn' ? 'হাই-কনট্রাস্ট চালু/বন্ধ' : 'Toggle high contrast'}
              title={lang === 'bn' ? 'হাই-কনট্রাস্ট চালু/বন্ধ' : 'Toggle high contrast'}
              className={`hidden min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border px-2 sm:inline-flex ${
                highContrast
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)]'
              }`}
            >
              <Contrast className="h-4 w-4" />
            </button>

            {/* Language toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex min-h-[40px] min-w-[66px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-2 text-xs font-semibold whitespace-nowrap text-[var(--ink)] sm:px-2.5 sm:text-sm"
            >
              {lang === 'bn' ? 'বাং | EN' : 'EN | বাং'}
            </button>

            {/* Desktop auth/user controls */}
            {authReady && !user && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Link
                  href="/login"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-3 text-sm font-semibold whitespace-nowrap text-[var(--ink)] hover:bg-[var(--navbar)]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{t(lang, 'login')}</span>
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-sm font-semibold whitespace-nowrap text-[var(--on-accent)] hover:opacity-95"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{t(lang, 'register')}</span>
                </Link>
              </div>
            )}

            {authReady && user && (
              <div className="hidden items-center gap-1.5 xl:flex">
                <Link
                  href="/settings"
                  className="inline-flex min-h-[40px] max-w-[160px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--primary)]"
                >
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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 xl:pb-8">
        {children}
      </main>

      <footer className="no-print border-t border-[var(--border)] bg-[var(--navbar)] pb-20 xl:pb-4">
        <div className="mx-auto max-w-7xl px-4 py-4">
          <Disclaimer variant="footer" />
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
                onClick={toggleContrast}
                className="flex min-h-[48px] items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] px-4 py-2 text-base font-medium text-[var(--ink)]"
              >
                <span className="flex items-center gap-2">
                  <Contrast className="h-5 w-5 text-[var(--primary)]" />
                  <span>{lang === 'bn' ? 'হাই-কনট্রাস্ট' : 'High Contrast'}</span>
                </span>
                <span className="text-sm font-bold text-[var(--primary)]">
                  {highContrast ? 'ON' : 'OFF'}
                </span>
              </button>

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
