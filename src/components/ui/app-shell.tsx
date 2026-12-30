'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, CalendarClock, History, Home, LayoutGrid, Menu, Pill, Shield } from 'lucide-react';
import { t, type Lang } from '@/i18n';
import { Disclaimer } from './disclaimer';

type Role = 'PATIENT' | 'CAREGIVER' | 'ADMIN';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [lang, setLang] = useState<Lang>('bn');
  const [largeText, setLargeText] = useState(false);

  useEffect(() => {
    const savedLang = window.localStorage.getItem('carehub_lang');
    if (savedLang === 'bn' || savedLang === 'en') setLang(savedLang);
    const savedLarge = window.localStorage.getItem('carehub_large') === 'true';
    setLargeText(savedLarge);
    document.documentElement.dataset.large = String(savedLarge);
  }, []);

  const toggleLang = () => {
    const next: Lang = lang === 'bn' ? 'en' : 'bn';
    setLang(next);
    window.localStorage.setItem('carehub_lang', next);
  };

  const toggleLarge = () => {
    const next = !largeText;
    setLargeText(next);
    window.localStorage.setItem('carehub_large', String(next));
    document.documentElement.dataset.large = String(next);
  };

  const role: Role = pathname.startsWith('/admin')
    ? 'ADMIN'
    : pathname.startsWith('/caregiver')
      ? 'CAREGIVER'
      : 'PATIENT';

  const navItems =
    role === 'ADMIN'
      ? [
          { href: '/admin', label: t(lang, 'navAdmin'), Icon: Shield },
          { href: '/admin/catalog', label: t(lang, 'navCatalog'), Icon: LayoutGrid },
          { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell },
          { href: '/settings', label: t(lang, 'navMore'), Icon: Menu },
        ]
      : role === 'CAREGIVER'
        ? [
            { href: '/caregiver/dashboard', label: t(lang, 'navDashboard'), Icon: Home },
            { href: '/notifications', label: t(lang, 'navAlerts'), Icon: Bell },
            { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
            { href: '/settings', label: t(lang, 'navMore'), Icon: Menu },
          ]
        : [
            { href: '/patient/today', label: t(lang, 'navToday'), Icon: CalendarClock },
            { href: '/patient/history', label: t(lang, 'navHistory'), Icon: History },
            { href: '/medicines', label: t(lang, 'navMedicines'), Icon: Pill },
            { href: '/settings', label: t(lang, 'navMore'), Icon: Menu },
          ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--navbar)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/" className="flex items-center gap-2 rounded-md bg-[var(--card)] px-2 py-1">
            <img src="/logo.svg" alt="CareHub" className="h-8 w-auto" />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLarge}
              aria-pressed={largeText}
              className="inline-flex min-h-[40px] min-w-[48px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--ink)]"
            >
              A+
            </button>
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex min-h-[40px] min-w-[68px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-3 text-sm font-semibold text-[var(--ink)]"
            >
              {lang === 'bn' ? 'বাং | EN' : 'EN | বাং'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:pb-8">
        {children}
      </main>

      <footer className="no-print border-t border-[var(--border)] bg-[var(--navbar)] pb-20 md:pb-4">
        <div className="mx-auto max-w-6xl px-4 py-4">
          <Disclaimer variant="footer" />
        </div>
      </footer>

      <nav
        aria-label="Bottom Navigation"
        className="no-print fixed right-0 bottom-0 left-0 z-30 h-16 border-t border-[var(--border)] bg-[var(--navbar)] md:hidden"
      >
        <div className="grid h-full grid-cols-4">
          {navItems.map(({ href, label, Icon }) => {
            const active = pathname === href || (href !== '/' && pathname.startsWith(href + '/'));
            return (
              <Link
                key={href}
                href={href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active ? 'text-[var(--primary)] font-bold' : 'text-[var(--muted)]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
