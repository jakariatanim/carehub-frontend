'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Flame,
  PackagePlus,
  Phone,
  Pill,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum, fmtUnit, formatMedicineName, friendlyZone } from '@/lib/patient-format';
import { smartFilterAndRank } from '@/lib/smart-search';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { VitalsPanel } from '@/components/vitals';
import { PrescriptionWizard } from '@/components/prescription';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { Toast } from '@/components/ui/toast';

interface LinkItem {
  id: string;
  permission: 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER';
  status: string;
  patient: { id: string; name: string; phone: string; timezone: string; bloodGroup?: string | null };
}

interface DoseItem {
  id: string;
  scheduleId: string;
  status: 'pending' | 'taken' | 'taken_late' | 'skipped' | 'missed' | 'cancelled';
  scheduledAt: string;
  skipReason: string | null;
  schedule?: {
    id?: string;
    nameEn?: string;
    nameBn?: string;
    company?: string | null;
    dosageQty?: number;
    dosageUnit?: string;
    scheduleType?: string;
    pillColor?: string | null;
    stockCount?: number | null;
  };
}

interface TodaySummary {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number;
  streakDays: number;
}

interface PatientCardInfo {
  name: string;
  bloodGroup: string | null;
  emergencyContactPhone: string | null;
  chronicConditions: string[];
  allergyCount: number;
}

interface ScheduleItem {
  id: string;
  customName: string | null;
  dosageQty: number;
  dosageUnit: string;
  scheduleType: string;
  stockCount: number | null;
  status: 'active' | 'completed' | 'stopped';
  brand: { id: string; nameEn: string; nameBn: string; company: string } | null;
}

interface AllergyItem {
  id: string;
  reactionNote: string | null;
  generic: { id: string; nameEn: string; nameBn: string; category: string };
}

interface GenericOption {
  generic_id: string;
  name_en: string;
  name_bn: string;
}

function scheduleTypeLabel(type: string, bn: boolean): string {
  if (type === 'prn') return bn ? 'দরকার হলে খাবেন' : 'As needed';
  if (type === 'meal_relative') return bn ? 'খাবারের আগে/পরে' : 'Meal relative';
  return bn ? 'নির্দিষ্ট সময়' : 'Fixed time';
}

