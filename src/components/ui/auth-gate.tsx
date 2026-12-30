'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Lock, ShieldAlert } from 'lucide-react';
import { roleHomePath, useApp, type UserRole } from '@/lib/app-context';
import { Card } from './card';
import { Button } from './button';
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
          <Link href="/login">
            <Button variant="accent">{lang === 'bn' ? 'লগইন করুন' : 'Login'}</Button>
          </Link>
          <Link href="/register">
            <Button variant="secondary">
              {lang === 'bn' ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
            </Button>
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
          <Link href={home}>
            <Button variant="primary">
              {lang === 'bn' ? 'আমার ড্যাশবোর্ডে যান' : 'Go to my dashboard'}
            </Button>
          </Link>
          <Link href="/settings">
            <Button variant="secondary">{lang === 'bn' ? 'সেটিংস' : 'Settings'}</Button>
          </Link>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
