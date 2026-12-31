'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  History,
  PackagePlus,
  Phone,
  Pill,
  Plus,
  RotateCcw,
  ShieldAlert,
  Tag,
  XCircle,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { playOfflineAlarmSound } from '@/lib/alarm';
import { useApp } from '@/lib/app-context';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Disclaimer } from '@/components/ui/disclaimer';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast } from '@/components/ui/toast';

interface DoseItem {
  id: string;
  scheduleId: string;
  slotKey: string | null;
  scheduledAt: string;
  status: 'pending' | 'taken' | 'taken_late' | 'skipped' | 'missed' | 'cancelled';
  skipReason: string | null;
  takenAt: string | null;
  schedule: {
    id: string;
    nameEn: string;
    nameBn: string;
    dosageQty: number;
    dosageUnit: string;
    scheduleType: string;
    pillColor: string | null;
    stockCount: number | null;
  };
}

interface PrnScheduleItem {
  id: string;
  nameEn: string;
  nameBn: string;
  dosageQty: number;
  dosageUnit: string;
  pillColor?: string | null;
  stockCount: number | null;
}

interface AllergyItem {
  id: string;
  generic: { id: string; nameEn: string; nameBn: string };
  reactionNote: string | null;
}

interface RefillItem {
  schedule_id: string;
  medicine_name_en: string;
  medicine_name_bn: string;
  stock_count: number;
  dosage_unit: string;
  remaining_days: number;
  suggested_buy_qty: number;
  estimated_cost_bdt: number | null;
}

interface SavingsSummary {
  total_monthly_savings_bdt: number;
  items: Array<{
    schedule_id: string;
    current_brand: { name_en: string; name_bn: string; unit_price: number };
    suggested_brand: { name_en: string; name_bn: string; unit_price: number };
    monthly_savings_bdt: number;
  }>;
  excluded_nti: Array<{ schedule_id: string; name_en: string; name_bn: string }>;
}

interface AlertPreviewItem {
  id: string;
  severity: 'RED' | 'YELLOW' | 'INFO';
  title_bn: string;
  title_en: string;
  resolved_at: string | null;
}

interface TodayResponse {
  success: true;
  data: {
    date: string;
    timezone: string;
    doses: DoseItem[];
    prnDoses: DoseItem[];
    prnSchedules: PrnScheduleItem[];
    summary: {
      total: number;
      taken: number;
      skipped: number;
      missed: number;
      pending: number;
      streakDays: number;
    };
    patientCard: {
      name: string;
      bloodGroup: string | null;
      emergencyContactPhone: string | null;
      chronicConditions: string[];
      alarmSound: string;
      allergyCount: number;
    };
  };
}

type DayPeriod = 'morning' | 'noon' | 'evening' | 'night';
type DoseFilter = 'all' | 'taken' | 'attention';

function fmtNum(val: number, bn: boolean): string {
  try {
    return new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US').format(val);
  } catch {
    return String(val);
  }
}

function friendlyZone(tz: string, bn: boolean): string {
  if (tz === 'Asia/Dhaka') return bn ? 'ঢাকা' : 'Dhaka';
  if (tz === 'Asia/Riyadh') return bn ? 'রিয়াদ' : 'Riyadh';
  if (tz === 'Asia/Dubai') return bn ? 'দুবাই' : 'Dubai';
  if (tz === 'Europe/London') return bn ? 'লন্ডন' : 'London';
  if (tz === 'America/New_York') return bn ? 'নিউইয়র্ক' : 'New York';
  return tz.split('/').pop()?.replace(/_/g, ' ') || tz;
}

function getLocalHour(iso: string, tz: string): number {
  try {
    const hourStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      hour12: false,
    }).format(new Date(iso));
    const h = Number(hourStr);
    return Number.isFinite(h) ? (h === 24 ? 0 : h) : 8;
  } catch {
    return 8;
  }
}

