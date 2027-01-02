'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, HelpCircle, MailCheck } from 'lucide-react';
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

interface SimpleMessageResponse {
  success: true;
  data: {
    messageBn: string;
    messageEn: string;
  };
}

function LoginFormContent() {
  const router = useRouter();
  const [nextPath, setNextPath] = useState<string | null>(null);
  const { user, authReady, lang, setSession } = useApp();
  const bn = lang === 'bn';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    setNextPath(safeNextPath(sp.get('next')));
  }, []);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot-email' | 'forgot-otp'>('login');
  const [resetEmail, setResetEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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
    setSuccessMsg(null);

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
        if (err.code === 'INVALID_CREDENTIALS') {
          setErrorMsg(
            bn
              ? 'মোবাইল নম্বর/ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে। অনুগ্রহ করে আবার যাচাই করুন।'
              : 'Incorrect phone/email or password. Please double-check and try again.',
          );
        } else {
          setErrorMsg(bn ? err.messageBn : err.messageEn);
        }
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

  async function handleSendOtp(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!resetEmail.trim()) {
      setErrorMsg(bn ? 'আপনার নিবন্ধিত ইমেইল দিন।' : 'Please enter your registered email.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<SimpleMessageResponse>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      setSuccessMsg(bn ? res.data.messageBn : res.data.messageEn);
      setMode('forgot-otp');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(bn ? err.messageBn : err.messageEn);
      } else {
        setErrorMsg(
          bn
            ? 'OTP পাঠানো যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'
            : 'Unable to send OTP. Check your connection and try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!/^\d{6}$/.test(otp.trim())) {
      setErrorMsg(bn ? '৬-সংখ্যার সঠিক OTP কোড দিন।' : 'Please enter the 6-digit OTP code.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg(
        bn
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'New password must be at least 6 characters.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<SimpleMessageResponse>('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail.trim(),
          otp: otp.trim(),
          newPassword,
        }),
      });
      setIdentifier(resetEmail.trim());
      setPassword('');
      setOtp('');
      setNewPassword('');
      setSuccessMsg(bn ? res.data.messageBn : res.data.messageEn);
      setMode('login');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(bn ? err.messageBn : err.messageEn);
      } else {
        setErrorMsg(
          bn
            ? 'পাসওয়ার্ড পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।'
            : 'Unable to reset password. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md py-4 sm:py-8">
      <section className="rounded-3xl border border-[var(--border-strong)] bg-[var(--card)] p-6 shadow-[0_20px_50px_-24px_rgba(11,18,32,0.18)] sm:p-8">
        <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="ch-font-display text-2xl font-bold leading-tight text-[var(--primary)] sm:text-[1.85rem]">
                  {mode === 'login'
                    ? bn
                      ? 'আপনার অ্যাকাউন্টে প্রবেশ করুন'
                      : 'Sign in to your account'
                    : mode === 'forgot-email'
                      ? bn
                        ? 'পাসওয়ার্ড রিসেট করুন'
                        : 'Reset your password'
                      : bn
                        ? 'OTP যাচাই করুন'
                        : 'Verify OTP code'}
                </h1>
                <p className="text-base leading-relaxed text-[var(--muted)]">
                  {mode === 'login'
                    ? bn
                      ? 'মোবাইল নম্বর বা ইমেইল এবং পাসওয়ার্ড দিয়ে লগইন করুন।'
                      : 'Enter your mobile number or email and password to sign in.'
                    : mode === 'forgot-email'
                      ? bn
                        ? 'আপনার নিবন্ধিত ইমেইল দিন—আমরা ৬-সংখ্যার একটি OTP কোড পাঠাবো।'
                        : 'Enter your registered email and we will send a 6-digit OTP code.'
                      : bn
                        ? `${resetEmail} ইমেইলে পাঠানো ৬-সংখ্যার OTP ও নতুন পাসওয়ার্ড দিন।`
                        : `Enter the 6-digit OTP sent to ${resetEmail} and your new password.`}
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-4 py-3 text-sm font-semibold text-[var(--danger)]"
                >
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="flex-1 leading-relaxed">{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMsg(null)}
                    aria-label={bn ? 'সতর্কবার্তা বন্ধ করুন' : 'Close alert'}
                    className="inline-flex min-h-[32px] min-w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-md text-base font-bold text-[var(--danger)] hover:bg-[var(--card)]/70"
                  >
                    ×
                  </button>
                </div>
              )}
              {successMsg && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-4 py-3 text-sm font-semibold text-[var(--safe)]"
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="flex-1 leading-relaxed">{successMsg}</span>
                  <button
                    type="button"
                    onClick={() => setSuccessMsg(null)}
                    aria-label={bn ? 'বার্তা বন্ধ করুন' : 'Close message'}
                    className="inline-flex min-h-[32px] min-w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-md text-base font-bold text-[var(--safe)] hover:bg-[var(--card)]/70"
                  >
                    ×
                  </button>
                </div>
              )}

              {mode === 'login' && (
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
                    placeholder={bn ? '01712345678 / email' : '01712345678 or email'}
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
                      placeholder={bn ? 'পাসওয়ার্ড লিখুন' : 'Enter password'}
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
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        if (identifier.includes('@')) setResetEmail(identifier.trim());
                        setMode('forgot-email');
                      }}
                      className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 text-left text-base font-semibold text-[var(--primary)] underline underline-offset-4 transition-colors hover:text-[var(--accent)] sm:text-sm"
                    >
                      <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {bn
                          ? 'পাসওয়ার্ড ভুলে গেছেন? ইমেইল OTP নিন'
                          : 'Forgot password? Reset via Email OTP'}
                      </span>
                    </button>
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
              )}

              {mode === 'forgot-email' && (
              <form onSubmit={handleSendOtp} className="space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="reset-email"
                    className="block text-sm font-semibold text-[var(--ink)]"
                  >
                    {bn ? 'নিবন্ধিত ইমেইল' : 'Registered Email'}
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    placeholder="example@email.com"
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                    className="min-h-[50px] w-full rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-4 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="group inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <MailCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    {submitting
                      ? bn
                        ? 'OTP পাঠানো হচ্ছে...'
                        : 'Sending OTP...'
                      : bn
                        ? 'ইমেইলে OTP পাঠান'
                        : 'Send OTP to Email'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setMode('login');
                  }}
                  className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--navbar)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{bn ? 'লগইনে ফিরে যান' : 'Back to Login'}</span>
                </button>
              </form>
              )}

              {mode === 'forgot-otp' && (
              <form onSubmit={handleResetPassword} className="space-y-5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="reset-otp"
                    className="block text-sm font-semibold text-[var(--ink)]"
                  >
                    {bn ? '৬-সংখ্যার OTP কোড' : '6-digit OTP code'}
                  </label>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                    className="min-h-[50px] w-full rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-4 py-2.5 text-center text-xl font-bold tracking-[0.35em] text-[var(--ink)] placeholder:tracking-normal placeholder:text-[var(--muted)]/60 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="new-password"
                    className="block text-sm font-semibold text-[var(--ink)]"
                  >
                    {bn ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'New Password (min 6 characters)'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder={bn ? 'নতুন নিরাপদ পাসওয়ার্ড দিন' : 'Choose a new password'}
                      autoComplete="new-password"
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      className="min-h-[50px] min-w-0 flex-1 rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-4 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="inline-flex min-h-[50px] min-w-[50px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    >
                      {showNewPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="group inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? bn
                        ? 'আপডেট হচ্ছে...'
                        : 'Updating...'
                      : bn
                        ? 'পাসওয়ার্ড পরিবর্তন করুন'
                        : 'Reset Password'}
                  </span>
                  {!submitting && (
                    <ArrowRight
                      className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  )}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-base sm:text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setMode('forgot-email');
                    }}
                    className="inline-flex min-h-[48px] cursor-pointer items-center font-semibold text-[var(--primary)] underline underline-offset-4 hover:text-[var(--accent)]"
                  >
                    {bn ? 'আবার OTP পাঠান' : 'Resend OTP'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setMode('login');
                    }}
                    className="inline-flex min-h-[48px] cursor-pointer items-center font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
                  >
                    {bn ? 'লগইনে ফিরে যান' : 'Back to Login'}
                  </button>
                </div>
              </form>
              )}

              <div className="border-t border-[var(--border)] pt-3 text-center text-sm text-[var(--muted)] sm:text-base">
                {bn ? 'অ্যাকাউন্ট নেই?' : "Don't have an account?"}{' '}
                <Link
                  href="/register"
                  className="inline-flex min-h-[48px] items-center px-1 font-bold text-[var(--primary)] underline underline-offset-4 transition-colors hover:text-[var(--accent)]"
                >
                  {bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
                </Link>
              </div>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return <LoginFormContent />;
}
