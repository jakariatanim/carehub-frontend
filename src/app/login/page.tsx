'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Check, Eye, EyeOff, HelpCircle, ShieldCheck } from 'lucide-react';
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

  const trustLines = bn
    ? [
        'বিজ্ঞাপনমুক্ত ও শতভাগ ফ্রি',
        'স্বাস্থ্যতথ্য অ্যাডমিনের কাছেও তালাবদ্ধ',
        'রোগী ও কেয়ারগিভার — দুজনের জন্যই সহজ',
      ]
    : [
        'Ad-free and 100% free to use',
        'Health records locked even from admins',
        'Simple for both patients and caregivers',
      ];

  return (
    <div className="mx-auto w-full max-w-5xl py-2 sm:py-6">
      <div className="overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--card)] shadow-[0_20px_50px_-24px_rgba(11,18,32,0.18)]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Brand Panel (Desktop) — Calm Emerald echoing Closing CTA */}
          <aside className="relative hidden flex-col justify-center gap-8 overflow-hidden bg-[var(--accent)] p-8 text-white lg:col-span-5 lg:flex lg:p-10">
            <div
              aria-hidden="true"
              className="ch-ambient-drift pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full blur-3xl"
              style={{ background: 'color-mix(in srgb, white 18%, transparent)' }}
            />
            <div className="relative z-10 space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{bn ? 'CareHub · নিরাপদ প্রবেশ' : 'CareHub · Secure Sign In'}</span>
              </span>
              <h2 className="ch-font-display text-2xl font-bold leading-snug text-white xl:text-[1.75rem]">
                {bn
                  ? 'পরিবারের প্রতিদিনের ওষুধ, এক জায়গায়'
                  : 'Your family’s daily medicines, together'}
              </h2>
              <p className="text-sm leading-relaxed text-white/90">
                {bn
                  ? 'সময়মতো ডোজ ট্র্যাক করুন, ইন্টারঅ্যাকশন সতর্কতা জানুন ও দূর থেকেও বাবা-মায়ের যত্নে পাশে থাকুন।'
                  : 'Track doses on time, spot interaction risks early, and stay close to your parents’ care from afar.'}
              </p>
            </div>

            <ul className="relative z-10 space-y-3 border-t border-white/20 pt-6 text-sm font-medium text-white/95">
              {trustLines.map((line) => (
                <li key={line} className="flex items-start gap-2.5 leading-[1.45]">
                  <Check
                    className="mt-[3px] h-4 w-4 shrink-0 stroke-[2.75] text-white"
                    aria-hidden="true"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </aside>

          {/* Right Form Panel */}
          <section className="flex flex-col justify-center bg-[var(--card)] p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="mx-auto w-full max-w-md space-y-6">
              <div className="space-y-1.5">
                <h1 className="ch-font-display text-2xl font-bold leading-tight text-[var(--primary)] sm:text-[1.85rem]">
                  {bn ? 'আপনার অ্যাকাউন্টে প্রবেশ করুন' : 'Sign in to your account'}
                </h1>
                <p className="text-base leading-relaxed text-[var(--muted)]">
                  {bn
                    ? 'মোবাইল নম্বর বা ইমেইল এবং পাসওয়ার্ড দিয়ে লগইন করুন।'
                    : 'Enter your mobile number or email and password to sign in.'}
                </p>
              </div>

              {errorMsg && (
                <Toast tone="danger" message={errorMsg} onClose={() => setErrorMsg(null)} />
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="identifier"
                    className="block text-sm font-semibold text-[var(--ink)]"
                  >
                    {bn ? 'মোবাইল নম্বর বা ইমেইল' : 'Mobile number or Email'}
                  </label>
                  <input
                    id="identifier"
                    type="text"
                    placeholder={bn ? '017XXXXXXXX অথবা email@example.com' : '017XXXXXXXX or email@example.com'}
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                    className="min-h-[50px] w-full rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-4 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="password"
                    className="block text-sm font-semibold text-[var(--ink)]"
                  >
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
                      className="min-h-[50px] min-w-0 flex-1 rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-4 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="inline-flex min-h-[50px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-3.5 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline">
                        {showPassword ? (bn ? 'লুকান' : 'Hide') : bn ? 'দেখুন' : 'Show'}
                      </span>
                    </button>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowForgotHelp((v) => !v)}
                      aria-expanded={showForgotHelp}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 text-left text-sm font-semibold text-[var(--primary)] underline underline-offset-4 transition-colors hover:text-[var(--accent)]"
                    >
                      <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {bn
                          ? 'পাসওয়ার্ড ভুলে গেছেন? সাহায্য নিন'
                          : 'Forgot password? Get help'}
                      </span>
                    </button>

                    {showForgotHelp && (
                      <div className="mt-2 rounded-xl border border-[var(--solid-amber)]/35 bg-[var(--tint-amber)] p-3.5 text-sm leading-relaxed text-[var(--ink)]">
                        {bn
                          ? 'নিরাপত্তার জন্য এখন নিজে নিজে পাসওয়ার্ড রিসেট করা যায় না। অনুগ্রহ করে আপনার পরিবারের কেয়ারগিভার অথবা CareHub অ্যাডমিনের সাথে যোগাযোগ করুন—তারা আপনাকে একটি নতুন অস্থায়ী পাসওয়ার্ড দেবেন। লগইন করার পর আপনি নিজের পছন্দমতো নতুন পাসওয়ার্ড দিতে পারবেন।'
                          : 'Self-service password reset is not available right now. Please contact your family caregiver or a CareHub admin so they can set a temporary password for you. After logging in, you can choose your own new password.'}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="group inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? bn
                        ? 'যাচাই হচ্ছে...'
                        : 'Signing in...'
                      : bn
                        ? 'লগইন করুন'
                        : 'Login'}
                  </span>
                  {!submitting && (
                    <ArrowRight
                      className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </form>

              <div className="border-t border-[var(--border)] pt-5 text-center text-sm text-[var(--muted)] sm:text-base">
                {bn ? 'অ্যাকাউন্ট নেই?' : "Don't have an account?"}{' '}
                <Link
                  href="/register"
                  className="font-bold text-[var(--primary)] underline underline-offset-4 transition-colors hover:text-[var(--accent)]"
                >
                  {bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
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
