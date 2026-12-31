'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { Disclaimer } from '@/components/ui/disclaimer';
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
        setErrorMsg(bn ? 'নিবন্ধন সম্পন্ন হয়নি। আবার চেষ্টা করুন।' : 'Registration failed. Please try again.');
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
            {bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Account'}
          </h1>
          <p className="text-base text-[var(--muted)]">
            {bn
              ? 'রোগী অথবা পরিবারের কেয়ারগিভার হিসেবে নিবন্ধন করুন।'
              : 'Register as a patient or a family caregiver.'}
          </p>
        </div>

        {errorMsg && (
          <Toast tone="danger" message={errorMsg} onClose={() => setErrorMsg(null)} />
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Role selection">
            <button
              type="button"
              onClick={() => setRole('PATIENT')}
              aria-pressed={role === 'PATIENT'}
              className={`min-h-[48px] cursor-pointer rounded-lg border px-3 text-base font-semibold transition-colors duration-200 ${
                role === 'PATIENT'
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white hover:bg-[var(--secondary)]'
                  : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)] hover:bg-[var(--navbar)] hover:text-[var(--primary)]'
              }`}
            >
              {bn ? 'আমি রোগী' : 'I am a Patient'}
            </button>
            <button
              type="button"
              onClick={() => setRole('CAREGIVER')}
              aria-pressed={role === 'CAREGIVER'}
              className={`min-h-[48px] cursor-pointer rounded-lg border px-3 text-base font-semibold transition-colors duration-200 ${
                role === 'CAREGIVER'
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white hover:bg-[var(--secondary)]'
                  : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)] hover:bg-[var(--navbar)] hover:text-[var(--primary)]'
              }`}
            >
              {bn ? 'আমি কেয়ারগিভার' : 'I am a Caregiver'}
            </button>
          </div>

          <Input
            id="name"
            label={bn ? 'পূর্ণ নাম' : 'Full Name'}
            placeholder={bn ? 'যেমন: রহিম উদ্দিন' : 'e.g. Rahim Uddin'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            id="phone"
            label={bn ? 'মোবাইল নম্বর (E.164 বা বাংলাদেশ)' : 'Mobile number (E.164 or Bangladesh)'}
            placeholder={bn ? '017XXXXXXXX অথবা +1...' : '017XXXXXXXX or +1...'}
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <Input
            id="email"
            type="email"
            label={bn ? 'ইমেইল (ঐচ্ছিক)' : 'Email (optional)'}
            placeholder="example@email.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-medium text-[var(--ink)]">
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

          <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3 text-sm text-[var(--ink)]">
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

          <Button type="submit" variant="accent" className="w-full" disabled={submitting}>
            {submitting
              ? bn
                ? 'তৈরি হচ্ছে...'
                : 'Creating...'
              : bn
                ? 'অ্যাকাউন্ট তৈরি করুন'
                : 'Create Account'}
          </Button>
        </form>

        <Disclaimer variant="card" />

        <p className="text-center text-base text-[var(--muted)]">
          {bn ? 'আগেই অ্যাকাউন্ট আছে?' : 'Already have an account?'}{' '}
          <Link
            href="/login"
            className="font-semibold text-[var(--primary)] underline underline-offset-4 transition-colors hover:text-[var(--accent)]"
          >
            {bn ? 'লগইন করুন' : 'Login'}
          </Link>
        </p>
      </Card>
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
