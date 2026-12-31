'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock, ShieldAlert } from 'lucide-react';
import { roleHomePath, useApp, type UserRole } from '@/lib/app-context';
import { Card } from './card';
import { Skeleton } from './skeleton';

interface AuthGateProps {
  allowedRoles?: UserRole[];
  title?: string;
  description?: string;
  children: ReactNode;
}

export function AuthGate({
  allowedRoles,
  title,
  description,
  children,
}: AuthGateProps) {
  const { user, authReady, lang } = useApp();
  const pathname = usePathname();
  const loginHref =
    pathname && pathname.startsWith('/') && !pathname.startsWith('//') && pathname !== '/login'
      ? `/login?next=${encodeURIComponent(pathname)}`
      : '/login';

  if (!authReady) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <Card className="mx-auto max-w-xl space-y-4 p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--navbar)] text-[var(--primary)]">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[var(--ink)]">
              {title || (lang === 'bn' ? 'এই পেজটি দেখতে লগইন করুন' : 'Please sign in to continue')}
            </h1>
            <p className="text-base text-[var(--muted)]">
              {description ||
                (lang === 'bn'
                  ? 'আপনার ও পরিবারের স্বাস্থ্যতথ্যের নিরাপত্তার জন্য লগইন করা বাধ্যতামূলক।'
                  : 'Signing in is required to protect your and your family’s health data.')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={loginHref}
            className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-[var(--accent)] px-5 py-2.5 text-base font-semibold text-[var(--on-accent)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
          >
            {lang === 'bn' ? 'লগইন করুন' : 'Login'}
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-5 py-2.5 text-base font-medium text-[var(--ink)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
          >
            {lang === 'bn' ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
          </Link>
        </div>
      </Card>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const home = roleHomePath(user.role);
    const roleName =
      user.role === 'ADMIN'
        ? lang === 'bn'
          ? 'অ্যাডমিন (ADMIN)'
          : 'ADMIN'
        : user.role === 'CAREGIVER'
          ? lang === 'bn'
            ? 'কেয়ারগিভার (CAREGIVER)'
            : 'CAREGIVER'
          : lang === 'bn'
            ? 'রোগী (PATIENT)'
            : 'PATIENT';

    return (
      <Card className="mx-auto max-w-xl space-y-4 p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--warn)] bg-[var(--navbar)] text-[var(--warn)]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[var(--ink)]">
              {lang === 'bn' ? 'এই পেজে প্রবেশের অনুমতি নেই' : 'Access not available for this role'}
            </h1>
            <p className="text-base text-[var(--muted)]">
              {lang === 'bn'
                ? `আপনি বর্তমানে ${roleName} হিসেবে লগইন আছেন। এই পেজটি অন্য ভূমিকার জন্য নির্ধারিত।`
                : `You are currently signed in as ${roleName}. This page belongs to another role.`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={home}
            className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-[var(--primary)] px-5 py-2.5 text-base font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--accent)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
          >
            {lang === 'bn' ? 'আমার ড্যাশবোর্ডে যান' : 'Go to my dashboard'}
          </Link>
          <Link
            href="/settings"
            className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-5 py-2.5 text-base font-medium text-[var(--ink)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
          >
            {lang === 'bn' ? 'সেটিংস' : 'Settings'}
          </Link>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
