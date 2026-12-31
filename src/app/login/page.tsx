'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { HelpCircle } from 'lucide-react';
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
  const [showForgotHelp, setShowForgotHelp] = useState(false);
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
    <div className="mx-auto w-full max-w-[480px] py-4 sm:py-8">
      <section className="space-y-6 rounded-3xl bg-[var(--card)] p-6 shadow-[0_12px_36px_rgba(15,23,42,0.07)] sm:p-8">
        <div className="space-y-2 text-center sm:text-left">
          <h1 className="text-[28px] leading-tight font-bold text-[var(--primary)] sm:text-[30px]">
            {bn ? 'আপনার অ্যাকাউন্টে প্রবেশ করুন' : 'Sign in to your account'}
          </h1>
          <p className="text-[17px] leading-relaxed text-[var(--muted)]">
            {bn
              ? 'মোবাইল নম্বর এবং পাসওয়ার্ড দিয়ে নিচে লগইন করুন।'
              : 'Enter your mobile number and password below to log in.'}
          </p>
        </div>

        {errorMsg && (
          <Toast tone="danger" message={errorMsg} onClose={() => setErrorMsg(null)} />
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label
              htmlFor="identifier"
              className="block text-[18px] font-semibold text-[var(--ink)]"
            >
              {bn ? 'মোবাইল নম্বর (অথবা ইমেইল)' : 'Mobile number (or Email)'}
            </label>
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              className="min-h-[56px] w-full rounded-2xl border border-[var(--input-border)] bg-[var(--card)] px-4 py-3 text-[18px] text-[var(--ink)] outline-none transition-colors focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--tint-indigo)]"
            />
            <p className="text-[16px] font-medium text-[var(--muted)]">
              {bn ? 'উদাহরণ: 01712345678' : 'Example: 01712345678'}
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="password"
              className="block text-[18px] font-semibold text-[var(--ink)]"
            >
              {bn ? 'পাসওয়ার্ড' : 'Password'}
            </label>
            <div className="flex gap-2">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="min-h-[56px] min-w-0 flex-1 rounded-2xl border border-[var(--input-border)] bg-[var(--card)] px-4 py-3 text-[18px] text-[var(--ink)] outline-none transition-colors focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--tint-indigo)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
                className="inline-flex min-h-[56px] min-w-[88px] shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-[var(--canvas)] px-4 text-[17px] font-bold text-[var(--ink)] transition-colors hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
              >
                {showPassword ? (bn ? 'লুকান' : 'Hide') : bn ? 'দেখুন' : 'Show'}
              </button>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowForgotHelp((v) => !v)}
                aria-expanded={showForgotHelp}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-left text-[16px] font-semibold text-[var(--primary)] underline underline-offset-4 transition-colors duration-200 hover:text-[var(--accent)]"
              >
                <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {bn
                    ? 'পাসওয়ার্ড ভুলে গেছেন? এখানে সাহায্য নিন'
                    : 'Forgot your password? Get help here'}
                </span>
              </button>

              {showForgotHelp && (
                <div className="mt-2 rounded-2xl bg-[var(--tint-amber)] p-4 text-[16px] leading-relaxed font-medium text-[var(--ink)]">
                  {bn
                    ? 'নিরাপত্তার জন্য এখন নিজে নিজে পাসওয়ার্ড রিসেট করা যায় না। অনুগ্রহ করে আপনার পরিবারের কেয়ারগিভার অথবা CareHub অ্যাডমিনের সাথে যোগাযোগ করুন—তারা আপনাকে একটি নতুন অস্থায়ী পাসওয়ার্ড দেবেন। লগইন করার পর আপনি নিজের পছন্দমতো নতুন পাসওয়ার্ড দিতে পারবেন।'
                    : 'Self-service password reset is not available right now. Please contact your family caregiver or a CareHub admin so they can set a temporary password for you. After logging in, you can choose your own new password.'}
                </div>
              )}
            </div>
          </div>

          <Button
            type="submit"
            variant="accent"
            className="min-h-[56px] w-full rounded-full text-[18px] font-bold shadow-sm transition-opacity hover:opacity-90"
            disabled={submitting}
          >
            {submitting
              ? bn
                ? 'যাচাই হচ্ছে...'
                : 'Signing in...'
              : bn
                ? 'লগইন করুন'
                : 'Login'}
          </Button>
        </form>

        <div className="space-y-3 border-t border-[var(--border)] pt-6 text-center">
          <p className="text-[17px] font-medium text-[var(--muted)]">
            {bn ? 'আপনার কি এখনো অ্যাকাউন্ট নেই?' : "Don't have an account yet?"}
          </p>
          <Link
            href="/register"
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[var(--tint-indigo)] px-4 text-[17px] font-bold text-[var(--primary)] transition-colors hover:bg-[var(--canvas)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
          >
            {bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create New Account'}
          </Link>
        </div>
      </section>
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
