'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { apiFetch, ApiError } from '@/lib/api';
import { roleHomePath, useApp, type AuthUser } from '@/lib/app-context';

interface LoginResponse {
  success: true;
  data: {
    token: string;
    user: AuthUser;
  };
}

function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  if (raw === '/login' || raw === '/register') return null;
  return raw;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));
  const { user, authReady, lang, setSession } = useApp();
  const bn = lang === 'bn';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && user) {
      router.replace(
        user.mustChangePassword ? '/settings' : (nextPath ?? roleHomePath(user.role)),
      );
    }
  }, [authReady, user, router, nextPath]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!identifier.trim() || !password) {
      setErrorMsg(
        bn
          ? 'মোবাইল নম্বর বা ইমেইল এবং পাসওয়ার্ড দিন।'
          : 'Please enter your phone/email and password.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<LoginResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });

      setSession(res.data.token, res.data.user);

      if (res.data.user.mustChangePassword) {
        router.push('/settings');
      } else {
        router.push(nextPath ?? roleHomePath(res.data.user.role));
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(bn ? err.messageBn : err.messageEn);
      } else {
        setErrorMsg(
          bn
            ? 'লগইন করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'
            : 'Unable to login. Check your internet connection and try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <Card className="space-y-5 p-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--primary)]">
            {bn ? 'লগইন' : 'Login'}
          </h1>
          <p className="text-base text-[var(--muted)]">
            {bn
              ? 'রোগী, কেয়ারগিভার বা অ্যাডমিন—আপনার মোবাইল নম্বর অথবা ইমেইল দিয়ে প্রবেশ করুন।'
              : 'Sign in as patient, caregiver, or admin using your phone number or email.'}
          </p>
        </div>

        {errorMsg && (
          <Toast tone="danger" message={errorMsg} onClose={() => setErrorMsg(null)} />
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="identifier"
            label={bn ? 'মোবাইল নম্বর বা ইমেইল' : 'Mobile number or Email'}
            placeholder={bn ? '017XXXXXXXX অথবা +88017...' : '017XXXXXXXX or email@example.com'}
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-medium text-[var(--ink)]">
              {bn ? 'পাসওয়ার্ড' : 'Password'}
            </label>
            <div className="flex gap-2">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder={bn ? 'আপনার পাসওয়ার্ড দিন' : 'Enter your password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="min-h-[48px] flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 py-2 text-base text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-lg border border-[var(--input-border)] bg-[var(--card)] text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--navbar)] hover:text-[var(--primary)] active:bg-[var(--canvas)]"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <Button type="submit" variant="accent" className="w-full" disabled={submitting}>
            {submitting
              ? bn
                ? 'যাচাই হচ্ছে...'
                : 'Signing in...'
              : bn
                ? 'লগইন করুন'
                : 'Login'}
          </Button>
        </form>

        <p className="text-center text-base text-[var(--muted)]">
          {bn ? 'অ্যাকাউন্ট নেই?' : "Don't have an account?"}{' '}
          <Link
            href="/register"
            className="font-semibold text-[var(--primary)] underline underline-offset-4 transition-colors hover:text-[var(--accent)]"
          >
            {bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-md p-6" />}>
      <LoginFormContent />
    </Suspense>
  );
}