function formatLocalTime(iso: string, tz: string, lang: 'bn' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

function formatDisplayDate(dateStr: string, bn: boolean): string {
  try {
    const d = new Date(`${dateStr}T12:00:00Z`);
    return new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(d);
  } catch {
    return dateStr;
  }
}

function periodOfHour(hour: number): DayPeriod {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 16) return 'noon';
  if (hour >= 16 && hour < 20) return 'evening';
  return 'night';
}

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function PatientTodayInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const mustChangePw = Boolean(user?.mustChangePassword);

  const [data, setData] = useState<TodayResponse['data'] | null>(null);
  const [allergies, setAllergies] = useState<AllergyItem[]>([]);
  const [refills, setRefills] = useState<RefillItem[]>([]);
  const [savings, setSavings] = useState<SavingsSummary | null>(null);
  const [alerts, setAlerts] = useState<AlertPreviewItem[]>([]);
  const [doseFilter, setDoseFilter] = useState<DoseFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const [restockTarget, setRestockTarget] = useState<RefillItem | null>(null);
  const [restockQty, setRestockQty] = useState('30');
  const [restockBusy, setRestockBusy] = useState(false);

  const [skipTarget, setSkipTarget] = useState<DoseItem | null>(null);
  const [skipReason, setSkipReason] = useState('');

  const [confirmTarget, setConfirmTarget] = useState<{
    kind: 'scheduled' | 'prn';
    id: string;
    status?: 'taken' | 'taken_late';
    medicineName: string;
  } | null>(null);

  const [showEmergency, setShowEmergency] = useState(false);
  const [offlineFallback, setOfflineFallback] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadToday = useCallback(async () => {
    if (!userId || userRole !== 'PATIENT' || mustChangePw) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setOfflineFallback(false);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);

    try {
      const [res, allergyRes, refillRes, savingsRes, alertsRes] = await Promise.all([
        apiFetch<TodayResponse>(`/api/v1/patients/${userId}/doses/today`, {
          signal: controller.signal,
        }),
        apiFetch<{ success: true; data: { allergies: AllergyItem[] } }>(
          `/api/v1/patients/${userId}/allergies`,
          { signal: controller.signal },
        ).catch(() => null),
        apiFetch<{ success: true; data: { items: RefillItem[] } }>(
          `/api/v1/patients/${userId}/refill-list?days=7`,
          { signal: controller.signal },
        ).catch(() => null),
        apiFetch<{ success: true; data: SavingsSummary }>(
          `/api/v1/patients/${userId}/savings-summary`,
          { signal: controller.signal },
        ).catch(() => null),
        apiFetch<{ success: true; data: { items: AlertPreviewItem[] } }>(
          '/api/v1/alerts?unreadOnly=true',
          { signal: controller.signal },
        ).catch(() => null),
      ]);
      setData(res.data);
      if (allergyRes) setAllergies(allergyRes.data.allergies);
      if (refillRes) setRefills(refillRes.data.items);
      if (savingsRes) setSavings(savingsRes.data);
      if (alertsRes) setAlerts(alertsRes.data.items.filter((a) => !a.resolved_at));
      window.localStorage.setItem(`carehub_doses_${userId}`, JSON.stringify(res.data));
    } catch (err) {
      const isBn = bnRef.current;
      if (!(err instanceof ApiError && (err.status === 401 || err.status === 403))) {
        try {
          const cached = window.localStorage.getItem(`carehub_doses_${userId}`);
          if (cached) {
            setData(JSON.parse(cached) as TodayResponse['data']);
            setOfflineFallback(true);
            setLoading(false);
            window.clearTimeout(timer);
            return;
          }
        } catch {
          // ignore corrupt cache
        }
      }
      setError(
        err instanceof DOMException && err.name === 'AbortError'
          ? isBn
            ? 'সার্ভার থেকে সাড়া পেতে বেশি সময় লাগছে। আবার চেষ্টা করুন।'
            : 'Request timed out. Please try again.'
          : err instanceof ApiError
            ? isBn
              ? err.messageBn
              : err.messageEn
            : isBn
              ? 'আজকের ওষুধ লোড করা যায়নি।'
              : 'Could not load today’s doses.',
      );
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }, [userId, userRole, mustChangePw]);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);

  const handleLiveEvent = useCallback(
    (payload: LiveEventPayload) => {
      if (payload.event === 'dose_updated' || payload.event === 'poll_tick') {
        void loadToday();
      }
    },
    [loadToday],
  );
  useLiveEvents(Boolean(userId && userRole === 'PATIENT' && !mustChangePw), handleLiveEvent);

  // Multi-tab synced local alarm check (scheduledAt <= now <= scheduledAt + 5m)
  useEffect(() => {
    if (!data) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      let ringed: string[] = [];
      try {
        ringed = JSON.parse(window.localStorage.getItem('carehub_ringed_doses') || '[]') as string[];
      } catch {
        ringed = [];
      }

      for (const d of data.doses) {
        if (d.status !== 'pending' || ringed.includes(d.id)) continue;
        const ts = new Date(d.scheduledAt).getTime();
        if (now >= ts && now <= ts + 5 * 60 * 1000) {
          ringed.push(d.id);
          window.localStorage.setItem('carehub_ringed_doses', JSON.stringify(ringed.slice(-50)));
          playOfflineAlarmSound(data.patientCard.alarmSound);
          setToast({
            tone: 'warn',
            message: bn
              ? `ওষুধ খাওয়ার সময় হয়েছে: ${d.schedule.nameBn || d.schedule.nameEn}`
              : `Time for medicine: ${d.schedule.nameEn}`,
          });
        }
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [data, bn]);

  async function updateDose(
    doseId: string,
    status: 'taken' | 'taken_late' | 'skipped' | 'undo',
    options?: { skipReason?: string; confirm?: boolean; medicineName?: string },
  ) {
    if (busyId) return;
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
      setToast({
        tone: 'safe',
        message:
          status === 'taken' || status === 'taken_late'
            ? bn
              ? 'ডোজ খাওয়া হিসেবে সংরক্ষণ হয়েছে।'
              : 'Dose marked as taken.'
            : status === 'skipped'
              ? bn
                ? 'ডোজ এড়িয়ে যাওয়া হিসেবে সংরক্ষণ হয়েছে।'
                : 'Dose marked as skipped.'
              : bn
                ? 'ডোজ আগের অবস্থায় ফিরিয়ে আনা হয়েছে।'
                : 'Dose reverted.',
      });
      await loadToday();
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'DOUBLE_TAP_GUARD' &&
        (status === 'taken' || status === 'taken_late')
      ) {
        setConfirmTarget({
          kind: 'scheduled',
          id: doseId,
          status,
          medicineName: options?.medicineName || (bn ? 'ওষুধ' : 'medicine'),
        });
      } else {
        setToast({
          tone: 'danger',
          message:
            err instanceof ApiError
              ? bn
                ? err.messageBn
                : err.messageEn
              : bn
                ? 'আপডেট করতে সমস্যা হয়েছে।'
                : 'Failed to update dose.',
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSkipSubmit(e: FormEvent) {
    e.preventDefault();
    if (!skipTarget) return;
    const target = skipTarget;
    setSkipTarget(null);
    await updateDose(target.id, 'skipped', { skipReason: skipReason.trim() });
    setSkipReason('');
  }

  async function handleRecordPrn(scheduleId: string, confirm = false, medicineName?: string) {
    if (busyId) return;
    setBusyId(scheduleId);
    try {
      await apiFetch('/api/v1/doses/prn', {
        method: 'POST',
        body: JSON.stringify({ scheduleId, ...(confirm ? { confirm: true } : {}) }),
      });
      setToast({
        tone: 'safe',
        message: bn ? 'প্রয়োজনীয় ডোজ সংরক্ষণ হয়েছে।' : 'PRN dose recorded.',
      });
      await loadToday();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DOUBLE_TAP_GUARD') {
        setConfirmTarget({
          kind: 'prn',
          id: scheduleId,
          medicineName: medicineName || (bn ? 'ওষুধ' : 'medicine'),
        });
      } else {
        setToast({
          tone: 'danger',
          message:
            err instanceof ApiError
              ? bn
                ? err.messageBn
                : err.messageEn
              : bn
                ? 'PRN ডোজ রেকর্ড করা যায়নি।'
                : 'Could not record PRN dose.',
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!restockTarget || restockBusy) return;
    const qty = Number(restockQty);
    if (!Number.isFinite(qty) || qty < 1) return;
    setRestockBusy(true);
    try {
      await apiFetch(`/api/v1/schedules/${restockTarget.schedule_id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ addCount: qty }),
      });
      setRestockTarget(null);
      setToast({
        tone: 'safe',
        message: bn ? 'ওষুধের স্টক সফলভাবে যোগ হয়েছে।' : 'Medicine stock updated.',
      });
      await loadToday();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'স্টক আপডেট করা যায়নি।'
              : 'Could not update stock.',
      });
    } finally {
      setRestockBusy(false);
    }
  }

  function statusLabelPill(status: DoseItem['status']) {
    if (status === 'taken' || status === 'taken_late') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-emerald)] px-3 py-1 text-xs font-semibold text-[var(--safe)]">
          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{bn ? 'নেওয়া হয়েছে' : 'Taken'}</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-rose)] px-3 py-1 text-xs font-semibold text-[var(--danger)]">
          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{bn ? 'মিসড' : 'Missed'}</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-amber)] px-3 py-1 text-xs font-semibold text-[var(--warn)]">
          <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{bn ? 'এড়ানো হয়েছে' : 'Skipped'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--canvas)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
        <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span>{bn ? 'বাকি আছে' : 'Pending'}</span>
      </span>
    );
  }

  const periodOrder: DayPeriod[] = ['morning', 'noon', 'evening', 'night'];
  const periodMeta: Record<DayPeriod, { label: string; dot: string }> = {
    morning: {
      label: bn ? 'সকাল (ভোর ৫ – দুপুর ১২)' : 'Morning (5 AM – 12 PM)',
      dot: 'bg-[var(--jewel-amber)]',
    },
    noon: {
      label: bn ? 'দুপুর (১২ – বিকেল ৪)' : 'Noon (12 PM – 4 PM)',
      dot: 'bg-[var(--jewel-emerald)]',
    },
    evening: {
      label: bn ? 'বিকেল / সন্ধ্যা (৪ – রাত ৮)' : 'Evening (4 PM – 8 PM)',
      dot: 'bg-[var(--jewel-teal)]',
    },
    night: {
      label: bn ? 'রাত (৮ – ভোর ৫)' : 'Night (8 PM – 5 AM)',
      dot: 'bg-[var(--jewel-indigo)]',
    },
  };

  const progressPct =
    data && data.summary.total > 0
      ? Math.round((data.summary.taken / data.summary.total) * 100)
      : 0;

  const filteredDoses = (data?.doses ?? []).filter((d) => {
    if (doseFilter === 'taken') return d.status === 'taken' || d.status === 'taken_late';
    if (doseFilter === 'attention') return d.status === 'missed' || d.status === 'pending';
    return true;
  });

  const softCard =
    'overflow-hidden rounded-3xl bg-[var(--card)] shadow-[0_8px_28px_rgba(15,23,42,0.05)]';

  return (
    <div className="space-y-6">
      {/* Airy CareHub homepage, caregiver & admin-matched hero band */}
      <section className="rounded-3xl bg-[var(--tint-indigo)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white shadow-sm">
                <Pill className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full bg-[var(--card)] px-3.5 py-1 text-xs font-semibold text-[var(--primary)] shadow-sm">
                {bn ? 'রোগী' : 'Patient'}
              </span>
              {data && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card)] px-3.5 py-1 text-xs font-medium text-[var(--muted)] shadow-sm">
                  <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {friendlyZone(data.timezone, bn)} · {formatDisplayDate(data.date, bn)}
                  </span>
                </span>
              )}
            </div>
            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
                {bn ? 'আজকের ওষুধ' : "Today's Medicines"}
              </h1>
              <p className="max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
                {bn
                  ? 'সকাল থেকে রাতের ওষুধ সময়মতো খেয়ে সহজেই টিক দিয়ে রাখুন।'
                  : 'Track your daily medicines from morning to night with one tap.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowEmergency(true)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--tint-rose)]"
            >
              <ShieldAlert className="h-4 w-4 text-[var(--danger)]" strokeWidth={1.75} />
              <span>{bn ? 'জরুরি কার্ড' : 'Emergency Card'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playOfflineAlarmSound(data?.patientCard.alarmSound);
                setToast({
                  tone: 'safe',
                  message: bn ? 'অ্যালার্ম সাউন্ড বাজানো হয়েছে।' : 'Alarm chime played.',
                });
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--navbar)]"
            >
              <Bell className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
              <span>{bn ? 'অ্যালার্ম টেস্ট' : 'Test Alarm'}</span>
            </button>
          </div>
        </div>

        {/* 4 clickable jewel KPI tiles */}
        {!loading && !error && data && (
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              aria-pressed={doseFilter === 'all'}
              onClick={() => {
                setDoseFilter('all');
                scrollToSection('doses-section');
              }}
              className={`cursor-pointer rounded-2xl bg-[var(--jewel-indigo)] px-5 py-4 text-left text-white shadow-sm transition-opacity duration-150 ${
                doseFilter === 'all'
                  ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <p className="text-xs font-medium text-white/80">
                {bn ? 'আজকের মোট ডোজ' : 'Total doses'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(data.summary.total, bn)}
              </p>
              <p className="mt-1.5 text-[11px] text-white/80 tabular-nums">
                {fmtNum(progressPct, bn)}% {bn ? 'সম্পন্ন' : 'done'}
              </p>
            </button>

            <button
              type="button"
              aria-pressed={doseFilter === 'taken'}
              onClick={() => {
                setDoseFilter('taken');
                scrollToSection('doses-section');
              }}
              className={`cursor-pointer rounded-2xl bg-[var(--jewel-emerald)] px-5 py-4 text-left text-white shadow-sm transition-opacity duration-150 ${
                doseFilter === 'taken'
                  ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <p className="text-xs font-medium text-white/80">
                {bn ? 'নেওয়া হয়েছে' : 'Taken today'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(data.summary.taken, bn)}
                <span className="text-base font-medium text-white/75">
                  {' '}
                  / {fmtNum(data.summary.total, bn)}
                </span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </button>

            <button
              type="button"
              aria-pressed={doseFilter === 'attention'}
              onClick={() => {
                setDoseFilter('attention');
                scrollToSection('doses-section');
              }}
              className={`cursor-pointer rounded-2xl px-5 py-4 text-left text-white shadow-sm transition-opacity duration-150 ${
                data.summary.missed > 0 ? 'bg-[var(--jewel-rose)]' : 'bg-[var(--jewel-amber)]'
              } ${
                doseFilter === 'attention'
                  ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <p className="text-xs font-medium text-white/80">
                {bn ? 'বাকি / মিসড' : 'Pending / Missed'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(data.summary.pending, bn)}
                <span className="text-base font-medium text-white/75">
                  {' '}
                  / {fmtNum(data.summary.missed, bn)}
                </span>
              </p>
              <p className="mt-1.5 text-[11px] text-white/80 tabular-nums">
                {bn ? 'এড়ানো' : 'Skipped'}: {fmtNum(data.summary.skipped, bn)}
              </p>
            </button>

            <Link
              href="/patient/history"
              className="rounded-2xl bg-[var(--jewel-teal)] px-5 py-4 text-left text-white shadow-sm transition-opacity duration-150 hover:opacity-90"
            >
              <p className="text-xs font-medium text-white/80">
                {bn ? 'ধারাবাহিক স্ট্রিক' : 'Streak'}
              </p>
              <p className="mt-1.5 flex items-center gap-2 text-[28px] leading-none font-bold tabular-nums">
                <Flame className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                <span>
                  {fmtNum(data.summary.streakDays, bn)}{' '}
                  <span className="text-base font-medium">{bn ? 'দিন' : 'd'}</span>
                </span>
              </p>
              <p className="mt-1.5 text-[11px] text-white/80">
                {bn ? 'হিস্ট্রি ও ভাইটালস দেখুন' : 'View history & vitals'}
              </p>
            </Link>
          </div>
        )}
      </section>

      {/* Clean quick-link pills */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Link
          href="/patient/prescriptions"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-[0_4px_16px_rgba(15,23,42,0.04)] transition-colors hover:bg-[var(--tint-indigo)]"
        >
          <Plus className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
          <span>{bn ? 'প্রেসক্রিপশন' : 'Prescriptions'}</span>
        </Link>
        <Link
          href="/patient/history"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-[0_4px_16px_rgba(15,23,42,0.04)] transition-colors hover:bg-[var(--tint-teal)]"
        >
          <History className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
          <span>{bn ? 'হিস্ট্রি ও Vitals' : 'History & Vitals'}</span>
        </Link>
        <Link
          href="/patient/summary-card"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-[0_4px_16px_rgba(15,23,42,0.04)] transition-colors hover:bg-[var(--tint-amber)]"
        >
          <FileText className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
          <span>{bn ? 'ভিজিট কার্ড' : 'Visit Card'}</span>
        </Link>
        <Link
          href="/medicines"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-[0_4px_16px_rgba(15,23,42,0.04)] transition-colors hover:bg-[var(--tint-emerald)]"
        >
          <Pill className="h-4 w-4 text-[var(--safe)]" strokeWidth={1.75} />
          <span>{bn ? 'সাশ্রয়ী বিকল্প' : 'Savings'}</span>
        </Link>
      </div>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      {offlineFallback && (
        <p className="flex items-center gap-2 rounded-2xl bg-[var(--tint-amber)] px-4 py-3 text-sm font-medium text-[var(--warn)]">
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            {bn
              ? 'ইন্টারনেট বা সার্ভার সংযোগ পাওয়া যায়নি—সর্বশেষ সংরক্ষিত তালিকা দেখানো হচ্ছে।'
              : 'Showing last cached dose list while offline.'}
          </span>
        </p>
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-40 w-full rounded-3xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadToday()} />
      ) : data ? (
        <>
          {/* Inline active unread alerts banner */}
          {alerts.length > 0 && (
            <Link
              href="/notifications"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-sm shadow-sm transition-opacity hover:opacity-90 ${
                alerts.some((a) => a.severity === 'RED')
                  ? 'bg-[var(--tint-rose)] text-[var(--danger)]'
                  : 'bg-[var(--tint-amber)] text-[var(--warn)]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate font-semibold">
                  {bn ? alerts[0].title_bn : alerts[0].title_en}
                </span>
                {alerts.length > 1 && (
                  <span className="shrink-0 rounded-full bg-[var(--card)] px-2.5 py-0.5 text-xs font-bold tabular-nums">
                    +{fmtNum(alerts.length - 1, bn)}
                  </span>
                )}
              </div>
              <span className="shrink-0 text-xs font-bold underline underline-offset-4">
                {bn ? 'সব অ্যালার্ট দেখুন' : 'View alerts'}
              </span>
            </Link>
          )}

          {/* Scheduled doses grouped by Morning / Noon / Evening / Night */}
          <section id="doses-section" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="text-lg font-bold text-[var(--ink)]">
                {bn ? 'নির্ধারিত ডোজসমূহ' : 'Scheduled Doses'}
              </h2>
              {doseFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setDoseFilter('all')}
                  className="cursor-pointer rounded-full bg-[var(--tint-indigo)] px-3.5 py-1 text-xs font-semibold text-[var(--primary)] transition-opacity hover:opacity-80"
                >
                  {bn ? 'সব ডোজ দেখান' : 'Show all doses'}
                </button>
              )}
            </div>

            {data.doses.length === 0 ? (
              <div className={`${softCard} space-y-4 p-8`}>
                <EmptyState
                  message={
                    bn
                      ? 'আজকের জন্য এখনো কোনো ওষুধের শিডিউল নেই। শুরু করতে প্রেসক্রিপশন বা ওষুধ যোগ করুন।'
                      : 'No scheduled doses for today yet. Add a prescription or medicine to get started.'
                  }
                />
                <div className="flex flex-wrap justify-center gap-3">
                  <Link href="/patient/prescriptions">
                    <Button variant="accent" className="min-h-[46px] rounded-full px-6 shadow-sm">
                      <Plus className="h-5 w-5" strokeWidth={1.75} />
                      <span>
                        {bn ? 'নতুন প্রেসক্রিপশন ও ওষুধ যোগ করুন' : 'Add Prescription / Medicine'}
                      </span>
                    </Button>
                  </Link>
                  <Link href="/settings">
                    <Button variant="secondary" className="min-h-[46px] rounded-full px-6">
                      {bn ? 'পরিবার ও কেয়ারগিভার যুক্ত করুন' : 'Connect Caregiver'}
                    </Button>
                  </Link>
                </div>
              </div>
            ) : filteredDoses.length === 0 ? (
              <div className={`${softCard} p-8 text-center`}>
                <p className="text-sm text-[var(--muted)]">
                  {bn
                    ? 'এই ফিল্টারে কোনো ডোজ নেই।'
                    : 'No doses match this filter.'}
                </p>
              </div>
            ) : (
              periodOrder.map((period) => {
                const group = filteredDoses.filter(
                  (d) => periodOfHour(getLocalHour(d.scheduledAt, data.timezone)) === period,
                );
                if (group.length === 0) return null;
                return (
                  <section key={period} className={softCard}>
                    <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-6 py-4">
                      <span className={`h-2.5 w-2.5 rounded-full ${periodMeta[period].dot}`} />
                      <h3 className="text-[16px] font-bold text-[var(--ink)]">
                        {periodMeta[period].label}
                      </h3>
                    </div>

                    <div className="divide-y divide-[var(--border)]">
                      {group.map((d) => {
                        const medName = bn
                          ? d.schedule.nameBn || d.schedule.nameEn
                          : d.schedule.nameEn;
                        const subName =
                          bn && d.schedule.nameBn && d.schedule.nameEn ? d.schedule.nameEn : null;
                        return (
                          <div
                            key={d.id}
                            className="flex flex-col gap-4 px-6 py-5 transition-colors hover:bg-[var(--navbar)] sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <h4 className="break-words text-[18px] font-bold text-[var(--ink)] sm:text-[20px]">
                                  {medName}
                                </h4>
                                {statusLabelPill(d.status)}
                              </div>
                              <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                                {subName ? `${subName} · ` : ''}
                                {fmtNum(d.schedule.dosageQty, bn)} {d.schedule.dosageUnit} ·{' '}
                                {formatLocalTime(d.scheduledAt, data.timezone, lang)}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                                {d.schedule.pillColor && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--canvas)] px-2.5 py-0.5 font-medium">
                                    <Tag className="h-3 w-3" strokeWidth={1.75} />
                                    <span>{d.schedule.pillColor}</span>
                                  </span>
                                )}
                                {d.schedule.stockCount !== null && (
                                  <span className="tabular-nums">
                                    {bn ? 'বাকি স্টক:' : 'Stock:'}{' '}
                                    {fmtNum(d.schedule.stockCount, bn)}
                                  </span>
                                )}
                                {d.skipReason && (
                                  <span>
                                    · {bn ? 'কারণ:' : 'Reason:'} {d.skipReason}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              {d.status === 'pending' && (
                                <>
                                  <Button
                                    type="button"
                                    variant="accent"
                                    className="min-h-[46px] rounded-full px-5 text-sm shadow-sm"
                                    disabled={busyId === d.id}
                                    onClick={() =>
                                      void updateDose(d.id, 'taken', {
                                        medicineName: d.schedule.nameEn,
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                                    <span>{bn ? 'খেয়েছি' : 'Taken'}</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    className="min-h-[46px] rounded-full px-4 text-sm"
                                    disabled={busyId === d.id}
                                    onClick={() => {
                                      setSkipTarget(d);
                                      setSkipReason('');
                                    }}
                                  >
                                    <XCircle className="h-4 w-4" strokeWidth={1.75} />
                                    <span>{bn ? 'এড়িয়ে গেছি' : 'Skip'}</span>
                                  </Button>
                                </>
                              )}
                              {d.status === 'missed' && (
                                <Button
                                  type="button"
                                  variant="accent"
                                  className="min-h-[46px] rounded-full px-5 text-sm shadow-sm"
                                  disabled={busyId === d.id}
                                  onClick={() =>
                                    void updateDose(d.id, 'taken_late', {
                                      medicineName: d.schedule.nameEn,
                                    })
                                  }
                                >
                                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                                  <span>{bn ? 'খেয়েছি' : 'Taken'}</span>
                                </Button>
                              )}
                              {(d.status === 'taken' ||
                                d.status === 'taken_late' ||
                                d.status === 'skipped') && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  className="min-h-[42px] rounded-full px-4 text-sm"
                                  disabled={busyId === d.id}
                                  onClick={() => void updateDose(d.id, 'undo')}
                                >
                                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                                  <span>{bn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}
          </section>

          {/* PRN section */}
          {data.prnSchedules.length > 0 && (
            <section className={softCard}>
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-6 py-4">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-teal)] text-white shadow-sm">
                  <Pill className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <h2 className="text-[17px] font-bold text-[var(--ink)]">
                  {bn ? 'প্রয়োজন হলে (PRN) ওষুধ' : 'As-Needed (PRN) Medicines'}
                </h2>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {data.prnSchedules.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 transition-colors hover:bg-[var(--navbar)]"
                  >
                    <div className="min-w-0">
                      <h3 className="break-words text-base font-bold text-[var(--ink)]">
                        {bn ? s.nameBn || s.nameEn : s.nameEn}
                      </h3>
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {fmtNum(s.dosageQty, bn)} {s.dosageUnit}
                        {s.stockCount !== null
                          ? ` · ${bn ? 'স্টক:' : 'Stock:'} ${fmtNum(s.stockCount, bn)}`
                          : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-[42px] rounded-full px-5 text-sm"
                      disabled={busyId === s.id}
                      onClick={() => void handleRecordPrn(s.id, false, s.nameEn)}
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                      <span>{bn ? 'নিয়েছি' : 'Log'}</span>
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Refill reminders (next 7 days) + Monthly savings */}
          {(refills.length > 0 || (savings && savings.items.length > 0)) && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {refills.length > 0 && (
                <section className={softCard}>
                  <div className="flex items-center gap-3 border-b border-[var(--border)] px-6 py-4">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-amber)] text-white shadow-sm">
                      <PackagePlus className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <h2 className="text-[17px] font-bold text-[var(--ink)]">
                      {bn ? 'আগামী ৭ দিনে শেষ হতে যাওয়া ওষুধ' : 'Refills due in 7 days'}
                    </h2>
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {refills.map((r) => (
                      <div
                        key={r.schedule_id}
                        className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                      >
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-[var(--ink)]">
                            {bn ? r.medicine_name_bn || r.medicine_name_en : r.medicine_name_en}
                          </p>
                          <p className="text-xs text-[var(--muted)] tabular-nums">
                            {bn
                              ? `বাকি ${fmtNum(r.stock_count, bn)}টি · প্রায় ${fmtNum(r.remaining_days, bn)} দিন চলবে`
                              : `${fmtNum(r.stock_count, bn)} left · ~${fmtNum(r.remaining_days, bn)} days`}
                            {r.estimated_cost_bdt !== null
                              ? ` · আনুমানিক ৳${fmtNum(Math.round(r.estimated_cost_bdt), bn)}`
                              : ''}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          className="min-h-[38px] rounded-full px-4 text-xs"
                          onClick={() => {
                            setRestockTarget(r);
                            setRestockQty(String(Math.max(10, Math.round(r.suggested_buy_qty || 30))));
                          }}
                        >
                          <PackagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>{bn ? 'রিস্টক' : 'Restock'}</span>
                        </Button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {savings && savings.items.length > 0 && (
                <section className={softCard}>
                  <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-emerald)] text-white shadow-sm">
                        <Tag className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <h2 className="text-[17px] font-bold text-[var(--ink)]">
                        {bn ? 'সম্ভাব্য মাসিক সাশ্রয়' : 'Monthly savings'}
                      </h2>
                    </div>
                    <span className="rounded-full bg-[var(--tint-emerald)] px-3 py-1 text-sm font-bold text-[var(--safe)] tabular-nums">
                      ৳{fmtNum(Math.round(savings.total_monthly_savings_bdt), bn)}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {savings.items.slice(0, 3).map((item) => (
                      <div key={item.schedule_id} className="space-y-1 px-6 py-4">
                        <p className="text-sm font-bold text-[var(--ink)]">
                          {bn
                            ? item.current_brand.name_bn || item.current_brand.name_en
                            : item.current_brand.name_en}{' '}
                          →{' '}
                          <span className="text-[var(--safe)]">
                            {bn
                              ? item.suggested_brand.name_bn || item.suggested_brand.name_en
                              : item.suggested_brand.name_en}
                          </span>
                        </p>
                        <p className="text-xs text-[var(--muted)] tabular-nums">
                          {bn
                            ? `মাসে আনুমানিক ৳${fmtNum(Math.round(item.monthly_savings_bdt), bn)} সাশ্রয়`
                            : `Est. ৳${fmtNum(Math.round(item.monthly_savings_bdt), bn)}/mo savings`}
                        </p>
                      </div>
                    ))}
                  </div>
                  {savings.excluded_nti.length > 0 && (
                    <p className="border-t border-[var(--border)] bg-[var(--navbar)] px-6 py-2.5 text-xs text-[var(--muted)]">
                      {bn
                        ? `নিরাপত্তার জন্য ${fmtNum(savings.excluded_nti.length, bn)}টি সংবেদনশীল (NTI) ওষুধ বিকল্প থেকে বাদ রাখা হয়েছে।`
                        : `${fmtNum(savings.excluded_nti.length, bn)} NTI medicine(s) excluded for safety.`}
                    </p>
                  )}
                  <div className="border-t border-[var(--border)] px-6 py-3">
                    <Link
                      href="/patient/prescriptions"
                      className="text-xs font-semibold text-[var(--primary)] underline underline-offset-4 hover:opacity-80"
                    >
                      {bn ? 'শিডিউল থেকে ব্র্যান্ড পরিবর্তন দেখুন' : 'View options in Prescriptions'}
                    </Link>
                  </div>
                </section>
              )}
            </div>
          )}

          <Disclaimer variant="card" />
        </>
      ) : null}

      {/* Skip reason modal */}
      <Modal
        open={!!skipTarget}
        title={bn ? 'এড়িয়ে যাওয়ার কারণ (ঐচ্ছিক)' : 'Reason for skipping (optional)'}
        onClose={() => setSkipTarget(null)}
      >
        <form onSubmit={handleSkipSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            {bn ? 'ওষুধ:' : 'Medicine:'} <strong>{skipTarget?.schedule.nameEn}</strong>
          </p>
          <Input
            id="skip-reason"
            label={bn ? 'কারণ লিখুন' : 'Reason'}
            placeholder={
              bn
                ? 'যেমন: বাইরে ছিলাম, ওষুধ শেষ, ডাক্তার বন্ধ করেছেন'
                : 'e.g. Away from home, ran out, doctor stopped'
            }
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full"
              onClick={() => setSkipTarget(null)}
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary" className="rounded-full">
              {bn ? 'নিশ্চিত করুন' : 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 20-minute double-tap guard modal */}
      <Modal
        open={!!confirmTarget}
        title={bn ? 'ভুল করে দুইবার চাপা রোধ' : 'Double-Tap Safety Guard'}
        onClose={() => setConfirmTarget(null)}
      >
        <div className="space-y-4">
          <p className="flex items-start gap-2 rounded-2xl bg-[var(--tint-amber)] p-4 text-sm text-[var(--ink)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)]" strokeWidth={1.75} />
            <span>
              {bn ? (
                <>
                  গত ২০ মিনিটের মধ্যে <strong>{confirmTarget?.medicineName}</strong> ইতিমধ্যে নেওয়া হয়েছে। আপনি কি নিশ্চিতভাবে আবার রেকর্ড করতে চান?
                </>
              ) : (
                <>
                  <strong>{confirmTarget?.medicineName}</strong> was already taken within the last 20 minutes. Are you sure you want to record it again?
                </>
              )}
            </span>
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full"
              onClick={() => setConfirmTarget(null)}
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="accent"
              className="rounded-full"
              onClick={() => {
                if (!confirmTarget) return;
                const tgt = confirmTarget;
                setConfirmTarget(null);
                if (tgt.kind === 'prn') {
                  void handleRecordPrn(tgt.id, true, tgt.medicineName);
                } else if (tgt.status) {
                  void updateDose(tgt.id, tgt.status, { confirm: true });
                }
              }}
            >
              {bn ? 'হ্যাঁ, নিশ্চিত' : 'Yes, confirm'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Emergency Card modal */}
      <Modal
        open={showEmergency}
        title={bn ? 'জরুরি স্বাস্থ্য কার্ড' : 'Emergency Health Card'}
        onClose={() => setShowEmergency(false)}
      >
        {data && (
          <div className="space-y-3 text-base text-[var(--ink)]">
            <p>
              {bn ? 'রোগীর নাম:' : 'Patient:'} <strong>{data.patientCard.name}</strong>
            </p>
            <p>
              {bn ? 'রক্তের গ্রুপ:' : 'Blood Group:'}{' '}
              <strong>{data.patientCard.bloodGroup || (bn ? 'দেওয়া হয়নি' : 'Not set')}</strong>
            </p>
            <p>
              {bn ? 'দীর্ঘমেয়াদী রোগ:' : 'Chronic Conditions:'}{' '}
              <strong>
                {data.patientCard.chronicConditions.length > 0
                  ? data.patientCard.chronicConditions.join(', ')
                  : bn
                    ? 'উল্লেখ নেই'
                    : 'None listed'}
              </strong>
            </p>

            <div className="rounded-2xl bg-[var(--tint-rose)] p-4">
              <p className="font-bold text-[var(--danger)]">
                {bn
                  ? `অ্যালার্জি (${fmtNum(data.patientCard.allergyCount, bn)}টি)`
                  : `Allergies (${fmtNum(data.patientCard.allergyCount, bn)})`}
              </p>
              {allergies.length > 0 ? (
                <ul className="mt-1 list-disc pl-5 text-sm text-[var(--ink)]">
                  {allergies.map((a) => (
                    <li key={a.id}>
                      <strong>{bn ? a.generic.nameBn : a.generic.nameEn}</strong>
                      {a.reactionNote ? ` — ${a.reactionNote}` : ''}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {bn ? 'কোনো অ্যালার্জি যোগ করা হয়নি।' : 'No allergies recorded.'}
                </p>
              )}
              <Link
                href="/settings"
                onClick={() => setShowEmergency(false)}
                className="mt-2 inline-block text-xs font-semibold text-[var(--primary)] underline underline-offset-4"
              >
                {bn ? 'সেটিংস থেকে অ্যালার্জি যোগ বা পরিবর্তন করুন' : 'Manage allergies in Settings'}
              </Link>
            </div>

            {data.patientCard.emergencyContactPhone ? (
              <a
                href={`tel:${data.patientCard.emergencyContactPhone}`}
                className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[var(--jewel-rose)] px-4 py-2 text-base font-semibold text-white shadow-sm"
              >
                <Phone className="h-5 w-5" strokeWidth={1.75} />
                <span>
                  {bn ? 'জরুরি কল:' : 'Emergency Call:'} {data.patientCard.emergencyContactPhone}
                </span>
              </a>
            ) : (
              <Link href="/settings" onClick={() => setShowEmergency(false)}>
                <Button variant="secondary" className="w-full rounded-full">
                  {bn ? 'সেটিংস থেকে জরুরি নম্বর যোগ করুন' : 'Add emergency phone in Settings'}
                </Button>
              </Link>
            )}
          </div>
        )}
      </Modal>
      {/* Restock Modal */}
      <Modal
        open={!!restockTarget}
        title={bn ? 'ওষুধ রিস্টক করুন' : 'Restock Medicine'}
        onClose={() => setRestockTarget(null)}
      >
        <form onSubmit={handleRestockSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            {bn ? 'ওষুধ:' : 'Medicine:'}{' '}
            <strong>
              {bn
                ? restockTarget?.medicine_name_bn || restockTarget?.medicine_name_en
                : restockTarget?.medicine_name_en}
            </strong>
          </p>
          <Input
            id="today-restock-qty"
            type="number"
            min="1"
            label={bn ? 'নতুন কতটি কিনেছেন?' : 'Units added'}
            value={restockQty}
            onChange={(e) => setRestockQty(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full"
              onClick={() => setRestockTarget(null)}
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="accent" className="rounded-full" disabled={restockBusy}>
              {restockBusy ? (bn ? 'আপডেট হচ্ছে...' : 'Saving...') : bn ? 'যোগ করুন' : 'Save'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function PatientTodayPage() {
  return (
    <AuthGate allowedRoles={['PATIENT']}>
      <PatientTodayInner />
    </AuthGate>
  );
}
