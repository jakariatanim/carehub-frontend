'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  Copy,
  LogOut,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { EmptyState } from '@/components/ui/empty';
import { Disclaimer } from '@/components/ui/disclaimer';
import { AuthGate } from '@/components/ui/auth-gate';
import { apiFetch, ApiError } from '@/lib/api';
import { roleHomePath, useApp } from '@/lib/app-context';
import { playOfflineAlarmSound } from '@/lib/alarm';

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
  defaultRefillThresholdDays: number;
  bloodGroup: string | null;
  birthYear: number | null;
  chronicConditions: string[];
  defaultMealTimes?: Record<string, string> | null;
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

interface AllergyRow {
  id: string;
  reactionNote: string | null;
  generic: { id: string; nameEn: string; nameBn: string; category: string };
}

interface GenericOption {
  generic_id: string;
  name_en: string;
  name_bn: string;
}

const TIMEZONES = [
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Kuala_Lumpur',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'America/Toronto',
  'UTC',
];

function roleLabel(role: SettingsData['role'] | undefined, bn: boolean): string {
  if (!role) return '';
  if (!bn) return role;
  if (role === 'PATIENT') return 'রোগী';
  if (role === 'CAREGIVER') return 'কেয়ারগিভার';
  return 'অ্যাডমিন';
}

function permLabel(perm: LinkRow['permission'], bn: boolean): string {
  if (perm === 'PRIMARY') return bn ? 'প্রধান কেয়ারগিভার' : 'Primary Caregiver';
  if (perm === 'ATTENDANT') return bn ? 'সহযোগী কেয়ারগিভার' : 'Attendant';
  return bn ? 'পরিবারের দর্শক' : 'Family Viewer';
}

function linkStatusLabel(status: LinkRow['status'], bn: boolean): string {
  if (!bn) return status;
  if (status === 'pending') return 'অপেক্ষমাণ';
  if (status === 'approved') return 'যুক্ত';
  if (status === 'rejected') return 'বাতিল';
  return 'বিচ্ছিন্ন';
}