function CaregiverPatientDetailInner({ patientId }: { patientId: string }) {
  const { user, lang, refreshUnreadCount } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [link, setLink] = useState<LinkItem | null>(null);
  const [doses, setDoses] = useState<DoseItem[]>([]);
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [patientCard, setPatientCard] = useState<PatientCardInfo | null>(null);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [schedulesFailed, setSchedulesFailed] = useState(false);
  const [allergies, setAllergies] = useState<AllergyItem[]>([]);
  const [allergiesFailed, setAllergiesFailed] = useState(false);
  const [allergyBusy, setAllergyBusy] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  const [skipTarget, setSkipTarget] = useState<DoseItem | null>(null);
  const [skipReason, setSkipReason] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<{
    doseId: string;
    status: 'taken' | 'taken_late';
    medicineName: string;
  } | null>(null);

  const [restockTarget, setRestockTarget] = useState<ScheduleItem | null>(null);
  const [restockAdd, setRestockAdd] = useState('30');
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'active' | 'stopped'>('all');

  const [allergyQuery, setAllergyQuery] = useState('');
  const [allergyOptions, setAllergyOptions] = useState<GenericOption[]>([]);
  const [allergySearched, setAllergySearched] = useState(false);
  const [selectedGeneric, setSelectedGeneric] = useState<GenericOption | null>(null);
  const [reactionNote, setReactionNote] = useState('');
  const [deleteAllergyTarget, setDeleteAllergyTarget] = useState<AllergyItem | null>(null);
  const [openPanel, setOpenPanel] = useState<'doses' | 'schedules' | 'allergies' | 'vitals' | null>(null);
  const [patientAvatarUrl, setPatientAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    const syncAvatar = () => {
      try {
        setPatientAvatarUrl(window.localStorage.getItem(`carehub_avatar_${patientId}`));
      } catch {
        setPatientAvatarUrl(null);
      }
    };
    syncAvatar();
    window.addEventListener('carehub-avatar-updated', syncAvatar);
    window.addEventListener('storage', syncAvatar);
    return () => {
      window.removeEventListener('carehub-avatar-updated', syncAvatar);
      window.removeEventListener('storage', syncAvatar);
    };
  }, [patientId]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userMustChangePw = Boolean(user?.mustChangePassword);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!userId || userRole !== 'CAREGIVER' || userMustChangePw) {
        if (!silent) setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [linksRes, dosesRes, schedRes, allergyRes] = await Promise.all([
          apiFetch<{ success: true; data: { links: LinkItem[] } }>('/api/v1/links'),
          apiFetch<{
            success: true;
            data: {
              doses: DoseItem[];
              summary?: TodaySummary;
              patientCard?: PatientCardInfo;
            };
          }>(`/api/v1/patients/${patientId}/doses/today`),
          apiFetch<{ success: true; data: { schedules: ScheduleItem[] } }>(
            `/api/v1/patients/${patientId}/schedules`,
          ).catch(() => null),
          apiFetch<{ success: true; data: { allergies: AllergyItem[] } }>(
            `/api/v1/patients/${patientId}/allergies`,
          ).catch(() => null),
        ]);
        const matched =
          linksRes.data.links.find((l) => l.status === 'approved' && l.patient?.id === patientId) ??
          null;
        setLink(matched);
        setDoses(dosesRes.data.doses ?? []);
        setSummary(dosesRes.data.summary ?? null);
        setPatientCard(dosesRes.data.patientCard ?? null);
        if (schedRes) {
          setSchedules(schedRes.data.schedules ?? []);
          setSchedulesFailed(false);
        } else {
          setSchedulesFailed(true);
        }
        if (allergyRes) {
          setAllergies(allergyRes.data.allergies ?? []);
          setAllergiesFailed(false);
        } else {
          setAllergiesFailed(true);
        }
      } catch (err) {
        if (silent) return;
        const l = langRef.current;
        setError(
          err instanceof ApiError
            ? l === 'bn'
              ? err.messageBn
              : err.messageEn
            : t(l, 'errorGeneric'),
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [patientId, userId, userRole, userMustChangePw],
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useLiveEvents(Boolean(userId && userRole === 'CAREGIVER' && !userMustChangePw), (ev) => {
    if (ev.event === 'dose_updated' || ev.event === 'alerts_updated' || ev.event === 'poll_tick') {
      void loadAll(true);
    }
  });

  const isPrimary = link?.permission === 'PRIMARY';
  const isViewer = link?.permission === 'FAMILY_VIEWER';
  const canLogDose = link?.permission === 'PRIMARY' || link?.permission === 'ATTENDANT';

  async function updateDose(
    doseId: string,
    status: 'taken' | 'taken_late' | 'skipped' | 'undo',
    options?: { skipReason?: string; confirm?: boolean; medicineName?: string },
  ) {
    setBusyId(doseId);
    try {
      await apiFetch(`/api/v1/doses/${doseId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(options?.skipReason ? { skipReason: options.skipReason } : {}),
          ...(options?.confirm ? { confirm: true } : {}),
        }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll(true);
      void refreshUnreadCount();
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'DOUBLE_TAP_GUARD' &&
        (status === 'taken' || status === 'taken_late')
      ) {
        setConfirmTarget({
          doseId,
          status,
          medicineName: options?.medicineName || (bn ? 'ওষুধ' : 'Medicine'),
        });
      } else {
        setToast({
          message:
            err instanceof ApiError
              ? bn
                ? err.messageBn
                : err.messageEn
              : t(lang, 'errorGeneric'),
          tone: 'danger',
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSkipSubmit(e: FormEvent) {
    e.preventDefault();
    if (!skipTarget) return;
    const tgt = skipTarget;
    setSkipTarget(null);
    await updateDose(tgt.id, 'skipped', { skipReason: skipReason.trim() });
    setSkipReason('');
  }

  async function handleRestockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!restockTarget) return;
    const addCount = Number(restockAdd);
    if (!Number.isFinite(addCount) || addCount <= 0) return;
    setBusyId(restockTarget.id);
    try {
      await apiFetch(`/api/v1/schedules/${restockTarget.id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ add_count: addCount }),
      });
      setRestockTarget(null);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll(true);
      void refreshUnreadCount();
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
          tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSearchAllergyGeneric(overrideQuery?: string) {
    const raw = (overrideQuery ?? allergyQuery).trim();
    if (!raw) {
      setAllergyOptions([]);
      setAllergySearched(false);
      return;
    }
    try {
      const res = await apiFetch<{
        success: true;
        data: { items: Array<{ name_en?: string; name_bn?: string; ingredients?: GenericOption[] }> };
      }>(`/api/v1/medicines/search?q=${encodeURIComponent(raw)}&limit=15`);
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
      if (map.size > 0) {
        const ranked = smartFilterAndRank(Array.from(map.values()), raw, (g) => [
          g.name_en,
          g.name_bn,
          ...g.brandNames.slice(0, 6),
        ]);
        setAllergyOptions(ranked.length > 0 ? ranked.slice(0, 12) : Array.from(map.values()).slice(0, 12));
        setAllergySearched(true);
        return;
      }
      // Fuzzy fallback across catalog if server search returns empty (handles typos)
      const fallbackRes = await apiFetch<{
        success: true;
        data: { items: Array<{ name_en?: string; name_bn?: string; ingredients?: GenericOption[] }> };
      }>('/api/v1/medicines/search?limit=100');
      const poolMap = new Map<string, GenericOption & { brandNames: string[] }>();
      for (const brand of fallbackRes.data.items || []) {
        const bNames = [brand.name_en, brand.name_bn].filter(Boolean) as string[];
        for (const ing of brand.ingredients || []) {
          const existing = poolMap.get(ing.generic_id);
          if (existing) {
            existing.brandNames.push(...bNames);
          } else {
            poolMap.set(ing.generic_id, {
              generic_id: ing.generic_id,
              name_en: ing.name_en,
              name_bn: ing.name_bn,
              brandNames: [...bNames],
            });
          }
        }
      }
      setAllergyOptions(
        smartFilterAndRank(Array.from(poolMap.values()), raw, (g) => [
          g.name_en,
          g.name_bn,
          ...g.brandNames.slice(0, 6),
        ]).slice(0, 12),
      );
      setAllergySearched(true);
    } catch {
      setToast({
        message: bn ? 'জেনেরিক খুঁজতে সমস্যা হয়েছে।' : 'Could not search generics.',
        tone: 'danger',
      });
    }
  }

  // Live instant allergy generic suggestions from the 1st typed character
  useEffect(() => {
    const trimmed = allergyQuery.trim();
    if (!trimmed) {
      setAllergyOptions([]);
      setAllergySearched(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void handleSearchAllergyGeneric(trimmed);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [allergyQuery]);

  async function handleAddAllergy(e: FormEvent) {
    e.preventDefault();
    if (!selectedGeneric || allergyBusy) return;
    setAllergyBusy(true);
    try {
      await apiFetch(`/api/v1/patients/${patientId}/allergies`, {
        method: 'POST',
        body: JSON.stringify({
          genericId: selectedGeneric.generic_id,
          reactionNote: reactionNote.trim() || undefined,
        }),
      });
      setSelectedGeneric(null);
      setAllergyQuery('');
      setAllergyOptions([]);
      setAllergySearched(false);
      setReactionNote('');
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll(true);
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
        tone: 'danger',
      });
    } finally {
      setAllergyBusy(false);
    }
  }

  async function handleDeleteAllergy(allergyId: string) {
    if (allergyBusy) return;
    setAllergyBusy(true);
    try {
      await apiFetch(`/api/v1/patients/${patientId}/allergies/${allergyId}`, {
        method: 'DELETE',
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll(true);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setAllergyBusy(false);
    }
  }

  const softCard = 'border border-[var(--border)] bg-[var(--card)]';
  const filteredSchedules = schedules.filter((s) => {
    if (scheduleFilter === 'active') return s.status === 'active';
    if (scheduleFilter === 'stopped') return s.status !== 'active';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Calm hero band matching CareHub Patient Today & Caregiver Dashboard */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/caregiver/dashboard"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--navbar)]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            <span>{t(lang, 'backToDashboard')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {link && (
              <a
                href={`tel:${patientCard?.emergencyContactPhone || link.patient.phone}`}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--tint-emerald)] px-4 text-sm font-semibold text-[var(--accent)] transition-colors duration-150 hover:bg-[var(--accent)] hover:text-white"
              >
                <Phone className="h-4 w-4" strokeWidth={1.75} />
                <span>{bn ? 'কল' : 'Call'}</span>
              </a>
            )}
            {isPrimary && (
              <button
                type="button"
                onClick={() => setShowWizard(true)}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] active:translate-y-0"
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} />
                <span>{t(lang, 'addPrescriptionBtn')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3.5">
          {patientAvatarUrl ? (
            <img
              src={patientAvatarUrl}
              alt={link ? (bn ? link.patient.name.replace(/\s*\(ডেমো\)/g, '') : link.patient.name) : 'Patient'}
              className="h-14 w-14 shrink-0 rounded-full border-2 border-[var(--accent)] object-cover"
            />
          ) : (
            <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--jewel-indigo)] text-xl font-bold text-white">
              {link
                ? (bn ? link.patient.name.replace(/\s*\(ডেমো\)/g, '') : link.patient.name).trim()[0] ?? (
                    <UserCheck className="h-6 w-6" strokeWidth={1.75} />
                  )
                : (
                    <UserCheck className="h-6 w-6" strokeWidth={1.75} />
                  )}
            </span>
          )}
          <div className="min-w-0 space-y-1">
            <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
              {link ? (bn ? link.patient.name.replace(/\s*\(ডেমো\)/g, '') : link.patient.name) : bn ? 'রোগী' : 'Patient'}
            </h1>
            {link && (
              <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                {link.patient.phone} · {friendlyZone(link.patient.timezone, bn)}
                {patientCard?.bloodGroup ? ` · ${patientCard.bloodGroup}` : ''}
                {patientCard && patientCard.allergyCount > 0
                  ? ` · ${bn ? `অ্যালার্জি ${fmtNum(patientCard.allergyCount, bn)}টি` : `${patientCard.allergyCount} allergy`}`
                  : ''}
              </p>
            )}
          </div>
        </div>

        {/* Rich jewel-toned summary tiles matching homepage & Patient Today */}
        {!loading && !error && summary && (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-3.5 rounded-2xl bg-[var(--jewel-emerald)] px-5 py-4 text-white">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <Check className="h-5 w-5" strokeWidth={2.2} />
              </span>
              <div>
                <p className="text-sm font-semibold text-white/95">
                  {bn ? 'আজকের অগ্রগতি' : "Today's progress"}
                </p>
                <p className="text-2xl leading-tight font-bold tabular-nums">
                  {fmtNum(summary.taken, bn)} / {fmtNum(summary.total, bn)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-2xl bg-[var(--jewel-amber)] px-5 py-4 text-white">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <Flame className="h-5 w-5" strokeWidth={2} />
              </span>
              <div>
                <p className="text-sm font-semibold text-white/95">{bn ? 'ধারাবাহিকতা' : 'Streak'}</p>
                <p className="text-2xl leading-tight font-bold tabular-nums">
                  {fmtNum(summary.streakDays, bn)} {bn ? 'দিন' : 'days'}
                </p>
              </div>
            </div>

            <div
              className={`flex items-center gap-3.5 rounded-2xl px-5 py-4 text-white ${
                summary.missed > 0 ? 'bg-[var(--jewel-rose)]' : 'bg-[var(--jewel-teal)]'
              }`}
            >
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <Clock className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm tabular-nums">
                <span>
                  <span className="font-semibold text-white/95">{bn ? 'বাকি' : 'Due'}</span>{' '}
                  <strong className="text-lg font-bold">{fmtNum(summary.pending, bn)}</strong>
                </span>
                <span>
                  <span className="font-semibold text-white/95">{bn ? 'মিসড' : 'Missed'}</span>{' '}
                  <strong className="text-lg font-bold">{fmtNum(summary.missed, bn)}</strong>
                </span>
                <span>
                  <span className="font-semibold text-white/95">{bn ? 'বাদ' : 'Skipped'}</span>{' '}
                  <strong className="text-lg font-bold">{fmtNum(summary.skipped, bn)}</strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {loading ? (
        <div className={`overflow-hidden rounded-3xl p-6 ${softCard}`}>
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadAll()} />
      ) : (
        <div className="space-y-6">
          {/* Clean 2x2 action box buttons — open right-sized popups */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setOpenPanel('doses')}
              className="group flex min-h-[124px] cursor-pointer items-center justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-left transition-colors duration-150 hover:border-[var(--primary)]"
            >
              <div className="flex min-w-0 items-center gap-4">
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-indigo)] text-[var(--primary)]">
                  <CalendarClock className="h-6 w-6" strokeWidth={2} />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[19px] font-bold text-[var(--ink)]">
                    {t(lang, 'todayDosesTitle')}
                  </h2>
                  <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                    {summary
                      ? bn
                        ? `${fmtNum(summary.taken, true)} / ${fmtNum(summary.total, true)} নেওয়া · ${fmtNum(summary.pending, true)} বাকি`
                        : `${summary.taken} / ${summary.total} taken · ${summary.pending} due`
                      : bn
                        ? 'আজকের ডোজ দেখুন ও আপডেট করুন'
                        : "View and log today's doses"}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--primary)]" />
            </button>

            <button
              type="button"
              onClick={() => setOpenPanel('schedules')}
              className="group flex min-h-[124px] cursor-pointer items-center justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-left transition-colors duration-150 hover:border-[var(--jewel-teal)]"
            >
              <div className="flex min-w-0 items-center gap-4">
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-teal)] text-[var(--jewel-teal)]">
                  <Pill className="h-6 w-6" strokeWidth={2} />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[19px] font-bold text-[var(--ink)]">
                    {bn ? 'চলমান ওষুধ ও স্টক' : 'Schedules & stock'}
                  </h2>
                  <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                    {bn
                      ? `${fmtNum(schedules.length, true)}টি ওষুধ · রিস্টক ও স্ট্যাটাস`
                      : `${schedules.length} medicine(s) · restock & status`}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--jewel-teal)]" />
            </button>

            <button
              type="button"
              onClick={() => setOpenPanel('allergies')}
              className="group flex min-h-[124px] cursor-pointer items-center justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-left transition-colors duration-150 hover:border-[var(--danger)]"
            >
              <div className="flex min-w-0 items-center gap-4">
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-rose)] text-[var(--danger)]">
                  <ShieldAlert className="h-6 w-6" strokeWidth={2} />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[19px] font-bold text-[var(--ink)]">
                    {bn ? 'ওষুধের অ্যালার্জি' : 'Drug allergies'}
                  </h2>
                  <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                    {bn
                      ? `${fmtNum(allergies.length, true)}টি অ্যালার্জি সংরক্ষিত`
                      : `${allergies.length} recorded allergy(ies)`}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--danger)]" />
            </button>

            <button
              type="button"
              onClick={() => setOpenPanel('vitals')}
              className="group flex min-h-[124px] cursor-pointer items-center justify-between gap-4 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-left transition-colors duration-150 hover:border-[var(--accent)]"
            >
              <div className="flex min-w-0 items-center gap-4">
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint-emerald)] text-[var(--safe)]">
                  <Activity className="h-6 w-6" strokeWidth={2} />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[19px] font-bold text-[var(--ink)]">
                    {bn ? 'প্রেশার, সুগার ও ওজন' : 'Vitals & history'}
                  </h2>
                  <p className="text-sm font-medium text-[var(--muted)]">
                    {bn
                      ? 'নতুন পরিমাপ যোগ ও ১৪ দিনের রেকর্ড'
                      : 'Add new reading & 14-day history'}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--safe)]" />
            </button>
          </div>

          {/* Popup Modals — sized by task complexity */}
          <Modal
            open={openPanel === 'doses'}
            size="xl"
            title={t(lang, 'todayDosesTitle')}
            onClose={() => setOpenPanel(null)}
          >
            {doses.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-[var(--muted)]">
                {t(lang, 'noDosesToday')}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {doses.map((d) => {
                  const name =
                    d.schedule?.nameEn || d.schedule?.nameBn
                      ? formatMedicineName(d.schedule?.nameEn, d.schedule?.nameBn)
                      : bn
                        ? 'ওষুধ'
                        : 'Medicine';
                  const isTaken = d.status === 'taken' || d.status === 'taken_late';
                  const isMissed = d.status === 'missed';
                  const isSkipped = d.status === 'skipped';
                  const iconBg = isTaken
                    ? 'bg-[var(--jewel-emerald)]'
                    : isMissed
                      ? 'bg-[var(--jewel-rose)]'
                      : isSkipped
                        ? 'bg-[var(--muted)]'
                        : 'bg-[var(--jewel-teal)]';
                  const statusText = isTaken
                    ? bn
                      ? 'নেওয়া'
                      : 'Taken'
                    : isMissed
                      ? bn
                        ? 'মিসড'
                        : 'Missed'
                      : isSkipped
                        ? bn
                          ? 'বাদ'
                          : 'Skipped'
                        : bn
                          ? 'বাকি'
                          : 'Due';
                  const Icon = isTaken ? Check : isMissed ? AlertTriangle : isSkipped ? XCircle : Clock;

                  return (
                    <div
                      key={d.id}
                      className="flex flex-col gap-3 px-6 py-4 transition-colors duration-150 hover:bg-[var(--navbar)] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <span
                          className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${iconBg}`}
                        >
                          <Icon className="h-4 w-4" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <p className="text-[17px] font-bold text-[var(--ink)]">{name}</p>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-bold ${
                                isTaken
                                  ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                                  : isMissed
                                    ? 'bg-[var(--tint-rose)] text-[var(--danger)]'
                                    : isSkipped
                                      ? 'bg-[var(--canvas)] text-[var(--muted)]'
                                      : 'bg-[var(--tint-teal)] text-[var(--primary)]'
                              }`}
                            >
                              {statusText}
                            </span>
                          </div>
                          <p className="text-sm text-[var(--muted)] tabular-nums">
                            {d.schedule?.dosageQty !== undefined
                              ? `${fmtNum(d.schedule.dosageQty, bn)} ${fmtUnit(d.schedule.dosageUnit ?? '', bn)} · `
                              : ''}
                            {new Date(d.scheduledAt).toLocaleTimeString(bn ? 'bn-BD' : 'en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {d.schedule?.stockCount !== null && d.schedule?.stockCount !== undefined
                              ? ` · ${bn ? 'স্টক:' : 'Stock:'} ${fmtNum(d.schedule.stockCount, bn)}`
                              : ''}
                          </p>
                          {d.skipReason && (
                            <p className="text-sm text-[var(--muted)]">
                              {bn ? 'কারণ:' : 'Reason:'} {d.skipReason}
                            </p>
                          )}
                        </div>
                      </div>

                      {canLogDose && (
                        <div className="flex shrink-0 flex-wrap items-center gap-2 pl-13 sm:pl-0">
                          {d.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === d.id}
                                onClick={() =>
                                  void updateDose(d.id, 'taken', {
                                    medicineName: d.schedule?.nameEn || name,
                                  })
                                }
                                className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                              >
                                <Check className="h-4 w-4" strokeWidth={2} />
                                <span>{bn ? 'খেয়েছেন' : 'Mark Taken'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyId === d.id}
                                onClick={() => {
                                  setSkipTarget(d);
                                  setSkipReason('');
                                }}
                                className="inline-flex min-h-[48px] cursor-pointer items-center rounded-full bg-[var(--navbar)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--canvas)] disabled:opacity-50"
                              >
                                {bn ? 'বাদ দিন' : 'Skip'}
                              </button>
                            </>
                          )}
                          {d.status === 'missed' && (
                            <button
                              type="button"
                              disabled={busyId === d.id}
                              onClick={() =>
                                void updateDose(d.id, 'taken_late', {
                                  medicineName: d.schedule?.nameEn || name,
                                })
                              }
                              className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                            >
                              <Check className="h-4 w-4" strokeWidth={2} />
                              <span>{bn ? 'খেয়েছেন' : 'Mark Taken'}</span>
                            </button>
                          )}
                          {(isTaken || isSkipped) && (
                            <button
                              type="button"
                              disabled={busyId === d.id}
                              onClick={() => void updateDose(d.id, 'undo')}
                              className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--navbar)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--canvas)] disabled:opacity-50"
                            >
                              <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                              <span>{bn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Modal>

          <Modal
            open={openPanel === 'schedules'}
            size="xl"
            title={bn ? 'চলমান ওষুধ ও স্টক' : 'Schedules & stock'}
            onClose={() => setOpenPanel(null)}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-end gap-2">
                {schedules.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', bn ? 'সব' : 'All'],
                        ['active', bn ? 'সক্রিয়' : 'Active'],
                        ['stopped', bn ? 'বন্ধ' : 'Stopped'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={scheduleFilter === key}
                        onClick={() => setScheduleFilter(key)}
                        className={`min-h-[48px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                          scheduleFilter === key
                            ? 'bg-[var(--accent)] text-white'
                            : 'border border-[var(--border)] bg-[var(--navbar)] text-[var(--ink)] hover:bg-[var(--tint-emerald)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {schedulesFailed ? (
                <div className="space-y-3 px-6 py-8 text-center">
                  <p className="text-sm font-medium text-[var(--danger)]">
                    {bn ? 'ওষুধের তালিকা লোড করা যায়নি।' : 'Could not load schedules.'}
                  </p>
                  <Button variant="secondary" onClick={() => void loadAll(true)}>
                    {t(lang, 'retry')}
                  </Button>
                </div>
              ) : schedules.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-[var(--muted)]">
                  {bn ? 'কোনো শিডিউল এখনো যোগ করা হয়নি।' : 'No schedules yet.'}
                </p>
              ) : filteredSchedules.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-[var(--muted)]">
                  {bn ? 'এই ফিল্টারে কোনো ওষুধ পাওয়া যায়নি।' : 'No medicines match this filter.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {filteredSchedules.map((s) => {
                    const sName = s.brand
                      ? formatMedicineName(s.brand.nameEn, s.brand.nameBn)
                      : s.customName || (bn ? 'ওষুধ' : 'Medicine');
                    return (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-[var(--ink)]">{sName}</p>
                            {s.status !== 'active' && (
                              <span className="rounded-full bg-[var(--canvas)] px-2.5 py-0.5 text-sm font-semibold text-[var(--muted)]">
                                {s.status === 'stopped'
                                  ? bn
                                    ? 'বন্ধ'
                                    : 'Stopped'
                                  : bn
                                    ? 'সম্পন্ন'
                                    : 'Completed'}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-[var(--muted)] tabular-nums">
                            {fmtNum(s.dosageQty, bn)} {fmtUnit(s.dosageUnit, bn)} ·{' '}
                            {scheduleTypeLabel(s.scheduleType, bn)}
                            {s.stockCount !== null
                              ? ` · ${bn ? 'স্টক:' : 'Stock:'} ${fmtNum(s.stockCount, bn)}`
                              : ''}
                          </p>
                        </div>
                        {isPrimary && s.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRestockTarget(s);
                              setRestockAdd('30');
                            }}
                            className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--tint-teal)] px-4 text-sm font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-white"
                          >
                            <PackagePlus className="h-4 w-4" strokeWidth={1.75} />
                            <span>{t(lang, 'restockBtn')}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Modal>

          <Modal
            open={openPanel === 'allergies'}
            size="md"
            title={bn ? 'ওষুধের অ্যালার্জি' : 'Drug allergies'}
            onClose={() => setOpenPanel(null)}
          >
              <div className="space-y-4">
                {isPrimary && (
                  <div className="space-y-3">
                    <div className="flex gap-2">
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
                        placeholder={bn ? 'জেনেরিক খুঁজুন...' : 'Search generic...'}
                        className="min-h-[48px] min-w-0 flex-1 rounded-full border border-[var(--input-border)] bg-[var(--navbar)] px-4 text-sm text-[var(--ink)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSearchAllergyGeneric()}
                        className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:opacity-90"
                      >
                        <Search className="h-4 w-4" strokeWidth={1.75} />
                        <span>{t(lang, 'searchButton')}</span>
                      </button>
                    </div>

                    {allergyOptions.length > 0 ? (
                      <div className="max-h-[216px] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--card)]">
                        {allergyOptions.map((g) => (
                          <button
                            key={g.generic_id}
                            type="button"
                            onClick={() => {
                              setSelectedGeneric(g);
                              setAllergyOptions([]);
                              setAllergySearched(false);
                            }}
                            className={`flex min-h-[48px] w-full cursor-pointer items-center px-4 py-2 text-left text-base font-medium transition-colors ${
                              selectedGeneric?.generic_id === g.generic_id
                                ? 'bg-[var(--tint-emerald)] font-bold text-[var(--safe)]'
                                : 'text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]'
                            }`}
                          >
                            <span className="truncate">{formatMedicineName(g.name_en, g.name_bn)}</span>
                          </button>
                        ))}
                      </div>
                    ) : allergySearched && allergyQuery.trim() && !selectedGeneric ? (
                      <p className="rounded-xl bg-[var(--navbar)] px-4 py-3 text-sm text-[var(--muted)]">
                        {bn ? 'এই নামে কোনো জেনেরিক পাওয়া যায়নি।' : 'No matching generic found.'}
                      </p>
                    ) : null}

                    {selectedGeneric && (
                      <form
                        onSubmit={handleAddAllergy}
                        className="space-y-2 rounded-2xl bg-[var(--tint-rose)] p-3.5"
                      >
                        <Input
                          id="cg-allergy-note"
                          label={`${formatMedicineName(selectedGeneric.name_en, selectedGeneric.name_bn)} — ${bn ? 'প্রতিক্রিয়া (ঐচ্ছিক)' : 'Reaction (optional)'}`}
                          value={reactionNote}
                          onChange={(e) => setReactionNote(e.target.value)}
                        />
                        <Button
                          type="submit"
                          variant="accent"
                          disabled={allergyBusy}
                          className="min-h-[48px] rounded-full px-4 text-sm"
                        >
                          <Plus className="h-4 w-4" />
                          <span>{bn ? 'যোগ করুন' : 'Add'}</span>
                        </Button>
                      </form>
                    )}
                  </div>
                )}

                {allergiesFailed ? (
                  <div className="space-y-3 py-4 text-center">
                    <p className="text-sm font-medium text-[var(--danger)]">
                      {bn
                        ? 'অ্যালার্জির তথ্য লোড করা যায়নি। নিশ্চিত হতে আবার চেষ্টা করুন।'
                        : 'Could not load allergy information. Please retry to verify.'}
                    </p>
                    <Button variant="secondary" onClick={() => void loadAll(true)}>
                      {t(lang, 'retry')}
                    </Button>
                  </div>
                ) : allergies.length === 0 ? (
                  <p className="py-4 text-center text-sm text-[var(--muted)]">
                    {bn ? 'কোনো অ্যালার্জি উল্লেখ নেই।' : 'No allergies recorded.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {allergies.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-start justify-between gap-2 rounded-2xl bg-[var(--tint-rose)] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--danger)]">
                            {formatMedicineName(a.generic.nameEn, a.generic.nameBn)}
                          </p>
                          {a.reactionNote && (
                            <p className="text-sm text-[var(--ink)]">{a.reactionNote}</p>
                          )}
                        </div>
                        {isPrimary && (
                          <button
                            type="button"
                            disabled={allergyBusy}
                            onClick={() => setDeleteAllergyTarget(a)}
                            aria-label={t(lang, 'deleteBtn')}
                            className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--card)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
          </Modal>

          <Modal
            open={openPanel === 'vitals'}
            size="xl"
            title={bn ? 'প্রেশার, সুগার ও ওজন' : 'Vitals & history'}
            onClose={() => setOpenPanel(null)}
          >
            <VitalsPanel patientId={patientId} readOnly={isViewer} />
          </Modal>
        </div>
      )}

      {/* Modals */}
      <Modal
        open={Boolean(skipTarget)}
        title={bn ? 'এড়িয়ে যাওয়ার কারণ (ঐচ্ছিক)' : 'Reason for skipping (optional)'}
        onClose={() => setSkipTarget(null)}
      >
        <form onSubmit={handleSkipSubmit} className="space-y-4">
          <Input
            id="cg-skip-reason"
            label={bn ? 'কারণ' : 'Reason'}
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" className="rounded-full px-5" onClick={() => setSkipTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="primary" className="rounded-full px-5">
              {bn ? 'নিশ্চিত করুন' : 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmTarget)}
        title={bn ? 'ভুল করে দুইবার চাপা রোধ' : 'Double-Tap Safety Guard'}
        onClose={() => setConfirmTarget(null)}
      >
        <div className="space-y-4">
          <p className="rounded-xl bg-[var(--tint-amber)] p-3.5 text-sm text-[var(--ink)]">
            {bn
              ? `গত ২০ মিনিটের মধ্যে ${confirmTarget?.medicineName} ইতিমধ্যে নেওয়া হয়েছে। আবার রেকর্ড করতে চান?`
              : `${confirmTarget?.medicineName} was already taken within the last 20 minutes. Record again?`}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" className="rounded-full px-5" onClick={() => setConfirmTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button
              variant="accent"
              className="rounded-full px-5"
              onClick={() => {
                if (!confirmTarget) return;
                const tgt = confirmTarget;
                setConfirmTarget(null);
                void updateDose(tgt.doseId, tgt.status, { confirm: true });
              }}
            >
              {bn ? 'হ্যাঁ, নিশ্চিত' : 'Yes, confirm'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(restockTarget)}
        title={bn ? 'নতুন কেনা ওষুধ যোগ করুন' : 'Restock Medicine'}
        onClose={() => setRestockTarget(null)}
      >
        <form onSubmit={handleRestockSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            {bn ? 'ওষুধ:' : 'Medicine:'}{' '}
            <strong>
              {restockTarget?.brand
                ? formatMedicineName(restockTarget.brand.nameEn, restockTarget.brand.nameBn)
                : restockTarget?.customName}
            </strong>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {[10, 20, 30].map((qty) => {
              const active = restockAdd === String(qty);
              return (
                <button
                  key={qty}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRestockAdd(String(qty))}
                  className={`min-h-[48px] cursor-pointer rounded-full border px-4 text-sm font-bold transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)] hover:bg-[var(--accent)] hover:text-white'
                  }`}
                >
                  +{fmtNum(qty, bn)}
                </button>
              );
            })}
          </div>
          <Input
            id="cg-restock-add"
            type="number"
            min={1}
            label={t(lang, 'addStockPrompt')}
            value={restockAdd}
            onChange={(e) => setRestockAdd(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" className="rounded-full px-5" onClick={() => setRestockTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="accent" className="rounded-full px-5" disabled={busyId === restockTarget?.id}>
              {t(lang, 'restockBtn')}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showWizard && isPrimary}
        size="xl"
        title={t(lang, 'addPrescriptionBtn')}
        onClose={() => setShowWizard(false)}
      >
        {showWizard && isPrimary && (
          <PrescriptionWizard
            embedded
            patientId={patientId}
            onSavedItem={() => void loadAll(true)}
            onComplete={() => {
              setShowWizard(false);
              void loadAll(true);
            }}
            onCancel={() => setShowWizard(false)}
          />
        )}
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
                ? `আপনি কি "${formatMedicineName(deleteAllergyTarget.generic.nameEn, deleteAllergyTarget.generic.nameBn)}" অ্যালার্জি তালিকা থেকে মুছে ফেলতে চান?`
                : `Are you sure you want to remove "${deleteAllergyTarget.generic.nameEn}" from the allergy list?`}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                className="rounded-full px-5"
                onClick={() => setDeleteAllergyTarget(null)}
              >
                {t(lang, 'cancelBtn')}
              </Button>
              <Button
                type="button"
                variant="danger"
                className="rounded-full px-5"
                disabled={allergyBusy}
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

      {toast && (
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto max-w-md lg:bottom-6 lg:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function CaregiverPatientDetail({ patientId }: { patientId: string }) {
  const { lang } = useApp();
  return (
    <AuthGate allowedRoles={['CAREGIVER']} title={t(lang, 'loginRequiredCg')}>
      <CaregiverPatientDetailInner patientId={patientId} />
    </AuthGate>
  );
}
