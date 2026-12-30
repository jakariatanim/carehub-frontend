'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { apiFetch, ApiError } from '@/lib/api';

interface LoginResponse {
  success: true;
  data: {
    token: string;
    user: {
      id: string;
      name: string;
      role: 'PATIENT' | 'CAREGIVER' | 'ADMIN';
      mustChangePassword: boolean;
    };
  };
}

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!identifier.trim() || !password) {
      setErrorMsg('মোবাইল নম্বর বা ইমেইল এবং পাসওয়ার্ড দিন।');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<LoginResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });

      window.localStorage.setItem('carehub_token', res.data.token);
      window.localStorage.setItem('carehub_user', JSON.stringify(res.data.user));

      if (res.data.user.mustChangePassword) {
        router.push('/settings');
      } else if (res.data.user.role === 'ADMIN') {
        router.push('/admin');
      } else if (res.data.user.role === 'CAREGIVER') {
        router.push('/caregiver/dashboard');
      } else {
        router.push('/patient/today');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.messageBn);
      } else {
        setErrorMsg('লগইন করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <Card className="space-y-5 p-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--primary)]">লগইন</h1>
          <p className="text-base text-[var(--muted)]">আপনার মোবাইল নম্বর অথবা ইমেইল দিয়ে প্রবেশ করুন।</p>
        </div>

        {errorMsg && <Toast tone="danger" message={errorMsg} onClose={() => setErrorMsg(null)} />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="identifier"
            label="মোবাইল নম্বর বা ইমেইল"
            placeholder="017XXXXXXXX অথবা +88017..."
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
          <Input
            id="password"
            type="password"
            label="পাসওয়ার্ড"
            placeholder="আপনার পাসওয়ার্ড দিন"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting ? 'যাচাই হচ্ছে...' : 'লগইন করুন'}
          </Button>
        </form>

        <p className="text-center text-base text-[var(--muted)]">
          অ্যাকাউন্ট নেই?{' '}
          <Link href="/register" className="font-semibold text-[var(--primary)] underline">
            নতুন অ্যাকাউন্ট খুলুন
          </Link>
        </p>
      </Card>
    </div>
  );
}
