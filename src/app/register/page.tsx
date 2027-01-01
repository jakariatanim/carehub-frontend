'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Eye,
  EyeOff,
  UserCheck,
} from 'lucide-react';
import { Toast } from '@/components/ui/toast';
import { apiFetch, ApiError } from '@/lib/api';
import { roleHomePath, useApp, type AuthUser } from '@/lib/app-context';

interface RegisterResponse {
  success: true;
  data: {
    token: string;
    user: AuthUser;
  };
}

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedRole = searchParams.get('role')?.toUpperCase();
  const initialRole: 'PATIENT' | 'CAREGIVER' =
    requestedRole === 'CAREGIVER' ? 'CAREGIVER' : 'PATIENT';
  const { user, authReady, lang, setSession } = useApp();
  const bn = lang === 'bn';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'PATIENT' | 'CAREGIVER'>(initialRole);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (requestedRole === 'CAREGIVER' || requestedRole === 'PATIENT') {
      setRole(requestedRole);
    }
  }, [requestedRole]);

  useEffect(() => {
    if (authReady && user) {
      router.replace(user.mustChangePassword ? '/settings' : roleHomePath(user.role));
    }
  }, [authReady, user, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!consentAccepted) {
      setErrorMsg(
        bn
          ? 'অ্যাকাউন্ট খুলতে সচেতনতামূলক শর্তে সম্মতি দিন।'
          : 'Please accept the awareness consent checkbox to create an account.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<RegisterResponse>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          password,
          role,
          consentAccepted: true,
        }),
      });

      setSession(res.data.token, res.data.user);
      router.push(roleHomePath(res.data.user.role));
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(bn ? err.messageBn : err.messageEn);
      } else {
        setErrorMsg(
          bn ? 'নিবন্ধন সম্পন্ন হয়নি। আবার চেষ্টা করুন।' : 'Registration failed. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const isPatient = role === 'PATIENT';

  const panelContent = isPatient
    ? {
        bgClass: 'bg-[var(--accent)]',
        badge: bn ? 'Patient · রোগী' : 'Patient',
        title: bn
          ? 'বড় লেখায় সহজ ও নিশ্চিন্ত ওষুধের রুটিন'
          : 'Simple, large-text daily medicine routine',
        sub: bn
          ? 'প্রতিদিন নিজের ওষুধের তালিকা দেখে সহজেই “খেয়েছি” চাপুন ও সব রেকর্ড এক জায়গায় রাখুন।'
          : 'Check your daily dose list, tap “Taken” easily, and keep all records together.',
        bullets: bn
          ? [
              'সকাল থেকে রাতের সহজ ডোজ তালিকা',
              'রক্তচাপ-সুগার ও প্রিন্টেবল A4 ভিজিট কার্ড',
              'চাইলেই কেয়ারগিভারের সংযোগ বন্ধ করুন',
            ]
          : [
              'Clear morning-to-night dose list',
              'BP/sugar logs & printable A4 visit card',
              'Revoke any caregiver link anytime',
            ],
      }
    : {
        bgClass: 'bg-[var(--primary)]',
        badge: bn ? 'Caregiver · কেয়ারগিভার' : 'Caregiver',
        title: bn
          ? 'দূর থেকেও বাবা-মায়ের যত্নে পাশে থাকুন'
          : 'Stay close to parents’ care from anywhere',
        sub: bn
          ? '৬-সংখ্যার কোডে যুক্ত হন অথবা বাবা-মায়ের প্রোফাইল খুলে দূর থেকে ওষুধ ও রিফিল দেখুন।'
          : 'Join via a 6-digit code or create a parent profile to track doses and refills remotely.',
        bullets: bn
          ? [
              'মিসড-ডোজ ও ৭ দিন আগের রিফিল সতর্কতা',
              'ঢাকা ও আপনার এলাকার সময় পাশাপাশি দেখুন',
              'পরিবারে নিরাপদ ও অনুমতিভিত্তিক সংযোগ',
            ]
          : [
              'Missed-dose & 7-day refill alerts',
              'Dual timezone (Asia/Dhaka & local time)',
              'Safe, permission-based family linking',
            ],
      };

  return (
    <div className="mx-auto w-full max-w-5xl py-2 sm:py-6">
      <div className="overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--card)] shadow-[0_20px_50px_-24px_rgba(11,18,32,0.18)]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Dynamic Brand Panel (Desktop) */}
          <aside
            className={`relative hidden flex-col justify-center gap-8 overflow-hidden p-8 text-white transition-colors duration-300 lg:col-span-5 lg:flex lg:p-10 ${panelContent.bgClass}`}
          >
            <div
              aria-hidden="true"
              className="ch-ambient-drift pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full blur-3xl"
              style={{ background: 'color-mix(in srgb, white 16%, transparent)' }}
            />
            <div className="relative z-10 space-y-3">
              <span className="inline-flex items-center rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                {panelContent.badge}
              </span>
              <h2 className="ch-font-display text-2xl font-bold leading-snug text-white xl:text-[1.75rem]">
                {panelContent.title}
              </h2>
              <p className="text-sm leading-relaxed text-white/90">{panelContent.sub}</p>
            </div>

            <ul className="relative z-10 space-y-3 border-t border-white/20 pt-6 text-sm font-medium text-white/95">
              {panelContent.bullets.map((line) => (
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
          <section className="flex flex-col justify-center bg-[var(--card)] p-6 sm:p-8 lg:col-span-7 lg:p-9">
            <div className="mx-auto w-full max-w-lg space-y-5">
              <div className="space-y-1">
                <h1 className="ch-font-display text-2xl font-bold leading-tight text-[var(--primary)] sm:text-[1.85rem]">
                  {bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
                </h1>
                <p className="text-base text-[var(--muted)]">
                  {bn
                    ? 'নিচ থেকে ভূমিকা বেছে নিয়ে ১ মিনিটে নিবন্ধন করুন।'
                    : 'Choose your role below and sign up in one minute.'}
                </p>
              </div>

              {errorMsg && (
                <Toast tone="danger" message={errorMsg} onClose={() => setErrorMsg(null)} />
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Role Selection Toggle */}
                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Role selection">
                  <button
                    type="button"
                    onClick={() => setRole('PATIENT')}
                    aria-pressed={isPatient}
                    className={`inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 text-sm font-bold transition-colors duration-200 focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] sm:text-base ${
                      isPatient
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white hover:bg-[var(--primary)] hover:border-[var(--primary)]'
                        : 'border-[var(--border-strong)] bg-[var(--navbar)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                    }`}
                  >
                    <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{bn ? 'আমি রোগী' : 'I am a Patient'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('CAREGIVER')}
                    aria-pressed={!isPatient}
                    className={`inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 text-sm font-bold transition-colors duration-200 focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] sm:text-base ${
                      !isPatient
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white hover:bg-[var(--accent)] hover:border-[var(--accent)]'
                        : 'border-[var(--border-strong)] bg-[var(--navbar)] text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{bn ? 'আমি কেয়ারগিভার' : 'I am a Caregiver'}</span>
                  </button>
                </div>

                {/* Name & Phone side by side on tablet/desktop */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="name" className="block text-sm font-semibold text-[var(--ink)]">
                      {bn ? 'পূর্ণ নাম' : 'Full Name'}
                    </label>
                    <input
                      id="name"
                      type="text"
                      placeholder={bn ? 'যেমন: রহিম উদ্দিন' : 'e.g. Rahim Uddin'}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="min-h-[48px] w-full rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-3.5 py-2 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="phone" className="block text-sm font-semibold text-[var(--ink)]">
                      {bn ? 'মোবাইল নম্বর' : 'Mobile number'}
                    </label>
                    <input
                      id="phone"
                      type="text"
                      placeholder={bn ? '017XXXXXXXX' : '017XXXXXXXX or +1...'}
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      className="min-h-[48px] w-full rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-3.5 py-2 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-sm font-semibold text-[var(--ink)]">
                    {bn ? 'ইমেইল (ঐচ্ছিক)' : 'Email (optional)'}
                  </label>
                  <input
                    id="email"
                    type="email"
                    placeholder="example@email.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-3.5 py-2 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="password"
                    className="block text-sm font-semibold text-[var(--ink)]"
                  >
                    {bn ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 characters)'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder={bn ? 'একটি নিরাপদ পাসওয়ার্ড দিন' : 'Choose a password'}
                      autoComplete="new-password"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-3.5 py-2 text-base text-[var(--ink)] placeholder:text-[var(--muted)]/75 transition-colors focus:border-[var(--primary)] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="inline-flex min-h-[48px] min-w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-3 text-sm leading-relaxed text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]"
                  />
                  <span>
                    {bn
                      ? 'আমি বুঝেছি যে CareHub কেবল সাধারণ সচেতনতার জন্য এবং এটি চিকিৎসকের বিকল্প নয়।'
                      : 'I understand CareHub is for general awareness only and is not a substitute for a doctor.'}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="group inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? bn
                        ? 'তৈরি হচ্ছে...'
                        : 'Creating...'
                      : bn
                        ? 'অ্যাকাউন্ট তৈরি করুন'
                        : 'Create Account'}
                  </span>
                  {!submitting && (
                    <ArrowRight
                      className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </form>

              <p className="border-t border-[var(--border)] pt-4 text-center text-sm text-[var(--muted)] sm:text-base">
                {bn ? 'আগেই অ্যাকাউন্ট আছে?' : 'Already have an account?'}{' '}
                <Link
                  href="/login"
                  className="font-bold text-[var(--primary)] underline underline-offset-4 transition-colors hover:text-[var(--accent)]"
                >
                  {bn ? 'লগইন করুন' : 'Login'}
                </Link>
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-md p-6" />}>
      <RegisterFormContent />
    </Suspense>
  );
}
