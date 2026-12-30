'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { EmptyState } from '@/components/ui/empty';
import { Disclaimer } from '@/components/ui/disclaimer';
import { apiFetch, ApiError } from '@/lib/api';

interface SettingsData {
  id: string;
  name: string;
  phone: string;
  role: 'PATIENT' | 'CAREGIVER' | 'ADMIN';
  timezone: string;
  language: 'bn' | 'en';
  alarmSound: string;
  emergencyContactPhone: string | null;
  missedAlertAfterMinutes: number;
  bloodGroup: string | null;
  mustChangePassword: boolean;
}

interface LinkRow {
  id: string;
  relation: string | null;
  permission: 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER';
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  patient: { id: string; name: string; phone: string };
  caregiver: { id: string; name: string; phone: string };
}

export default function SettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(null);

  // Settings form fields
  const [name, setName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [missedMinutes, setMissedMinutes] = useState('30');
  const [alarmSound, setAlarmSound] = useState('soft_chime');
  const [bloodGroup, setBloodGroup] = useState('');
  const [saving, setSaving] = useState(false);

  // Invite / Care Circle
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [redeemPhone, setRedeemPhone] = useState('');
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemRelation, setRedeemRelation] = useState('সন্তান');

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const sRes = await apiFetch<{ success: true; data: { settings: SettingsData } }>('/api/v1/settings');
      const s = sRes.data.settings;
      setSettings(s);
      setName(s.name);
      setEmergencyPhone(s.emergencyContactPhone || '');
      setMissedMinutes(String(s.missedAlertAfterMinutes));
      setAlarmSound(s.alarmSound);
      setBloodGroup(s.bloodGroup || '');

      const lRes = await apiFetch<{ success: true; data: { links: LinkRow[] } }>('/api/v1/links');
      setLinks(lRes.data.links);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push('/login');
        return;
      }
      setLoadError(err instanceof ApiError ? err.messageBn : 'সেটিংস লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const res = await apiFetch<{ success: true; data: { settings: SettingsData } }>('/api/v1/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          emergencyContactPhone: emergencyPhone.trim() || null,
          missedAlertAfterMinutes: Number(missedMinutes) || 30,
          alarmSound,
          bloodGroup: bloodGroup.trim() || null,
        }),
      });
      setSettings(res.data.settings);
      setToast({ tone: 'safe', message: 'সেটিংস সংরক্ষণ হয়েছে।' });
    } catch (err) {
      setToast({
        tone: 'danger',
        message: err instanceof ApiError ? err.messageBn : 'সেটিংস সংরক্ষণ করা যায়নি।',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateInvite() {
    setToast(null);
    try {
      const res = await apiFetch<{ success: true; data: { code: string } }>('/api/v1/invites/generate', {
        method: 'POST',
      });
      setGeneratedCode(res.data.code);
      setToast({ tone: 'safe', message: 'নতুন ইনভাইট কোড তৈরি হয়েছে (২৪ ঘণ্টা মেয়াদ)।' });
    } catch (err) {
      setToast({ tone: 'danger', message: err instanceof ApiError ? err.messageBn : 'কোড তৈরি করা যায়নি।' });
    }
  }

  async function handleRedeemInvite(e: FormEvent) {
    e.preventDefault();
    setToast(null);
    try {
      await apiFetch('/api/v1/invites/redeem', {
        method: 'POST',
        body: JSON.stringify({
          patientPhone: redeemPhone.trim(),
          code: redeemCode.trim(),
          relation: redeemRelation.trim() || 'Family',
        }),
      });
      setRedeemPhone('');
      setRedeemCode('');
      setToast({ tone: 'safe', message: 'কেয়ারগিভার অনুরোধ পাঠানো হয়েছে। রোগী অনুমোদন করলে যুক্ত হবে।' });
      void loadAll();
    } catch (err) {
      setToast({ tone: 'danger', message: err instanceof ApiError ? err.messageBn : 'কোড ব্যবহার করা যায়নি।' });
    }
  }

  async function handleLinkAction(linkId: string, status: 'approved' | 'rejected') {
    try {
      await apiFetch(`/api/v1/links/${linkId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setToast({ tone: 'safe', message: status === 'approved' ? 'অনুমোদন করা হয়েছে।' : 'বাতিল করা হয়েছে।' });
      void loadAll();
    } catch (err) {
      setToast({ tone: 'danger', message: err instanceof ApiError ? err.messageBn : 'আপডেট করা যায়নি।' });
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setToast(null);
    try {
      const res = await apiFetch<{ success: true; data: { token: string; user: SettingsData } }>(
        '/api/v1/auth/change-password',
        {
          method: 'PATCH',
          body: JSON.stringify({ currentPassword, newPassword }),
        },
      );
      window.localStorage.setItem('carehub_token', res.data.token);
      setCurrentPassword('');
      setNewPassword('');
      setSettings((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      setToast({ tone: 'safe', message: 'পাসওয়ার্ড পরিবর্তন সম্পন্ন হয়েছে।' });
    } catch (err) {
      setToast({ tone: 'danger', message: err instanceof ApiError ? err.messageBn : 'পাসওয়ার্ড বদলানো যায়নি।' });
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    window.localStorage.removeItem('carehub_token');
    window.localStorage.removeItem('carehub_user');
    router.push('/login');
  }

  if (loading) {
    return (
      <Card className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </Card>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <ErrorState message={loadError} onRetry={() => void loadAll()} />
        <p className="text-sm text-[var(--muted)]">
          প্রবেশ করা না থাকলে <Link href="/login" className="font-semibold text-[var(--primary)] underline">লগইন করুন</Link>।
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--primary)]">সেটিংস ও কেয়ার সার্কেল</h1>
          <p className="text-base text-[var(--muted)]">{settings?.phone} • {settings?.role}</p>
        </div>
        <Button variant="secondary" onClick={handleLogout}>লগআউট</Button>
      </div>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      <Card className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--ink)]">প্রোফাইল ও অ্যালার্ম সেটিংস</h2>
        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input id="name" label="নাম" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input
            id="emergencyPhone"
            label="জরুরি ফোন নম্বর (E.164 বা বাংলাদেশ)"
            placeholder="017XXXXXXXX"
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
          />
          <Input
            id="missedMinutes"
            type="number"
            min={1}
            max={120}
            label="মিসড অ্যালার্ট সময় (মিনিট)"
            value={missedMinutes}
            onChange={(e) => setMissedMinutes(e.target.value)}
          />
          <Input
            id="bloodGroup"
            label="রক্তের গ্রুপ"
            placeholder="যেমন: B+"
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="alarmSound" className="text-sm font-medium text-[var(--ink)]">অ্যালার্ম সাউন্ড</label>
            <select
              id="alarmSound"
              value={alarmSound}
              onChange={(e) => setAlarmSound(e.target.value)}
              className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
            >
              <option value="soft_chime">Soft Chime</option>
              <option value="classic_bell">Classic Bell</option>
              <option value="voice_bn_reminder">বাংলা ভয়েস রিমাইন্ডার</option>
              <option value="voice_bn_water">বাংলা ভয়েস (পানি ও ওষুধ)</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সেভ করুন'}
            </Button>
          </div>
        </form>
      </Card>

      {settings?.role === 'PATIENT' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink)]">কেয়ারগিভার ইনভাইট কোড</h2>
              <p className="text-sm text-[var(--muted)]">এই ৬ সংখ্যার কোডটি পরিবারের সদস্যকে দিন (২৪ ঘণ্টা মেয়াদ)।</p>
            </div>
            <Button variant="accent" onClick={handleGenerateInvite}>নতুন কোড তৈরি করুন</Button>
          </div>
          {generatedCode && (
            <div className="rounded-lg border border-[var(--primary)] bg-[var(--navbar)] p-4 text-center text-3xl font-bold tracking-widest text-[var(--primary)]">
              {generatedCode}
            </div>
          )}
        </Card>
      )}

      {settings?.role === 'CAREGIVER' && (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-[var(--ink)]">রোগীর ইনভাইট কোড যুক্ত করুন</h2>
          <form onSubmit={handleRedeemInvite} className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Input
              id="redeemPhone"
              label="রোগীর মোবাইল নম্বর"
              placeholder="017XXXXXXXX"
              value={redeemPhone}
              onChange={(e) => setRedeemPhone(e.target.value)}
              required
            />
            <Input
              id="redeemCode"
              label="৬ সংখ্যার কোড"
              placeholder="123456"
              value={redeemCode}
              onChange={(e) => setRedeemCode(e.target.value)}
              required
            />
            <Input
              id="redeemRelation"
              label="সম্পর্ক"
              value={redeemRelation}
              onChange={(e) => setRedeemRelation(e.target.value)}
            />
            <div className="md:col-span-3">
              <Button type="submit" variant="primary">অনুরোধ পাঠান</Button>
            </div>
          </form>
        </Card>
      )}

      {settings?.role !== 'ADMIN' && (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-[var(--ink)]">যুক্ত কেয়ার সার্কেল</h2>
          {links.length === 0 ? (
            <EmptyState message="এখনো কোনো কেয়ারগিভার বা রোগী যুক্ত নেই।" />
          ) : (
            <div className="space-y-3">
              {links.map((link) => (
                <div
                  key={link.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3"
                >
                  <div>
                    <p className="font-semibold text-[var(--ink)]">
                      {settings?.role === 'PATIENT' ? link.caregiver.name : link.patient.name}
                    </p>
                    <p className="text-sm text-[var(--muted)]">
                      {settings?.role === 'PATIENT' ? link.caregiver.phone : link.patient.phone} • {link.permission} • {link.status}
                    </p>
                  </div>
                  {settings?.role === 'PATIENT' && link.status === 'pending' && (
                    <div className="flex gap-2">
                      <Button variant="primary" onClick={() => void handleLinkAction(link.id, 'approved')}>অনুমোদন</Button>
                      <Button variant="danger" onClick={() => void handleLinkAction(link.id, 'rejected')}>বাতিল</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Card className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--ink)]">পাসওয়ার্ড পরিবর্তন</h2>
        <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            id="currentPassword"
            type="password"
            label="বর্তমান পাসওয়ার্ড"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            id="newPassword"
            type="password"
            label="নতুন পাসওয়ার্ড"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <div>
            <Button type="submit" variant="secondary">পাসওয়ার্ড আপডেট করুন</Button>
          </div>
        </form>
      </Card>

      <Disclaimer variant="card" />
    </div>
  );
}