function SettingsInner() {
  const router = useRouter();
  const {
    user,
    lang,
    largeText,
    setLang,
    toggleLarge,
    setSession,
    updateUser,
    clearSession,
  } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [allergies, setAllergies] = useState<AllergyRow[]>([]);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(
    null,
  );

  // Settings form fields
  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState('Asia/Dhaka');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [missedMinutes, setMissedMinutes] = useState('30');
  const [refillDays, setRefillDays] = useState('3');
  const [alarmSound, setAlarmSound] = useState('soft_chime');
  const [bloodGroup, setBloodGroup] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [chronicText, setChronicText] = useState('');
  const [mealTimes, setMealTimes] = useState({
    morning_before: '07:30',
    morning_after: '08:30',
    noon_before: '13:00',
    noon_after: '14:00',
    night_before: '20:30',
    night_after: '21:30',
    bedtime: '22:30',
  });
  const [saving, setSaving] = useState(false);

  // Invite / Care Circle
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [redeemPhone, setRedeemPhone] = useState('');
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemRelation, setRedeemRelation] = useState('সন্তান');

  // Allergies search & add
  const [allergyQuery, setAllergyQuery] = useState('');
  const [allergyOptions, setAllergyOptions] = useState<GenericOption[]>([]);
  const [selectedGeneric, setSelectedGeneric] = useState<GenericOption | null>(null);
  const [reactionNote, setReactionNote] = useState('');

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const sRes = await apiFetch<{ success: true; data: { settings: SettingsData } }>(
        '/api/v1/settings',
      );
      const s = sRes.data.settings;
      setSettings(s);
      setName(s.name);
      setTimezone(s.timezone || 'Asia/Dhaka');
      setEmergencyPhone(s.emergencyContactPhone || '');
      setMissedMinutes(String(s.missedAlertAfterMinutes));
      setRefillDays(String(s.defaultRefillThresholdDays ?? 3));
      setAlarmSound(s.alarmSound);
      setBloodGroup(s.bloodGroup || '');
      setBirthYear(s.birthYear ? String(s.birthYear) : '');
      setChronicText((s.chronicConditions || []).join(', '));
      if (s.defaultMealTimes) {
        setMealTimes((prev) => ({ ...prev, ...s.defaultMealTimes }));
      }

      if (!s.mustChangePassword) {
        const lRes = await apiFetch<{ success: true; data: { links: LinkRow[] } }>(
          '/api/v1/links',
        ).catch(() => null);
        if (lRes) setLinks(lRes.data.links);

        if (s.role === 'PATIENT') {
          const aRes = await apiFetch<{ success: true; data: { allergies: AllergyRow[] } }>(
            `/api/v1/patients/${s.id}/allergies`,
          ).catch(() => null);
          if (aRes) setAllergies(aRes.data.allergies);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MUST_CHANGE_PASSWORD') {
        setSettings((prev) => (prev ? { ...prev, mustChangePassword: true } : prev));
      } else {
        const isBn = bnRef.current;
        setLoadError(
          err instanceof ApiError
            ? isBn
              ? err.messageBn
              : err.messageEn
            : isBn
              ? 'সেটিংস লোড করা যায়নি।'
              : 'Failed to load settings.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const chronicList = chronicText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const res = await apiFetch<{ success: true; data: { settings: SettingsData } }>(
        '/api/v1/settings',
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            timezone,
            language: lang,
            emergencyContactPhone: emergencyPhone.trim() || null,
            missedAlertAfterMinutes: Number(missedMinutes) || 30,
            defaultRefillThresholdDays: Number(refillDays) || 3,
            alarmSound,
            bloodGroup: bloodGroup.trim() || null,
            birthYear: birthYear.trim() ? Number(birthYear) : null,
            chronicConditions: chronicList,
            defaultMealTimes: mealTimes,
          }),
        },
      );
      setSettings(res.data.settings);
      updateUser({ name: res.data.settings.name, timezone: res.data.settings.timezone, language: lang });
      setToast({
        tone: 'safe',
        message: bn ? 'সেটিংস সংরক্ষণ হয়েছে।' : 'Settings saved.',
      });
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'সেটিংস সংরক্ষণ করা যায়নি।'
              : 'Could not save settings.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateInvite() {
    if (actionBusy) return;
    setActionBusy('invite');
    setToast(null);
    try {
      const res = await apiFetch<{ success: true; data: { code: string } }>(
        '/api/v1/invites/generate',
        { method: 'POST' },
      );
      setGeneratedCode(res.data.code);
      setToast({
        tone: 'safe',
        message: bn
          ? 'নতুন ইনভাইট কোড তৈরি হয়েছে (২৪ ঘণ্টা মেয়াদ)।'
          : 'Invite code generated (valid 24 hours).',
      });
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'কোড তৈরি করা যায়নি।'
              : 'Failed to generate code.',
      });
    } finally {
      setActionBusy(null);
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
      setToast({
        tone: 'safe',
        message: bn
          ? 'কেয়ারগিভার অনুরোধ পাঠানো হয়েছে। রোগী অনুমোদন করলে যুক্ত হবে।'
          : 'Request sent. It will activate once the patient approves.',
      });
      void loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'কোড ব্যবহার করা যায়নি।'
              : 'Could not redeem invite code.',
      });
    }
  }

  async function handleLinkUpdate(
    linkId: string,
    payload: { status?: 'approved' | 'rejected'; permission?: 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER' },
  ) {
    if (actionBusy) return;
    setActionBusy(`link-${linkId}`);
    try {
      await apiFetch(`/api/v1/links/${linkId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setToast({
        tone: 'safe',
        message: bn ? 'কেয়ার সার্কেল আপডেট হয়েছে।' : 'Care circle updated.',
      });
      void loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'আপডেট করা যায়নি।'
              : 'Update failed.',
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function handleRevokeLink(linkId: string) {
    if (actionBusy) return;
    setActionBusy(`revoke-${linkId}`);
    try {
      await apiFetch(`/api/v1/links/${linkId}`, { method: 'DELETE' });
      setToast({
        tone: 'safe',
        message: bn ? 'সংযোগ বাতিল (revoke) করা হয়েছে।' : 'Link revoked.',
      });
      void loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'সংযোগ বাতিল করা যায়নি।'
              : 'Could not revoke link.',
      });
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSearchAllergyGeneric(overrideQuery?: string) {
    const raw = (overrideQuery ?? allergyQuery).trim();
    if (!raw) {
      setAllergyOptions([]);
      return;
    }
    try {
      const res = await apiFetch<{
        success: true;
        data: { items: Array<{ ingredients?: GenericOption[] }> };
      }>(`/api/v1/medicines/search?q=${encodeURIComponent(raw)}&limit=12`);
      const map = new Map<string, GenericOption>();
      for (const brand of res.data.items || []) {
        for (const ing of brand.ingredients || []) {
          if (!map.has(ing.generic_id)) {
            map.set(ing.generic_id, {
              generic_id: ing.generic_id,
              name_en: ing.name_en,
              name_bn: ing.name_bn,
            });
          }
        }
      }
      setAllergyOptions(Array.from(map.values()));
    } catch {
      setToast({
        tone: 'danger',
        message: bn ? 'জেনেরিক খুঁজতে সমস্যা হয়েছে।' : 'Could not search generics.',
      });
    }
  }

  // Live instant allergy generic suggestions from the 1st typed character
  useEffect(() => {
    const trimmed = allergyQuery.trim();
    if (!trimmed) {
      setAllergyOptions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void handleSearchAllergyGeneric(trimmed);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [allergyQuery]);

  async function handleAddAllergy(e: FormEvent) {
    e.preventDefault();
    if (!settings || !selectedGeneric) return;
    try {
      await apiFetch(`/api/v1/patients/${settings.id}/allergies`, {
        method: 'POST',
        body: JSON.stringify({
          genericId: selectedGeneric.generic_id,
          reactionNote: reactionNote.trim() || undefined,
        }),
      });
      setSelectedGeneric(null);
      setAllergyQuery('');
      setAllergyOptions([]);
      setReactionNote('');
      setToast({
        tone: 'safe',
        message: bn ? 'অ্যালার্জি যোগ করা হয়েছে।' : 'Allergy added.',
      });
      void loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'অ্যালার্জি যোগ করা যায়নি।'
              : 'Could not add allergy.',
      });
    }
  }

  async function handleDeleteAllergy(allergyId: string) {
    if (!settings || actionBusy) return;
    setActionBusy(`allergy-${allergyId}`);
    try {
      await apiFetch(`/api/v1/patients/${settings.id}/allergies/${allergyId}`, {
        method: 'DELETE',
      });
      setToast({
        tone: 'safe',
        message: bn ? 'অ্যালার্জি মুছে ফেলা হয়েছে।' : 'Allergy removed.',
      });
      void loadAll();
    } catch {
      setToast({
        tone: 'danger',
        message: bn ? 'অ্যালার্জি মুছা যায়নি।' : 'Could not remove allergy.',
      });
    } finally {
      setActionBusy(null);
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
      setSession(res.data.token, {
        ...res.data.user,
        mustChangePassword: false,
      });
      setCurrentPassword('');
      setNewPassword('');
      setSettings((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      setToast({
        tone: 'safe',
        message: bn ? 'পাসওয়ার্ড পরিবর্তন সম্পন্ন হয়েছে!' : 'Password changed successfully!',
      });
      void loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'পাসওয়ার্ড বদলানো যায়নি।'
              : 'Could not change password.',
      });
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // clear local session regardless
    }
    clearSession();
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
    return <ErrorState message={loadError} onRetry={() => void loadAll()} />;
  }

  const mustReset = Boolean(settings?.mustChangePassword || user?.mustChangePassword);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--primary)]">
            {bn ? 'সেটিংস ও কেয়ার সার্কেল' : 'Settings & Care Circle'}
          </h1>
          <p className="text-base text-[var(--muted)]">
            {settings?.phone} • {roleLabel(settings?.role, bn)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user && !mustReset && (
            <Link href={roleHomePath(user.role)}>
              <Button variant="secondary">
                {bn ? 'ড্যাশবোর্ডে ফিরুন' : 'Back to Dashboard'}
              </Button>
            </Link>
          )}
          <Button variant="danger" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" />
            <span>{bn ? 'লগআউট' : 'Logout'}</span>
          </Button>
        </div>
      </div>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      {/* Urgent forced password reset notice */}
      {mustReset && (
        <Card className="space-y-2 border-[var(--warn)] bg-[var(--navbar)]">
          <p className="flex items-start gap-2 text-base font-bold text-[var(--warn)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              {bn
                ? 'অস্থায়ী পাসওয়ার্ড/PIN পরিবর্তন করা বাধ্যতামূলক! নিচের "পাসওয়ার্ড পরিবর্তন" অংশে গিয়ে নতুন পাসওয়ার্ড সেট করুন।'
                : 'Changing your temporary password/PIN is required before using other pages. Update it in the Password Change section below.'}
            </span>
          </p>
        </Card>
      )}

      {/* Password change (moved to top when forced reset is active) */}
      <Card className={`space-y-4 ${mustReset ? 'border-[var(--warn)]' : ''}`}>
        <h2 className="text-lg font-bold text-[var(--ink)]">
          {bn ? 'পাসওয়ার্ড পরিবর্তন' : 'Change Password'}
        </h2>
        <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="currentPassword" className="text-sm font-medium text-[var(--ink)]">
              {bn ? 'বর্তমান পাসওয়ার্ড / অস্থায়ী PIN' : 'Current Password / Temporary PIN'}
            </label>
            <div className="flex gap-2">
              <input
                id="currentPassword"
                type={showCurrentPw ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="min-h-[48px] min-w-0 flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((v) => !v)}
                aria-pressed={showCurrentPw}
                className="inline-flex min-h-[48px] min-w-[76px] shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--canvas)] px-3 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]"
              >
                {showCurrentPw ? (bn ? 'লুকান' : 'Hide') : bn ? 'দেখুন' : 'Show'}
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="newPassword" className="text-sm font-medium text-[var(--ink)]">
              {bn ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'New Password (min 6 chars)'}
            </label>
            <div className="flex gap-2">
              <input
                id="newPassword"
                type={showNewPw ? 'text' : 'password'}
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="min-h-[48px] min-w-0 flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-pressed={showNewPw}
                className="inline-flex min-h-[48px] min-w-[76px] shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--canvas)] px-3 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]"
              >
                {showNewPw ? (bn ? 'লুকান' : 'Hide') : bn ? 'দেখুন' : 'Show'}
              </button>
            </div>
          </div>
          <div>
            <Button type="submit" variant={mustReset ? 'accent' : 'secondary'}>
              {bn ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Accessibility & Language */}
      <Card className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--ink)]">
          {bn ? 'ভাষা ও পর্দার সুবিধা' : 'Language & Accessibility'}
        </h2>
        <div className="flex flex-wrap gap-3">
          <Button variant={lang === 'bn' ? 'primary' : 'secondary'} onClick={() => setLang('bn')}>
            বাংলা
          </Button>
          <Button variant={lang === 'en' ? 'primary' : 'secondary'} onClick={() => setLang('en')}>
            English
          </Button>
          <Button variant={largeText ? 'primary' : 'secondary'} onClick={toggleLarge}>
            {bn ? `বড় ফন্ট (A+): ${largeText ? 'চালু' : 'বন্ধ'}` : `Large Text (A+): ${largeText ? 'ON' : 'OFF'}`}
          </Button>
        </div>
      </Card>

      {!mustReset && (
        <>
          <Card className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn ? 'প্রোফাইল ও অ্যালার্ম সেটিংস' : 'Profile & Alarm Settings'}
            </h2>
            <form onSubmit={handleSaveSettings} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                id="name"
                label={bn ? 'নাম' : 'Name'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="timezone" className="text-sm font-medium text-[var(--ink)]">
                  {bn ? 'টাইমজোন' : 'Timezone'}
                </label>
                <select
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                id="emergencyPhone"
                label={bn ? 'জরুরি ফোন নম্বর (E.164 বা বাংলাদেশ)' : 'Emergency Phone (E.164 or BD)'}
                placeholder="017XXXXXXXX"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
              />
              <Input
                id="bloodGroup"
                label={bn ? 'রক্তের গ্রুপ' : 'Blood Group'}
                placeholder="B+"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
              />
              <Input
                id="birthYear"
                type="number"
                min={1900}
                max={new Date().getFullYear()}
                label={bn ? 'জন্ম সাল (ঐচ্ছিক)' : 'Birth Year (optional)'}
                placeholder="1965"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
              />
              <Input
                id="chronicConditions"
                label={bn ? 'দীর্ঘমেয়াদী রোগ (কমা দিয়ে)' : 'Chronic Conditions (comma-separated)'}
                placeholder={bn ? 'যেমন: ডায়াবেটিস, উচ্চ রক্তচাপ' : 'e.g. Diabetes, Hypertension'}
                value={chronicText}
                onChange={(e) => setChronicText(e.target.value)}
              />
              <Input
                id="missedMinutes"
                type="number"
                min={1}
                max={120}
                label={bn ? 'মিসড অ্যালার্ট সময় (মিনিট)' : 'Missed Alert After (minutes)'}
                value={missedMinutes}
                onChange={(e) => setMissedMinutes(e.target.value)}
              />
              <Input
                id="refillDays"
                type="number"
                min={1}
                max={30}
                label={bn ? 'রিফিল সতর্কতা (দিন আগে)' : 'Default Refill Alert (days)'}
                value={refillDays}
                onChange={(e) => setRefillDays(e.target.value)}
              />
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label htmlFor="alarmSound" className="text-sm font-medium text-[var(--ink)]">
                  {bn ? 'অ্যালার্ম সাউন্ড' : 'Alarm Sound'}
                </label>
                <div className="flex flex-wrap gap-2">
                  <select
                    id="alarmSound"
                    value={alarmSound}
                    onChange={(e) => setAlarmSound(e.target.value)}
                    className="min-h-[48px] flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                  >
                    <option value="soft_chime">{bn ? 'মৃদু চাইম' : 'Soft Chime'}</option>
                    <option value="classic_bell">{bn ? 'সাধারণ ঘণ্টা' : 'Classic Bell'}</option>
                    <option value="voice_bn_reminder">
                      {bn ? 'রিমাইন্ডার টোন' : 'Reminder Chime'}
                    </option>
                    <option value="voice_bn_water">
                      {bn ? 'মৃদু পানি-ওষুধ টোন' : 'Gentle Water Chime'}
                    </option>
                  </select>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => playOfflineAlarmSound(alarmSound)}
                  >
                    <Bell className="h-4 w-4" />
                    <span>{bn ? 'সাউন্ড টেস্ট' : 'Test Sound'}</span>
                  </Button>
                </div>
              </div>
              <div className="space-y-2 md:col-span-2">
                <p className="text-sm font-semibold text-[var(--ink)]">
                  {bn ? 'খাবারের স্বাভাবিক সময় (ঐচ্ছিক)' : 'Default Meal Times (optional)'}
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Input
                    id="mt-mb"
                    type="time"
                    label={bn ? 'সকাল (আগে)' : 'Morning (before)'}
                    value={mealTimes.morning_before}
                    onChange={(e) => setMealTimes((m) => ({ ...m, morning_before: e.target.value }))}
                  />
                  <Input
                    id="mt-ma"
                    type="time"
                    label={bn ? 'সকাল (পরে)' : 'Morning (after)'}
                    value={mealTimes.morning_after}
                    onChange={(e) => setMealTimes((m) => ({ ...m, morning_after: e.target.value }))}
                  />
                  <Input
                    id="mt-nb"
                    type="time"
                    label={bn ? 'দুপুর (আগে)' : 'Noon (before)'}
                    value={mealTimes.noon_before}
                    onChange={(e) => setMealTimes((m) => ({ ...m, noon_before: e.target.value }))}
                  />
                  <Input
                    id="mt-na"
                    type="time"
                    label={bn ? 'দুপুর (পরে)' : 'Noon (after)'}
                    value={mealTimes.noon_after}
                    onChange={(e) => setMealTimes((m) => ({ ...m, noon_after: e.target.value }))}
                  />
                  <Input
                    id="mt-eb"
                    type="time"
                    label={bn ? 'রাত (আগে)' : 'Night (before)'}
                    value={mealTimes.night_before}
                    onChange={(e) => setMealTimes((m) => ({ ...m, night_before: e.target.value }))}
                  />
                  <Input
                    id="mt-ea"
                    type="time"
                    label={bn ? 'রাত (পরে)' : 'Night (after)'}
                    value={mealTimes.night_after}
                    onChange={(e) => setMealTimes((m) => ({ ...m, night_after: e.target.value }))}
                  />
                  <Input
                    id="mt-bt"
                    type="time"
                    label={bn ? 'ঘুমানোর আগে' : 'Bedtime'}
                    value={mealTimes.bedtime}
                    onChange={(e) => setMealTimes((m) => ({ ...m, bedtime: e.target.value }))}
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving
                    ? bn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : bn
                      ? 'সেটিংস সেভ করুন'
                      : 'Save Settings'}
                </Button>
              </div>
            </form>
          </Card>

          {/* Allergies Manager (PATIENT) */}
          {settings?.role === 'PATIENT' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold text-[var(--ink)]">
                {bn ? 'ওষুধের অ্যালার্জি তালিকা' : 'Drug Allergies'}
              </h2>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={allergyQuery}
                  onChange={(e) => setAllergyQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchAllergyGeneric();
                    }
                  }}
                  placeholder={
                    bn
                      ? 'ওষুধ বা জেনেরিক খুঁজুন (যেমন: Napa, Amoxicillin)...'
                      : 'Search medicine/generic (e.g. Napa, Amoxicillin)...'
                  }
                  className="min-h-[48px] flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handleSearchAllergyGeneric()}
                >
                  <Search className="h-4 w-4" />
                  <span>{bn ? 'খুঁজুন' : 'Search'}</span>
                </Button>
              </div>

              {allergyOptions.length > 0 && (
                <div className="max-h-[216px] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--card)]">
                  {allergyOptions.map((g) => (
                    <button
                      key={g.generic_id}
                      type="button"
                      onClick={() => {
                        setSelectedGeneric(g);
                        setAllergyOptions([]);
                      }}
                      className={`flex min-h-[44px] w-full cursor-pointer items-center px-4 py-2 text-left text-base font-medium transition-colors ${
                        selectedGeneric?.generic_id === g.generic_id
                          ? 'bg-[var(--tint-emerald)] font-bold text-[var(--safe)]'
                          : 'text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]'
                      }`}
                    >
                      <span className="truncate">{g.name_en} / {g.name_bn}</span>
                    </button>
                  ))}
                </div>
              )}

              {selectedGeneric && (
                <form
                  onSubmit={handleAddAllergy}
                  className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3 sm:flex-row sm:items-end"
                >
                  <div className="flex-1">
                    <Input
                      id="allergy-note"
                      label={
                        bn
                          ? `${selectedGeneric.name_en} — প্রতিক্রিয়া নোট (ঐচ্ছিক)`
                          : `${selectedGeneric.name_en} — Reaction note (optional)`
                      }
                      placeholder={bn ? 'যেমন: র‍্যাশ বা শ্বাসকষ্ট' : 'e.g. Rash or itching'}
                      value={reactionNote}
                      onChange={(e) => setReactionNote(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="accent">
                    <Plus className="h-4 w-4" />
                    <span>{bn ? 'যোগ করুন' : 'Add'}</span>
                  </Button>
                </form>
              )}

              {allergies.length === 0 ? (
                <EmptyState
                  message={
                    bn ? 'কোনো অ্যালার্জি যোগ করা হয়নি।' : 'No allergies recorded yet.'
                  }
                />
              ) : (
                <div className="space-y-2">
                  {allergies.map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--danger)] bg-[var(--navbar)] p-3"
                    >
                      <div>
                        <p className="font-bold text-[var(--ink)]">
                          {a.generic.nameEn} / {a.generic.nameBn}
                        </p>
                        {a.reactionNote && (
                          <p className="text-sm text-[var(--muted)]">{a.reactionNote}</p>
                        )}
                      </div>
                      <Button
                        variant="danger"
                        disabled={actionBusy !== null}
                        onClick={() => void handleDeleteAllergy(a.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>{bn ? 'মুছুন' : 'Remove'}</span>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {settings?.role === 'PATIENT' && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[var(--ink)]">
                    {bn ? 'কেয়ারগিভার ইনভাইট কোড' : 'Caregiver Invite Code'}
                  </h2>
                  <p className="text-sm text-[var(--muted)]">
                    {bn
                      ? 'এই ৬ সংখ্যার কোডটি পরিবারের সদস্যকে দিন (২৪ ঘণ্টা মেয়াদ)।'
                      : 'Share this 6-digit code with a family member (valid 24 hours).'}
                  </p>
                </div>
                <Button
                  variant="accent"
                  disabled={actionBusy !== null}
                  onClick={() => void handleGenerateInvite()}
                >
                  {bn ? 'নতুন কোড তৈরি করুন' : 'Generate New Code'}
                </Button>
              </div>
              {generatedCode && (
                <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-[var(--primary)] bg-[var(--navbar)] p-4">
                  <span className="text-3xl font-bold tracking-widest text-[var(--primary)]">
                    {generatedCode}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard?.writeText(generatedCode);
                      setToast({
                        tone: 'safe',
                        message: bn ? 'কোড কপি হয়েছে!' : 'Code copied!',
                      });
                    }}
                  >
                    <Copy className="h-4 w-4" />
                    <span>{bn ? 'কপি' : 'Copy'}</span>
                  </Button>
                </div>
              )}
            </Card>
          )}

          {settings?.role === 'CAREGIVER' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold text-[var(--ink)]">
                {bn ? 'রোগীর ইনভাইট কোড যুক্ত করুন' : 'Redeem Patient Invite Code'}
              </h2>
              <form
                onSubmit={handleRedeemInvite}
                className="grid grid-cols-1 gap-4 md:grid-cols-3"
              >
                <Input
                  id="redeemPhone"
                  label={bn ? 'রোগীর মোবাইল নম্বর' : 'Patient Phone'}
                  placeholder="017XXXXXXXX"
                  value={redeemPhone}
                  onChange={(e) => setRedeemPhone(e.target.value)}
                  required
                />
                <Input
                  id="redeemCode"
                  label={bn ? '৬ সংখ্যার কোড' : '6-digit Code'}
                  placeholder="123456"
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value)}
                  required
                />
                <Input
                  id="redeemRelation"
                  label={bn ? 'সম্পর্ক' : 'Relation'}
                  value={redeemRelation}
                  onChange={(e) => setRedeemRelation(e.target.value)}
                />
                <div className="md:col-span-3">
                  <Button type="submit" variant="primary">
                    {bn ? 'অনুরোধ পাঠান' : 'Send Request'}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {settings?.role !== 'ADMIN' && (
            <Card className="space-y-4">
              <h2 className="text-lg font-bold text-[var(--ink)]">
                {bn ? 'যুক্ত কেয়ার সার্কেল' : 'Connected Care Circle'}
              </h2>
              {links.length === 0 ? (
                <EmptyState
                  message={
                    bn
                      ? 'এখনো কোনো কেয়ারগিভার বা রোগী যুক্ত নেই।'
                      : 'No linked caregivers or patients yet.'
                  }
                />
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
                          {settings?.role === 'PATIENT' ? link.caregiver.phone : link.patient.phone}{' '}
                          • {permLabel(link.permission, bn)} • {linkStatusLabel(link.status, bn)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {settings?.role === 'PATIENT' && link.status === 'pending' && (
                          <>
                            <Button
                              variant="primary"
                              disabled={actionBusy !== null}
                              onClick={() => void handleLinkUpdate(link.id, { status: 'approved' })}
                            >
                              {bn ? 'অনুমোদন' : 'Approve'}
                            </Button>
                            <Button
                              variant="danger"
                              disabled={actionBusy !== null}
                              onClick={() => void handleLinkUpdate(link.id, { status: 'rejected' })}
                            >
                              {bn ? 'বাতিল' : 'Reject'}
                            </Button>
                          </>
                        )}
                        {settings?.role === 'PATIENT' && link.status === 'approved' && (
                          <select
                            aria-label="Caregiver permission"
                            disabled={actionBusy !== null}
                            value={link.permission}
                            onChange={(e) =>
                              void handleLinkUpdate(link.id, {
                                permission: e.target.value as
                                  | 'PRIMARY'
                                  | 'ATTENDANT'
                                  | 'FAMILY_VIEWER',
                              })
                            }
                            className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-2 text-sm text-[var(--ink)]"
                          >
                            <option value="PRIMARY">{permLabel('PRIMARY', bn)}</option>
                            <option value="ATTENDANT">{permLabel('ATTENDANT', bn)}</option>
                            <option value="FAMILY_VIEWER">{permLabel('FAMILY_VIEWER', bn)}</option>
                          </select>
                        )}
                        {link.status === 'approved' && (
                          <Button
                            variant="secondary"
                            disabled={actionBusy !== null}
                            onClick={() => void handleRevokeLink(link.id)}
                          >
                            {bn ? 'সংযোগ বাতিল' : 'Revoke'}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      <Disclaimer variant="card" />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AuthGate>
      <SettingsInner />
    </AuthGate>
  );
}
