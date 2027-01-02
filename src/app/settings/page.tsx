'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  Camera,
  CheckCircle2,
  Copy,
  KeyRound,
  LogOut,
  Plus,
  Search,
  Trash2,
  UserCircle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { CustomSelect } from '@/components/ui/select';
import { Toast } from '@/components/ui/toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { EmptyState } from '@/components/ui/empty';
import { AuthGate } from '@/components/ui/auth-gate';
import { Modal } from '@/components/ui/modal';
import { PushNotificationCard } from '@/components/ui/push-notification-card';
import { AdminTeamSection } from '@/components/settings/admin-team-section';
import { API_URL, apiFetch, ApiError, getStoredToken } from '@/lib/api';
import { roleHomePath, useApp } from '@/lib/app-context';
import {
  ALARM_SOUND_OPTIONS,
  NOTIFICATION_SOUND_OPTIONS,
  playNotificationSound,
  playOfflineAlarmSound,
  stopAlarmSound,
} from '@/lib/alarm';
import { smartFilterAndRank } from '@/lib/smart-search';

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
  hasAvatar?: boolean;
  avatarUpdatedAt?: string | null;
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

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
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
  const [alarmSound, setAlarmSound] = useState('alarm_classic');
  const [notificationSound, setNotificationSound] = useState('soft_chime');
  const [alarmPlaying, setAlarmPlaying] = useState(false);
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

  // Allergies search & add (fuzzy Bangla/English suggestions)
  const [allergyQuery, setAllergyQuery] = useState('');
  const [allergyOptions, setAllergyOptions] = useState<GenericOption[]>([]);
  const [allGenerics, setAllGenerics] = useState<Array<GenericOption & { brandNames: string[] }>>([]);
  const [selectedGeneric, setSelectedGeneric] = useState<GenericOption | null>(null);
  const [reactionNote, setReactionNote] = useState('');
  const [deleteAllergyTarget, setDeleteAllergyTarget] = useState<AllergyRow | null>(null);

  // Profile avatar (client-side cropped & compressed <=300KB, stored in DB via API for all devices)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarObjectUrlRef = useRef<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const revokeAvatarObjectUrl = useCallback(() => {
    if (avatarObjectUrlRef.current) {
      URL.revokeObjectURL(avatarObjectUrlRef.current);
      avatarObjectUrlRef.current = null;
    }
  }, []);

  const fetchServerAvatar = useCallback(
    async (signal?: AbortSignal) => {
      const token = getStoredToken();
      if (!token) return;
      try {
        const res = await fetch(`${API_URL}/api/v1/settings/avatar`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal,
        });
        if (!res.ok) {
          revokeAvatarObjectUrl();
          setAvatarUrl(null);
          return;
        }
        const blob = await res.blob();
        if (signal?.aborted) return;
        revokeAvatarObjectUrl();
        const nextUrl = URL.createObjectURL(blob);
        avatarObjectUrlRef.current = nextUrl;
        setAvatarUrl(nextUrl);
      } catch {
        if (!signal?.aborted) {
          revokeAvatarObjectUrl();
          setAvatarUrl(null);
        }
      }
    },
    [revokeAvatarObjectUrl],
  );

  useEffect(() => {
    return () => revokeAvatarObjectUrl();
  }, [revokeAvatarObjectUrl]);

  useEffect(() => {
    if (!settings?.hasAvatar) {
      revokeAvatarObjectUrl();
      setAvatarUrl(null);
      return;
    }
    const controller = new AbortController();
    void fetchServerAvatar(controller.signal);
    return () => controller.abort();
  }, [settings?.hasAvatar, settings?.avatarUpdatedAt, fetchServerAvatar, revokeAvatarObjectUrl]);

  async function compressAvatarTo300KB(file: File): Promise<Blob> {
    const maxBytes = 300 * 1024;
    const objectUrl = URL.createObjectURL(file);
    let img: HTMLImageElement;
    try {
      img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('load failed'));
        el.src = objectUrl;
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }

    const size = 256;
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = Math.max(0, (img.naturalWidth - side) / 2);
    const sy = Math.max(0, (img.naturalHeight - side) / 2);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    const mimeCandidates: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];
    const qualities = [0.82, 0.72, 0.6, 0.45];
    for (const mime of mimeCandidates) {
      for (const quality of qualities) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), mime, quality),
        );
        if (blob && blob.size > 0 && blob.size <= maxBytes) {
          return blob;
        }
      }
    }
    throw new Error('Could not compress avatar under 300KB');
  }

  async function handleAvatarChange(file: File | null | undefined) {
    if (!file || avatarBusy) return;
    if (!file.type.startsWith('image/')) {
      setToast({
        tone: 'danger',
        message: bn ? 'অনুগ্রহ করে একটি ছবি ফাইল (JPG/PNG/WebP) বেছে নিন।' : 'Please choose an image file (JPG/PNG/WebP).',
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setToast({
        tone: 'danger',
        message: bn ? 'ছবি ১০ MB-এর কম হতে হবে।' : 'Image must be smaller than 10 MB.',
      });
      return;
    }
    setAvatarBusy(true);
    try {
      const compressed = await compressAvatarTo300KB(file);
      const token = getStoredToken();
      if (!token) throw new Error('No auth token');
      const res = await fetch(`${API_URL}/api/v1/settings/avatar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': compressed.type || 'image/webp',
        },
        body: compressed,
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message_bn?: string; message_en?: string };
        data?: { avatar?: { updatedAt?: string } };
      } | null;
      if (!res.ok || !json?.success) {
        throw new Error(
          bn
            ? json?.error?.message_bn || 'ছবি আপলোড করা যায়নি।'
            : json?.error?.message_en || 'Could not upload photo.',
        );
      }
      revokeAvatarObjectUrl();
      const nextUrl = URL.createObjectURL(compressed);
      avatarObjectUrlRef.current = nextUrl;
      setAvatarUrl(nextUrl);
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              hasAvatar: true,
              avatarUpdatedAt: json.data?.avatar?.updatedAt ?? new Date().toISOString(),
            }
          : prev,
      );
      window.dispatchEvent(
        new CustomEvent('carehub-avatar-updated', { detail: { hasAvatar: true } }),
      );
      setToast({
        tone: 'safe',
        message: bn
          ? 'প্রোফাইল ছবি সার্ভারে সংরক্ষণ হয়েছে — সব ডিভাইসে দেখা যাবে!'
          : 'Profile photo saved to server — visible on all devices!',
      });
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof Error && err.message
            ? err.message
            : bn
              ? 'ছবিটি প্রসেস বা আপলোড করা যায়নি।'
              : 'Could not process or upload image.',
      });
    } finally {
      setAvatarBusy(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  }

  async function handleRemoveAvatar() {
    if (avatarBusy) return;
    setAvatarBusy(true);
    try {
      await apiFetch('/api/v1/settings/avatar', { method: 'DELETE' });
      revokeAvatarObjectUrl();
      setAvatarUrl(null);
      setSettings((prev) => (prev ? { ...prev, hasAvatar: false, avatarUpdatedAt: null } : prev));
      window.dispatchEvent(
        new CustomEvent('carehub-avatar-updated', { detail: { hasAvatar: false } }),
      );
      setToast({
        tone: 'safe',
        message: bn ? 'প্রোফাইল ছবি সরানো হয়েছে।' : 'Profile photo removed.',
      });
    } catch {
      setToast({
        tone: 'danger',
        message: bn ? 'ছবি সরানো যায়নি। আবার চেষ্টা করুন।' : 'Could not remove photo. Please try again.',
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  // Load saved notification sound preference & stop alarm if leaving page
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('carehub_notification_sound');
      if (saved) setNotificationSound(saved);
    } catch {
      // ignore storage errors
    }
    return () => stopAlarmSound();
  }, []);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pinTarget, setPinTarget] = useState<{ id: string; name: string } | null>(null);
  const [generatedPin, setGeneratedPin] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);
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
    const isAdmin = settings?.role === 'ADMIN';
    const yr = Number(birthYear.trim());
    const currentYear = new Date().getFullYear();
    if (!isAdmin && (!birthYear.trim() || !Number.isInteger(yr) || yr < 1900 || yr > currentYear)) {
      setToast({
        tone: 'danger',
        message: bn
          ? `অনুগ্রহ করে সঠিক জন্ম সাল দিন (১৯০০ – ${currentYear})।`
          : `Please enter a valid birth year (1900 – ${currentYear}).`,
      });
      return;
    }
    setSaving(true);
    setToast(null);
    try {
      const chronicList = chronicText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const payload = isAdmin
        ? {
            name: name.trim(),
            timezone,
            language: lang,
          }
        : {
            name: name.trim(),
            timezone,
            language: lang,
            emergencyContactPhone: emergencyPhone.trim() || null,
            missedAlertAfterMinutes: Number(missedMinutes) || 30,
            defaultRefillThresholdDays: Number(refillDays) || 3,
            alarmSound,
            bloodGroup: bloodGroup.trim() || null,
            birthYear: yr,
            chronicConditions: chronicList,
            defaultMealTimes: mealTimes,
          };
      const res = await apiFetch<{ success: true; data: { settings: SettingsData } }>(
        '/api/v1/settings',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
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
    if (actionBusy) return;
    setActionBusy('invite-redeem');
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
    } finally {
      setActionBusy(null);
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

  async function ensureGenericsLoaded(): Promise<Array<GenericOption & { brandNames: string[] }>> {
    if (allGenerics.length > 0) return allGenerics;
    const res = await apiFetch<{
      success: true;
      data: {
        items: Array<{
          name_en?: string;
          name_bn?: string;
          ingredients?: GenericOption[];
        }>;
      };
    }>('/api/v1/medicines/search?limit=100');
    const map = new Map<string, GenericOption & { brandNames: string[] }>();
    for (const brand of res.data.items || []) {
      const bNames = [brand.name_en, brand.name_bn].filter(Boolean) as string[];
      for (const ing of brand.ingredients || []) {
        const existing = map.get(ing.generic_id);
        if (existing) {
          existing.brandNames.push(...bNames);
        } else {
          map.set(ing.generic_id, {
            generic_id: ing.generic_id,
            name_en: ing.name_en,
            name_bn: ing.name_bn,
            brandNames: [...bNames],
          });
        }
      }
    }
    const list = Array.from(map.values());
    setAllGenerics(list);
    return list;
  }

  async function handleSearchAllergyGeneric(overrideQuery?: string) {
    const raw = (overrideQuery ?? allergyQuery).trim();
    if (!raw) {
      setAllergyOptions([]);
      return;
    }
    try {
      const list = await ensureGenericsLoaded();
      const ranked = smartFilterAndRank(list, raw, (g) => [
        g.name_en,
        g.name_bn,
        ...g.brandNames.slice(0, 6),
      ]);
      if (ranked.length > 0) {
        setAllergyOptions(ranked.slice(0, 12));
        return;
      }
      // Fallback to server search if not in initial cached page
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
    if (!settings || !selectedGeneric || actionBusy) return;
    setActionBusy('allergy-add');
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
    } finally {
      setActionBusy(null);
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
    setPwError(null);
    setPwSuccess(null);

    if (!currentPassword) {
      setPwError(
        bn
          ? 'বর্তমান পাসওয়ার্ড / অস্থায়ী PIN দিন।'
          : 'Please enter your current password or temporary PIN.',
      );
      return;
    }
    if (newPassword.length < 6) {
      setPwError(
        bn
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'New password must be at least 6 characters.',
      );
      return;
    }
    if (currentPassword === newPassword) {
      setPwError(
        bn
          ? 'নতুন পাসওয়ার্ড বর্তমান পাসওয়ার্ডের চেয়ে আলাদা হতে হবে।'
          : 'New password must be different from your current password.',
      );
      return;
    }

    setPwSubmitting(true);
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
      const msg = bn ? 'পাসওয়ার্ড পরিবর্তন সম্পন্ন হয়েছে!' : 'Password changed successfully!';
      setPwSuccess(msg);
      setToast({
        tone: 'safe',
        message: msg,
      });
      void loadAll();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.code === 'WRONG_CURRENT_PASSWORD'
            ? bn
              ? 'বর্তমান পাসওয়ার্ড সঠিক নয়! সঠিক পাসওয়ার্ড না দিলে পরিবর্তন করা যাবে না।'
              : 'Current password is incorrect. Password was not changed.'
            : bn
              ? err.messageBn
              : err.messageEn
          : bn
            ? 'পাসওয়ার্ড বদলানো যায়নি।'
            : 'Could not change password.';
      setPwError(msg);
      setToast({
        tone: 'danger',
        message: msg,
      });
    } finally {
      setPwSubmitting(false);
    }
  }

  async function handleResetPatientPin() {
    if (!pinTarget) return;
    setPinBusy(true);
    try {
      const res = await apiFetch<{ success: true; data: { temporaryPin: string } }>(
        `/api/v1/patients/${pinTarget.id}/reset-pin`,
        { method: 'PATCH', body: JSON.stringify({}) },
      );
      setGeneratedPin(res.data.temporaryPin);
      setToast({
        tone: 'safe',
        message: bn ? 'নতুন অস্থায়ী PIN তৈরি হয়েছে।' : 'New temporary PIN generated.',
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
              ? 'PIN রিসেট করা যায়নি।'
              : 'Could not reset PIN.',
      });
    } finally {
      setPinBusy(false);
    }
  }

  async function handleLogout() {
    if (actionBusy) return;
    setActionBusy('logout');
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // clear local session regardless
    } finally {
      setActionBusy(null);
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
      {/* Clean Profile Overview Card (linked from Navbar "প্রোফাইল") */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <div className="shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={settings?.name || user?.name || 'Profile'}
                  className="h-20 w-20 rounded-full border-2 border-[var(--accent)] object-cover"
                />
              ) : (
                <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-[var(--primary)] text-white">
                  <UserCircle className="h-12 w-12" strokeWidth={1.75} />
                </span>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleAvatarChange(e.target.files?.[0])}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-bold text-[var(--ink)] sm:text-[28px]">
                  {settings?.name || user?.name}
                </h1>
                <span className="inline-flex items-center rounded-full bg-[var(--accent)] px-3 py-0.5 text-sm font-bold text-white">
                  {roleLabel(settings?.role ?? user?.role, bn)}
                </span>
              </div>
              <p className="text-base font-medium text-[var(--muted)] tabular-nums">
                {settings?.phone}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-white disabled:opacity-60"
                >
                  <Camera className="h-4 w-4" strokeWidth={2} />
                  <span>
                    {avatarBusy
                      ? bn
                        ? 'আপলোড হচ্ছে...'
                        : 'Uploading...'
                      : avatarUrl
                        ? bn
                          ? 'ছবি বদলান'
                          : 'Change Photo'
                        : bn
                          ? 'ছবি যোগ করুন'
                          : 'Add Photo'}
                  </span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    disabled={avatarBusy}
                    onClick={() => void handleRemoveAvatar()}
                    className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-4 text-sm font-semibold text-[var(--danger)] transition-colors hover:bg-[var(--danger)] hover:text-white disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2} />
                    <span>{bn ? 'ছবি মুছুন' : 'Remove'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {user && !mustReset && (
              <Link
                href={roleHomePath(user.role)}
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-4 py-2.5 text-base font-medium text-[var(--ink)] transition-[color,background-color,border-color,transform,opacity] duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
              >
                {bn ? 'ড্যাশবোর্ডে ফিরুন' : 'Back to Dashboard'}
              </Link>
            )}
            <Button
              variant="danger"
              className="rounded-full"
              disabled={actionBusy === 'logout'}
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-4 w-4" />
              <span>{bn ? 'লগআউট' : 'Logout'}</span>
            </Button>
          </div>
        </div>
      </section>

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
        {pwError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-4 py-3 text-sm font-semibold text-[var(--danger)]"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="flex-1 leading-relaxed">{pwError}</span>
          </div>
        )}
        {pwSuccess && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-4 py-3 text-sm font-semibold text-[var(--safe)]"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="flex-1 leading-relaxed">{pwSuccess}</span>
          </div>
        )}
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
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (pwError) setPwError(null);
                }}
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
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (pwError) setPwError(null);
                }}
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
            <Button type="submit" variant="accent" disabled={pwSubmitting} className="rounded-full px-6">
              {pwSubmitting
                ? bn
                  ? 'যাচাই হচ্ছে...'
                  : 'Verifying...'
                : bn
                  ? 'পাসওয়ার্ড আপডেট করুন'
                  : 'Update Password'}
            </Button>
          </div>
        </form>
      </Card>

      {!mustReset && (
        <>
          <Card className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {settings?.role === 'ADMIN'
                ? bn
                  ? 'অ্যাডমিন প্রোফাইল সেটিংস'
                  : 'Admin Profile Settings'
                : bn
                  ? 'প্রোফাইল ও অ্যালার্ম সেটিংস'
                  : 'Profile & Alarm Settings'}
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
                <span className="text-sm font-medium text-[var(--ink)]">
                  {bn ? 'টাইমজোন' : 'Timezone'}
                </span>
                <CustomSelect
                  fullWidth
                  ariaLabel={bn ? 'টাইমজোন' : 'Timezone'}
                  value={timezone}
                  onChange={setTimezone}
                  options={TIMEZONES.map((tz) => ({ value: tz, label: tz }))}
                />
              </div>
              {settings?.role !== 'ADMIN' && (
                <>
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
                    label={bn ? 'জন্ম সাল *' : 'Birth Year *'}
                    placeholder="1965"
                    value={birthYear}
                    onChange={(e) => setBirthYear(e.target.value)}
                    required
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
                  {/* Separate Alarm Sound (Loud, Mobile-style long ring) & Notification Sound (Gentle short chime) */}
                  <div className="flex flex-col gap-1.5 md:col-span-2">
                    <span className="text-sm font-semibold text-[var(--ink)]">
                      {bn
                        ? 'অ্যালার্ম সাউন্ড (মোবাইলের মতো জোরালো ও লম্বা রিং)'
                        : 'Alarm Sound (Loud, Long Ring)'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <div className="min-w-[220px] flex-1">
                        <CustomSelect
                          fullWidth
                          ariaLabel={bn ? 'অ্যালার্ম সাউন্ড' : 'Alarm Sound'}
                          value={alarmSound}
                          onChange={setAlarmSound}
                          options={ALARM_SOUND_OPTIONS.map((o) => ({
                            value: o.value,
                            label: bn ? o.labelBn : o.labelEn,
                          }))}
                        />
                      </div>
                      <Button
                        type="button"
                        variant={alarmPlaying ? 'danger' : 'accent'}
                        className="rounded-full px-5"
                        onClick={() => {
                          if (alarmPlaying) {
                            stopAlarmSound();
                            setAlarmPlaying(false);
                          } else {
                            setAlarmPlaying(true);
                            playOfflineAlarmSound(alarmSound, 10, () => setAlarmPlaying(false));
                          }
                        }}
                      >
                        {alarmPlaying ? (
                          <>
                            <VolumeX className="h-4 w-4" />
                            <span>{bn ? 'বন্ধ করুন' : 'Stop'}</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-4 w-4" />
                            <span>{bn ? 'অ্যালার্ম টেস্ট' : 'Test Alarm'}</span>
                          </>
                        )}
                      </Button>
                    </div>
                    <p className="text-sm text-[var(--muted)]">
                      {bn
                        ? 'ব্রাউজার ট্যাব খোলা থাকলে ১০ সেকেন্ড ধরে জোরালো অ্যালার্ম বাজবে (ট্যাব পুরো বন্ধ থাকলে ওয়েবসাইটে ব্যাকগ্রাউন্ড অ্যালার্ম বাজে না)।'
                        : 'Rings loudly for 10 seconds while the browser tab is open (closed tabs require a native mobile app for OS alarms).'}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5 md:col-span-2">
                    <span className="text-sm font-semibold text-[var(--ink)]">
                      {bn
                        ? 'নোটিফিকেশন সাউন্ড (সাধারণ মৃদু টোন)'
                        : 'Notification Sound (Gentle Short Chime)'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <div className="min-w-[220px] flex-1">
                        <CustomSelect
                          fullWidth
                          ariaLabel={bn ? 'নোটিফিকেশন সাউন্ড' : 'Notification Sound'}
                          value={notificationSound}
                          onChange={(val) => {
                            setNotificationSound(val);
                            try {
                              window.localStorage.setItem('carehub_notification_sound', val);
                            } catch {
                              // ignore storage errors
                            }
                          }}
                          options={NOTIFICATION_SOUND_OPTIONS.map((o) => ({
                            value: o.value,
                            label: bn ? o.labelBn : o.labelEn,
                          }))}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        className="rounded-full px-5"
                        onClick={() => playNotificationSound(notificationSound)}
                      >
                        <Bell className="h-4 w-4" />
                        <span>{bn ? 'নোটিফিকেশন টেস্ট' : 'Test Tone'}</span>
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <p className="text-sm font-semibold text-[var(--ink)]">
                      {bn ? 'খাবারের স্বাভাবিক সময় (ঐচ্ছিক)' : 'Default Meal Times (optional)'}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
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
                </>
              )}
              <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                <Button type="submit" variant="accent" className="rounded-full px-6" disabled={saving}>
                  {saving
                    ? bn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : bn
                      ? 'সেটিংস সেভ করুন'
                      : 'Save Settings'}
                </Button>
                {settings?.role === 'ADMIN' && (
                  <>
                    <Link
                      href="/admin"
                      className="inline-flex min-h-[48px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)]"
                    >
                      {bn ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin Dashboard'}
                    </Link>
                    <Link
                      href="/admin/catalog"
                      className="inline-flex min-h-[48px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)]"
                    >
                      {bn ? 'ক্যাটালগ ও ইউজার' : 'Catalog & Users'}
                    </Link>
                  </>
                )}
              </div>
            </form>
          </Card>

          {settings?.role !== 'ADMIN' && <PushNotificationCard />}

          {settings?.role === 'ADMIN' && (
            <AdminTeamSection
              currentUserId={settings.id}
              bn={bn}
              onToast={setToast}
            />
          )}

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
                      ? 'ওষুধ বা জেনেরিক খুঁজুন...'
                      : 'Search medicine/generic...'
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
                      className={`flex min-h-[48px] w-full cursor-pointer items-center px-4 py-2 text-left text-base font-medium transition-colors ${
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
                  <Button type="submit" variant="accent" disabled={actionBusy === 'allergy-add'}>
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
                        onClick={() => setDeleteAllergyTarget(a)}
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
                    onClick={async () => {
                      const ok = await copyTextSafe(generatedCode);
                      setToast({
                        tone: ok ? 'safe' : 'danger',
                        message: ok
                          ? bn
                            ? 'কোড কপি হয়েছে!'
                            : 'Code copied!'
                          : bn
                            ? 'কপি করা যায়নি, নিজে কপি করুন।'
                            : 'Could not copy automatically.',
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
                  <Button
                    type="submit"
                    variant="accent"
                    className="rounded-full px-6"
                    disabled={actionBusy === 'invite-redeem'}
                  >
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
                          <CustomSelect
                            ariaLabel="Caregiver permission"
                            disabled={actionBusy !== null}
                            value={link.permission}
                            onChange={(val) =>
                              void handleLinkUpdate(link.id, {
                                permission: val as 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER',
                              })
                            }
                            options={[
                              { value: 'PRIMARY', label: permLabel('PRIMARY', bn) },
                              { value: 'ATTENDANT', label: permLabel('ATTENDANT', bn) },
                              { value: 'FAMILY_VIEWER', label: permLabel('FAMILY_VIEWER', bn) },
                            ]}
                          />
                        )}
                        {settings?.role === 'CAREGIVER' &&
                          link.status === 'approved' &&
                          link.permission === 'PRIMARY' && (
                            <Button
                              variant="secondary"
                              className="rounded-full px-4"
                              onClick={() => {
                                setGeneratedPin(null);
                                setPinTarget({ id: link.patient.id, name: link.patient.name });
                              }}
                            >
                              <KeyRound className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                              <span>{bn ? 'PIN রিসেট' : 'Reset PIN'}</span>
                            </Button>
                          )}
                        {settings?.role === 'CAREGIVER' && link.status === 'approved' && (
                          <Link
                            href={`/caregiver/patients/${link.patient.id}`}
                            className="inline-flex min-h-[48px] items-center rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary)]"
                          >
                            {bn ? 'বিস্তারিত দেখুন' : 'View Patient'}
                          </Link>
                        )}
                        {link.status === 'approved' && (
                          <Button
                            variant="secondary"
                            className="rounded-full px-4"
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

      <Modal
        open={Boolean(pinTarget)}
        title={bn ? 'রোগীর PIN রিসেট করুন' : 'Reset Patient PIN'}
        onClose={() => {
          setPinTarget(null);
          setGeneratedPin(null);
        }}
      >
        <div className="space-y-4">
          {!generatedPin ? (
            <>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                {bn
                  ? `${pinTarget?.name ?? 'রোগী'}-এর জন্য নতুন অস্থায়ী PIN তৈরি করলে পুরনো সব সেশন লগআউট হয়ে যাবে এবং নিরাপত্তা নোটিশ পাঠানো হবে।`
                  : `Generating a new temporary PIN for ${pinTarget?.name ?? 'this patient'} revokes all existing sessions and sends a security notice.`}
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  variant="secondary"
                  className="rounded-full px-5"
                  onClick={() => setPinTarget(null)}
                >
                  {bn ? 'বাতিল' : 'Cancel'}
                </Button>
                <Button
                  variant="danger"
                  className="rounded-full px-5"
                  disabled={pinBusy}
                  onClick={() => void handleResetPatientPin()}
                >
                  {pinBusy ? (bn ? 'রিসেট হচ্ছে...' : 'Resetting...') : bn ? 'রিসেট নিশ্চিত করুন' : 'Confirm Reset'}
                </Button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-4 text-center">
                <p className="text-xs font-semibold text-[var(--muted)]">
                  {bn ? 'নতুন অস্থায়ী PIN' : 'New Temporary PIN'}
                </p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-widest text-[var(--ink)] tabular-nums">
                  {generatedPin}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="secondary"
                  className="rounded-full px-5"
                  onClick={async () => {
                    const ok = await copyTextSafe(generatedPin);
                    setToast({
                      tone: ok ? 'safe' : 'danger',
                      message: ok
                        ? bn
                          ? 'PIN কপি হয়েছে!'
                          : 'PIN copied!'
                        : bn
                          ? 'কপি করা যায়নি, নিজে কপি করুন।'
                          : 'Could not copy automatically.',
                    });
                  }}
                >
                  <Copy className="h-4 w-4" strokeWidth={1.75} />
                  <span>{bn ? 'কপি করুন' : 'Copy'}</span>
                </Button>
                <Button
                  variant="primary"
                  className="rounded-full px-6"
                  onClick={() => {
                    setPinTarget(null);
                    setGeneratedPin(null);
                  }}
                >
                  {bn ? 'বন্ধ করুন' : 'Done'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteAllergyTarget)}
        title={bn ? 'অ্যালার্জি মুছে ফেলুন?' : 'Remove Allergy?'}
        onClose={() => setDeleteAllergyTarget(null)}
      >
        {deleteAllergyTarget && (
          <div className="space-y-4">
            <p className="text-base text-[var(--ink)]">
              {bn
                ? `আপনি কি "${deleteAllergyTarget.generic.nameBn} (${deleteAllergyTarget.generic.nameEn})" অ্যালার্জি তালিকা থেকে মুছে ফেলতে চান?`
                : `Are you sure you want to remove "${deleteAllergyTarget.generic.nameEn}" from your allergy list?`}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                className="rounded-full px-5"
                onClick={() => setDeleteAllergyTarget(null)}
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </Button>
              <Button
                type="button"
                variant="danger"
                className="rounded-full px-5"
                disabled={actionBusy !== null}
                onClick={() => {
                  const id = deleteAllergyTarget.id;
                  setDeleteAllergyTarget(null);
                  void handleDeleteAllergy(id);
                }}
              >
                {bn ? 'হ্যাঁ, মুছুন' : 'Yes, remove'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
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
