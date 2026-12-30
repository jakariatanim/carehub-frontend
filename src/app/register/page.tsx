'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { Disclaimer } from '@/components/ui/disclaimer';
import { apiFetch, ApiError } from '@/lib/api';

interface RegisterResponse {
  success: true;
  data: {
    token: string;
    user: {
      id: string;
      name: string;
      role: 'PATIENT' | 'CAREGIVER' | 'ADMIN';
    };
  };
}

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'PATIENT' | 'CAREGIVER'>('PATIENT');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!consentAccepted) {
      setErrorMsg('অ্যাকাউন্ট খুলতে সচেতনতামূলক শর্তে সম্মতি দিন।');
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

      window.localStorage.setItem('carehub_token', res.data.token);
      window.localStorage.setItem('carehub_user', JSON.stringify(res.data.user));

      router.push(res.data.user.role === 'CAREGIVER' ? '/caregiver/dashboard' : '/patient/today');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.messageBn);
      } else {
        setErrorMsg('নিবন্ধন সম্পন্ন হয়নি। আবার চেষ্টা করুন।');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <Card className="space-y-5 p-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--primary)]">নতুন অ্যাকাউন্ট খুলুন</h1>
          <p className="text-base text-[var(--muted)]">রোগী অথবা পরিবারের কেয়ারগিভার হিসেবে নিবন্ধন করুন।</p>
        </div>

        {errorMsg && <Toast tone="danger" message={errorMsg} onClose={() => setErrorMsg(null)} />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="ভূমিকা নির্বাচন">
            <button
              type="button"
              onClick={() => setRole('PATIENT')}
              aria-pressed={role === 'PATIENT'}
              className={`min-h-[48px] rounded-lg border px-3 text-base font-semibold ${
                role === 'PATIENT'
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)]'
              }`}
            >
              আমি রোগী
            </button>
            <button
              type="button"
              onClick={() => setRole('CAREGIVER')}
              aria-pressed={role === 'CAREGIVER'}
              className={`min-h-[48px] rounded-lg border px-3 text-base font-semibold ${
                role === 'CAREGIVER'
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)]'
              }`}
            >
              আমি কেয়ারগিভার
            </button>
          </div>

          <Input
            id="name"
            label="পূর্ণ নাম"
            placeholder="যেমন: রহিম উদ্দিন"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            id="phone"
            label="মোবাইল নম্বর (E.164 বা বাংলাদেশ)"
            placeholder="017XXXXXXXX অথবা +1..."
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <Input
            id="email"
            type="email"
            label="ইমেইল (ঐচ্ছিক)"
            placeholder="example@email.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            id="password"
            type="password"
            label="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
            placeholder="একটি নিরাপদ পাসওয়ার্ড দিন"
            autoComplete="new-password"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3 text-sm text-[var(--ink)]">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]"
            />
            <span>
              আমি বুঝেছি যে CareHub কেবল সাধারণ সচেতনতার জন্য এবং এটি চিকিৎসকের বিকল্প নয়।
            </span>
          </label>

          <Button type="submit" variant="accent" className="w-full" disabled={submitting}>
            {submitting ? 'তৈরি হচ্ছে...' : 'অ্যাকাউন্ট তৈরি করুন'}
          </Button>
        </form>

        <Disclaimer variant="card" />

        <p className="text-center text-base text-[var(--muted)]">
          আগেই অ্যাকাউন্ট আছে?{' '}
          <Link href="/login" className="font-semibold text-[var(--primary)] underline">
            লগইন করুন
          </Link>
        </p>
      </Card>
    </div>
  );
}
