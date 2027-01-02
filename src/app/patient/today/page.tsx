'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  History,
  Moon,
  PackagePlus,
  Phone,
  Pill,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sun,
  Sunrise,
  Sunset,
  XCircle,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { playOfflineAlarmSound } from '@/lib/alarm';
import { useApp } from '@/lib/app-context';
import {
  fmtNum,
  fmtUnit,
  formatDisplayDate,
  formatLocalTime,
  formatMedicineName,
  getLocalHour,
} from '@/lib/patient-format';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';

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

interface StockTarget {
  scheduleId: string;
  nameEn: string;
  nameBn: string;
}

interface AlertPreviewItem {
  id: string;
  type: string;
  severity: 'RED' | 'YELLOW' | 'INFO';
  title_bn: string;
  title_en: string;
  message_bn: string;
  message_en: string;
  is_read?: boolean;
  resolved_at: string | null;
}

const SAFETY_ALERT_TYPES = new Set(['INTERACTION', 'ALLERGY', 'DUPLICATE_GENERIC']);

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

function periodOfHour(hour: number): DayPeriod {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 16) return 'noon';
  if (hour >= 16 && hour < 20) return 'evening';
  return 'night';
}

function formatLiveClock(date: Date, tz: string, lang: 'bn' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toTimeString().slice(0, 8);
  }
}

function periodShortLabel(hour: number, bn: boolean): string {
  if (hour >= 5 && hour < 12) return bn ? 'সকাল' : 'Morning';
  if (hour >= 12 && hour < 16) return bn ? 'দুপুর' : 'Noon';
  if (hour >= 16 && hour < 20) return bn ? 'বিকেল' : 'Evening';
  return bn ? 'রাত' : 'Night';
}

function mealHintFromDose(d: DoseItem, bn: boolean): string {
  const key = (d.slotKey ?? '').toLowerCase();
  if (key.includes('empty')) return bn ? 'খালি পেটে' : 'Empty stomach';
  if (key.includes('before')) return bn ? 'খাবার আগে' : 'Before meal';
  if (key.includes('after')) return bn ? 'খাবার পরে' : 'After meal';
  if (d.schedule.scheduleType === 'meal_relative') {
    return bn ? 'খাবারের সাথে' : 'With meal';
  }
  return '';
}

function formatFullDoseWhen(d: DoseItem, tz: string, lang: 'bn' | 'en'): string {
  const bn = lang === 'bn';
  const timeStr = formatLocalTime(d.scheduledAt, tz, lang);
  const period = periodShortLabel(getLocalHour(d.scheduledAt, tz), bn);
  const meal = mealHintFromDose(d, bn);
  return meal ? `${timeStr} · ${period} (${meal})` : `${timeStr} · ${period}`;
}

function PatientTodayInner() {
  const { user, lang, refreshUnreadCount } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const mustChangePw = Boolean(user?.mustChangePassword);

  const [data, setData] = useState<TodayResponse['data'] | null>(null);
  const [alerts, setAlerts] = useState<AlertPreviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 9-second calm feedback banner with optional direct Undo button
  const [notice, setNotice] = useState<{
    tone: 'safe' | 'warn' | 'danger';
    message: string;
    undoDoseId?: string;
  } | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [openPeriods, setOpenPeriods] = useState<Partial<Record<DayPeriod, boolean>>>({});

  const [restockTarget, setRestockTarget] = useState<StockTarget | null>(null);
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

  const [showStockModal, setShowStockModal] = useState(false);
  const [earlyWarningDose, setEarlyWarningDose] = useState<DoseItem | null>(null);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  const [offlineFallback, setOfflineFallback] = useState(false);

  // Live clock tick every second for the centered hero clock
  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Keep confirmation/Undo visible for 9 full seconds (easier for elderly readers)
  useEffect(() => {
    if (!notice) return;
    const ms = notice.undoDoseId ? 9000 : 6000;
    const id = window.setTimeout(() => setNotice(null), ms);
    return () => window.clearTimeout(id);
  }, [notice]);

  const loadToday = useCallback(
    async (silent = false) => {
      if (!userId || userRole !== 'PATIENT' || mustChangePw) {
        if (!silent) setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setError(null);
        setOfflineFallback(false);
      }

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);

      try {
        const [res, alertsRes] = await Promise.all([
          apiFetch<TodayResponse>(`/api/v1/patients/${userId}/doses/today`, {
            signal: controller.signal,
          }),
          apiFetch<{ success: true; data: { items: AlertPreviewItem[] } }>(
            '/api/v1/alerts',
            { signal: controller.signal },
          ).catch(() => null),
        ]);
        setData(res.data);
        setOfflineFallback(false);
        if (alertsRes) setAlerts(alertsRes.data.items.filter((a) => !a.resolved_at));
        window.localStorage.setItem(`carehub_doses_${userId}`, JSON.stringify(res.data));
      } catch (err) {
        if (silent) {
          return;
        }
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
        if (!silent) setLoading(false);
      }
    },
    [userId, userRole, mustChangePw],
  );

  useEffect(() => {
    void loadToday();
  }, [loadToday]);

  const handleLiveEvent = useCallback(
    (payload: LiveEventPayload) => {
      if (payload.event === 'dose_updated' || payload.event === 'poll_tick') {
        void loadToday(true);
        if (payload.event === 'dose_updated') {
          void refreshUnreadCount();
        }
      }
    },
    [loadToday, refreshUnreadCount],
  );
  useLiveEvents(Boolean(userId && userRole === 'PATIENT' && !mustChangePw), handleLiveEvent);

  // Multi-tab synced local alarm check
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
          setNotice({
            tone: 'warn',
            message: bn
              ? `ওষুধ খাওয়ার সময় হয়েছে: ${formatMedicineName(d.schedule.nameEn, d.schedule.nameBn)}`
              : `Time for medicine: ${formatMedicineName(d.schedule.nameEn, d.schedule.nameBn)}`,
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
    if (status === 'taken' && data) {
      const target = data.doses.find((d) => d.id === doseId);
      if (target && target.status === 'pending') {
        const minutesEarly = (new Date(target.scheduledAt).getTime() - Date.now()) / 60_000;
        if (minutesEarly > 30) {
          setEarlyWarningDose(target);
          setNotice({
            tone: 'danger',
            message: bn
              ? `এখনো "${formatMedicineName(target.schedule.nameEn, target.schedule.nameBn)}" খাওয়ার সময় হয়নি! নির্ধারিত সময়: ${formatFullDoseWhen(target, data.timezone, lang)}।`
              : `It is not time for "${formatMedicineName(target.schedule.nameEn, target.schedule.nameBn)}" yet. Scheduled: ${formatFullDoseWhen(target, data.timezone, lang)}.`,
          });
          return;
        }
      }
    }
    if (offlineFallback) {
      setNotice({
        tone: 'warn',
        message: bn
          ? 'ইন্টারনেট সংযোগ নেই — ইন্টারনেট এলে আবার চাপুন।'
          : 'No internet connection — please try again when online.',
      });
      return;
    }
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
      if (status === 'taken' || status === 'taken_late') {
        setNotice({
          tone: 'safe',
          message: bn
            ? 'হয়ে গেছে! ওষুধ খাওয়া হিসেবে সংরক্ষণ হয়েছে।'
            : 'Saved! Marked as taken.',
          undoDoseId: doseId,
        });
      } else if (status === 'skipped') {
        setNotice({
          tone: 'warn',
          message: bn
            ? 'ওষুধটি এড়িয়ে যাওয়া হিসেবে রাখা হয়েছে।'
            : 'Dose marked as skipped.',
          undoDoseId: doseId,
        });
      } else {
        setNotice({
          tone: 'safe',
          message: bn ? 'আগের অবস্থায় ফিরিয়ে আনা হয়েছে।' : 'Dose reverted.',
        });
      }
      await loadToday(true);
      void refreshUnreadCount();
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
        setNotice({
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
    if (offlineFallback) {
      setNotice({
        tone: 'warn',
        message: bn
          ? 'ইন্টারনেট সংযোগ নেই — ইন্টারনেট এলে আবার চাপুন।'
          : 'No internet connection — please try again when online.',
      });
      return;
    }
    setBusyId(scheduleId);
    try {
      await apiFetch('/api/v1/doses/prn', {
        method: 'POST',
        body: JSON.stringify({ scheduleId, ...(confirm ? { confirm: true } : {}) }),
      });
      setNotice({
        tone: 'safe',
        message: bn ? 'দরকারের ওষুধটি সংরক্ষণ হয়েছে।' : 'Dose recorded.',
      });
      await loadToday(true);
      void refreshUnreadCount();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DOUBLE_TAP_GUARD') {
        setConfirmTarget({
          kind: 'prn',
          id: scheduleId,
          medicineName: medicineName || (bn ? 'ওষুধ' : 'medicine'),
        });
      } else {
        setNotice({
          tone: 'danger',
          message:
            err instanceof ApiError
              ? bn
                ? err.messageBn
                : err.messageEn
              : bn
                ? 'ওষুধটি সংরক্ষণ করা যায়নি।'
                : 'Could not record dose.',
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!restockTarget || restockBusy) return;
    if (offlineFallback) {
      setRestockTarget(null);
      setNotice({
        tone: 'warn',
        message: bn
          ? 'ইন্টারনেট সংযোগ নেই — ইন্টারনেট এলে আবার চাপুন।'
          : 'No internet connection — please try again when online.',
      });
      return;
    }
    const qty = Number(restockQty);
    if (!Number.isFinite(qty) || qty < 1) return;
    setRestockBusy(true);
    try {
      await apiFetch(`/api/v1/schedules/${restockTarget.scheduleId}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ addCount: qty }),
      });
      const updatedName = formatMedicineName(restockTarget.nameEn, restockTarget.nameBn);
      setRestockTarget(null);
      setNotice({
        tone: 'safe',
        message: bn
          ? `${updatedName}-এর স্টকে +${fmtNum(qty, bn)}টি যোগ করা হয়েছে!`
          : `Added +${fmtNum(qty, bn)} to ${updatedName} stock!`,
      });
      await loadToday(true);
      void refreshUnreadCount();
    } catch (err) {
      setNotice({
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

  // Pick the SINGLE most important dose for the elderly Focus Card:
  // 1) First missed dose, else 2) Earliest pending dose
  const focusDose = useMemo(() => {
    if (!data || data.doses.length === 0) return null;
    const missed = data.doses
      .filter((d) => d.status === 'missed')
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
    if (missed.length > 0) return missed[0];
    const pending = data.doses
      .filter((d) => d.status === 'pending')
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
    if (pending.length > 0) return pending[0];
    return null;
  }, [data]);

  function statusLabelPill(status: DoseItem['status']) {
    if (status === 'taken' || status === 'taken_late') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-emerald)] px-3 py-1 text-sm font-semibold text-[var(--safe)]">
          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{bn ? 'নেওয়া হয়েছে' : 'Taken'}</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-rose)] px-3 py-1 text-sm font-semibold text-[var(--danger)]">
          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{bn ? 'মিস হয়েছে' : 'Missed'}</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-amber)] px-3 py-1 text-sm font-semibold text-[var(--warn)]">
          <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{bn ? 'এড়ানো হয়েছে' : 'Skipped'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--canvas)] px-3 py-1 text-sm font-semibold text-[var(--muted)]">
        <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span>{bn ? 'বাকি আছে' : 'Pending'}</span>
      </span>
    );
  }

  // Build deduplicated medicine stock list sorted LOW -> HIGH
  const stockList = useMemo(() => {
    if (!data) return [];
    const map = new Map<
      string,
      {
        scheduleId: string;
        nameEn: string;
        nameBn: string;
        dosageQty: number;
        dosageUnit: string;
        stockCount: number | null;
        isPrn: boolean;
      }
    >();
    for (const d of data.doses) {
      if (!map.has(d.scheduleId)) {
        map.set(d.scheduleId, {
          scheduleId: d.scheduleId,
          nameEn: d.schedule.nameEn,
          nameBn: d.schedule.nameBn,
          dosageQty: d.schedule.dosageQty,
          dosageUnit: d.schedule.dosageUnit,
          stockCount: d.schedule.stockCount,
          isPrn: false,
        });
      }
    }
    for (const s of data.prnSchedules) {
      if (!map.has(s.id)) {
        map.set(s.id, {
          scheduleId: s.id,
          nameEn: s.nameEn,
          nameBn: s.nameBn,
          dosageQty: s.dosageQty,
          dosageUnit: s.dosageUnit,
          stockCount: s.stockCount,
          isPrn: true,
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      if (a.stockCount === null && b.stockCount === null) return 0;
      if (a.stockCount === null) return 1;
      if (b.stockCount === null) return -1;
      return a.stockCount - b.stockCount;
    });
  }, [data]);

  const periodOrder: DayPeriod[] = ['morning', 'noon', 'evening', 'night'];
  const periodMeta: Record<
    DayPeriod,
    { label: string; dot: string; boxClass: string; badgeClass: string; Icon: typeof Sun }
  > = {
    morning: {
      label: bn ? 'সকালের ওষুধ' : 'Morning Medicines',
      dot: 'bg-[var(--jewel-amber)]',
      boxClass: 'bg-[var(--jewel-amber)] text-white',
      badgeClass: 'bg-white/20 text-white',
      Icon: Sunrise,
    },
    noon: {
      label: bn ? 'দুপুরের ওষুধ' : 'Noon Medicines',
      dot: 'bg-[var(--jewel-emerald)]',
      boxClass: 'bg-[var(--jewel-emerald)] text-white',
      badgeClass: 'bg-white/20 text-white',
      Icon: Sun,
    },
    evening: {
      label: bn ? 'বিকেলের ওষুধ' : 'Evening Medicines',
      dot: 'bg-[var(--jewel-teal)]',
      boxClass: 'bg-[var(--jewel-teal)] text-white',
      badgeClass: 'bg-white/20 text-white',
      Icon: Sunset,
    },
    night: {
      label: bn ? 'রাতের ওষুধ' : 'Night Medicines',
      dot: 'bg-[var(--jewel-indigo)]',
      boxClass: 'bg-[var(--jewel-indigo)] text-white',
      badgeClass: 'bg-white/20 text-white',
      Icon: Moon,
    },
  };

  const progressPct =
    data && data.summary.total > 0
      ? Math.round((data.summary.taken / data.summary.total) * 100)
      : 0;

  const softCard = 'overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)]';

  const focusIsDueNow = focusDose
    ? Math.abs(new Date(focusDose.scheduledAt).getTime() - nowClock.getTime()) <= 30 * 60_000
    : false;

  return (
    <div className="space-y-6">
      {/* #2 Calm hero header with centered larger live clock (Time first, then Date, no "ঢাকা") */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-6 py-6 sm:px-8">
        {/* Centered Live Time + Date */}
        <div className="mb-5 flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] px-5 py-3.5 text-center">
          <div className="inline-flex items-center gap-2 text-[22px] font-bold tracking-wide whitespace-nowrap text-[var(--primary)] tabular-nums sm:text-[30px]">
            <Clock className="h-6 w-6 shrink-0 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
            <span>{formatLiveClock(nowClock, data?.timezone ?? 'Asia/Dhaka', lang)}</span>
          </div>
          <p className="mt-1 text-base font-medium text-[var(--muted)]">
            {formatDisplayDate(
              data?.date ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(nowClock),
              bn,
            )}
          </p>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white">
                <Pill className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <h1 className="text-[28px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
                {bn ? 'আজকের ওষুধ' : "Today's Medicines"}
              </h1>
            </div>
            {data && data.summary.total > 0 && (
              <div className="flex max-w-sm items-center gap-3 pt-1">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--card)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="shrink-0 text-sm font-bold text-[var(--ink)] tabular-nums">
                  {fmtNum(data.summary.taken, bn)} / {fmtNum(data.summary.total, bn)}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowStockModal(true)}
            className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-base font-bold text-white transition-[color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] active:translate-y-0"
          >
            <Boxes className="h-5 w-5 text-white" strokeWidth={2} />
            <span>{bn ? 'ওষুধের স্টক' : 'Medicine Stock'}</span>
            {stockList.length > 0 && (
              <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-sm font-bold text-white tabular-nums">
                {fmtNum(stockList.length, bn)}
              </span>
            )}
          </button>
        </div>
      </section>

      {/* #3 Clear 9-second confirmation banner with one-tap Undo */}
      {notice && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-base font-semibold ${
            notice.tone === 'safe'
              ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
              : notice.tone === 'warn'
                ? 'bg-[var(--tint-amber)] text-[var(--warn)]'
                : 'bg-[var(--tint-rose)] text-[var(--danger)]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            <span>{notice.message}</span>
          </span>
          <div className="flex items-center gap-2">
            {notice.undoDoseId && (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => {
                  const id = notice.undoDoseId!;
                  setNotice(null);
                  void updateDose(id, 'undo');
                }}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--card)] px-4 text-sm font-bold text-[var(--ink)] hover:bg-[var(--navbar)]"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                <span>{bn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--card)]/60"
            >
              <XCircle className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      {offlineFallback && (
        <p className="flex items-center gap-2 rounded-2xl bg-[var(--tint-amber)] px-5 py-3.5 text-sm font-semibold text-[var(--warn)]">
          <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={1.75} />
          <span>
            {bn
              ? 'ইন্টারনেট পাওয়া যায়নি — আগের সংরক্ষিত তালিকা দেখানো হচ্ছে।'
              : 'Showing saved dose list while offline.'}
          </span>
        </p>
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-3xl" />
          <Skeleton className="h-32 w-full rounded-3xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadToday()} />
      ) : data ? (
        <>
          {/* Prominent Medication Safety Banner (unresolved INTERACTION / ALLERGY / DUPLICATE_GENERIC) */}
          {(() => {
            const safetyAlerts = alerts
              .filter((a) => !a.resolved_at && SAFETY_ALERT_TYPES.has(a.type))
              .sort((a, b) => (a.severity === 'RED' ? -1 : b.severity === 'RED' ? 1 : 0));
            const otherUnreadAlerts = alerts.filter(
              (a) => !a.resolved_at && !SAFETY_ALERT_TYPES.has(a.type) && !a.is_read,
            );
            const hasRedSafety = safetyAlerts.some((a) => a.severity === 'RED');
            const topSafety = safetyAlerts[0];

            return (
              <>
                {topSafety && (
                  <div
                    role="alert"
                    className={`min-w-0 space-y-2.5 overflow-hidden rounded-3xl border px-4 py-4 sm:px-6 sm:py-5 ${
                      hasRedSafety
                        ? 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)] text-[var(--danger)]'
                        : 'border-[var(--warn)]/35 bg-[var(--tint-amber)] text-[var(--warn)]'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                            hasRedSafety ? 'bg-[var(--danger)]' : 'bg-[var(--warn)]'
                          }`}
                        >
                          {hasRedSafety ? (
                            <ShieldAlert className="h-5 w-5" strokeWidth={2} />
                          ) : (
                            <AlertTriangle className="h-5 w-5" strokeWidth={2} />
                          )}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="break-words text-base font-bold leading-snug">
                              {bn ? topSafety.title_bn : topSafety.title_en}
                            </p>
                            {safetyAlerts.length > 1 && (
                              <span className="shrink-0 rounded-full bg-[var(--card)] px-2.5 py-0.5 text-sm font-bold tabular-nums">
                                {bn
                                  ? `মোট ${fmtNum(safetyAlerts.length, true)}টি`
                                  : `${safetyAlerts.length} total`}
                              </span>
                            )}
                          </div>
                          <p className="break-words text-sm leading-relaxed text-[var(--ink)]">
                            {bn ? topSafety.message_bn : topSafety.message_en}
                          </p>
                        </div>
                      </div>

                      <Link
                        href="/notifications"
                        className={`inline-flex min-h-[48px] shrink-0 items-center justify-center self-start rounded-full px-5 text-sm font-bold text-white transition-opacity hover:opacity-90 ${
                          hasRedSafety ? 'bg-[var(--danger)]' : 'bg-[var(--warn)]'
                        }`}
                      >
                        {bn ? 'বিস্তারিত দেখুন' : 'View Details'}
                      </Link>
                    </div>

                    <p className="break-words border-t border-current/15 pt-2 text-xs leading-relaxed text-[var(--muted)] sm:pl-[52px]">
                      {bn
                        ? 'চিকিৎসা সতর্কবার্তা: এটি কেবল সাধারণ সচেতনতার জন্য। চিকিৎসকের পরামর্শ ছাড়া কোনো ওষুধ শুরু, পরিবর্তন বা বন্ধ করবেন না।'
                        : 'Medical disclaimer: For awareness only. Never start, change, or stop any medicine without consulting a doctor.'}
                    </p>
                  </div>
                )}

                {otherUnreadAlerts.length > 0 && (
                  <Link
                    href="/notifications"
                    className={`flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-sm transition-opacity hover:opacity-90 ${
                      otherUnreadAlerts.some((a) => a.severity === 'RED')
                        ? 'bg-[var(--tint-rose)] text-[var(--danger)]'
                        : 'bg-[var(--tint-amber)] text-[var(--warn)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate font-semibold">
                        {bn ? otherUnreadAlerts[0].title_bn : otherUnreadAlerts[0].title_en}
                      </span>
                      {otherUnreadAlerts.length > 1 && (
                        <span className="shrink-0 rounded-full bg-[var(--card)] px-2.5 py-0.5 text-sm font-bold tabular-nums">
                          +{fmtNum(otherUnreadAlerts.length - 1, bn)}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-sm font-bold underline underline-offset-4">
                      {bn ? 'দেখুন' : 'View'}
                    </span>
                  </Link>
                )}
              </>
            );
          })()}

          {/* #1 BIG SENIOR-FRIENDLY FOCUS CARD: "এখন আপনার ওষুধ" */}
          {data.doses.length === 0 ? (
            <div className={`${softCard} space-y-4 p-5 text-center sm:p-8`}>
              <EmptyState
                message={
                  bn
                    ? 'আজকের জন্য কোনো ওষুধ যোগ করা হয়নি। শুরু করতে প্রেসক্রিপশন বা ওষুধ যোগ করুন।'
                    : 'No scheduled doses for today yet. Add a medicine to get started.'
                }
              />
              <div className="flex flex-wrap justify-center gap-3">
                <Link
                  href="/patient/prescriptions"
                  className="inline-flex min-h-[52px] min-w-[48px] items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-2.5 text-base font-semibold text-[var(--on-accent)] transition-[color,background-color,border-color,transform,opacity] duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
                >
                  <Plus className="h-5 w-5" strokeWidth={1.75} />
                  <span>{bn ? 'নতুন ওষুধ যোগ করুন' : 'Add Medicine'}</span>
                </Link>
                <Link
                  href="/settings"
                  className="inline-flex min-h-[52px] min-w-[48px] items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-6 py-2.5 text-base font-medium text-[var(--ink)] transition-[color,background-color,border-color,transform,opacity] duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
                >
                  {bn ? 'পরিবার যুক্ত করুন' : 'Connect Family'}
                </Link>
              </div>
            </div>
          ) : focusDose ? (
            <section
              className={`rounded-3xl p-6 sm:p-8 ${
                focusDose.status === 'missed'
                  ? 'border-2 border-[var(--danger)]/35 bg-[var(--tint-rose)]'
                  : 'border border-[var(--border-strong)] bg-[var(--card)]'
              }`}
            >
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-base font-bold ${
                      focusDose.status === 'missed'
                        ? 'bg-[var(--jewel-rose)] text-white'
                        : focusIsDueNow
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--tint-indigo)] text-[var(--primary)]'
                    }`}
                  >
                    {focusDose.status === 'missed' ? (
                      <>
                        <AlertTriangle className="h-4 w-4" strokeWidth={2} />
                        <span>{bn ? 'মিসড' : 'Missed'}</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-4 w-4" strokeWidth={2} />
                        <span>{focusIsDueNow ? (bn ? 'এখন' : 'Now') : bn ? 'পরবর্তী' : 'Next'}</span>
                      </>
                    )}
                  </span>
                  <span className="rounded-xl bg-[var(--tint-amber)] px-4 py-2 text-lg font-bold text-[var(--ink)] tabular-nums sm:text-xl">
                    {formatFullDoseWhen(focusDose, data.timezone, lang)}
                  </span>
                </div>

                <div className="space-y-3">
                  <h2 className="text-[26px] leading-snug font-bold text-[var(--ink)] sm:text-[32px]">
                    {formatMedicineName(focusDose.schedule.nameEn, focusDose.schedule.nameBn)}
                  </h2>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full bg-[var(--canvas)] px-4 py-1.5 text-base font-bold text-[var(--ink)] tabular-nums">
                      {fmtNum(focusDose.schedule.dosageQty, bn)}{' '}
                      {fmtUnit(focusDose.schedule.dosageUnit, bn)}
                    </span>
                    {focusDose.schedule.stockCount !== null && (
                      <span
                        className={`text-base font-semibold tabular-nums ${
                          focusDose.schedule.stockCount <= 5
                            ? 'text-[var(--danger)]'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {bn
                          ? `বাকি আছে ${fmtNum(focusDose.schedule.stockCount, bn)}টি`
                          : `${fmtNum(focusDose.schedule.stockCount, bn)} left`}
                      </span>
                    )}
                  </div>
                </div>

                {/* Giant 58px green Taken button + safely separated quieter Skip link */}
                <div className="space-y-3 pt-1">
                  <Button
                    type="button"
                    variant="accent"
                    disabled={busyId === focusDose.id}
                    onClick={() =>
                      void updateDose(
                        focusDose.id,
                        focusDose.status === 'missed' ? 'taken_late' : 'taken',
                        { medicineName: focusDose.schedule.nameEn },
                      )
                    }
                    className="min-h-[60px] w-full rounded-full text-[20px] font-bold"
                  >
                    <CheckCircle2 className="h-6 w-6" strokeWidth={2.2} />
                    <span>{bn ? 'খেয়েছি' : 'Taken'}</span>
                  </Button>

                  {focusDose.status === 'pending' && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={busyId === focusDose.id}
                        onClick={() => {
                          setSkipTarget(focusDose);
                          setSkipReason('');
                        }}
                        className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:bg-[var(--canvas)] hover:text-[var(--ink)]"
                      >
                        <XCircle className="h-4 w-4" strokeWidth={1.75} />
                        <span>{bn ? 'এখন খেতে পারিনি / এড়িয়ে গেছি' : 'Skip this dose'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-3xl bg-[var(--tint-emerald)] px-6 py-8 text-center">
              <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--jewel-emerald)] text-white">
                <CheckCircle2 className="h-8 w-8" strokeWidth={2} />
              </span>
              <h2 className="mt-4 text-2xl font-bold text-[var(--safe)]">
                {bn ? 'আজকের সব ওষুধ খাওয়া হয়ে গেছে!' : 'All done for today!'}
              </h2>
              <p className="mt-1 text-base text-[var(--muted)]">
                {bn
                  ? `খুব ভালো করেছেন। টানা ${fmtNum(data.summary.streakDays, bn)} দিন নিয়মিত ওষুধ খাচ্ছেন।`
                  : `Great job! ${fmtNum(data.summary.streakDays, bn)}-day streak.`}
              </p>
            </section>
          )}

          {/* #5 Direct One-Tap Family Call Box */}
          {data.patientCard.emergencyContactPhone ? (
            <div className="rounded-2xl border-2 border-[var(--tint-rose-border)] bg-[var(--tint-rose)] p-4">
              <a
                href={`tel:${data.patientCard.emergencyContactPhone}`}
                className="flex min-h-[56px] w-full flex-wrap items-center justify-center gap-3 rounded-xl bg-[var(--card)] px-6 py-3 text-lg font-bold text-[var(--danger)] transition-colors hover:bg-[var(--danger)] hover:text-white"
              >
                <Phone className="h-5 w-5 shrink-0" strokeWidth={2} />
                <span>{bn ? 'পরিবারে কল করুন' : 'Call Family'}</span>
                <span className="rounded-full bg-[var(--tint-rose)] px-3 py-0.5 text-base font-bold text-[var(--ink)] tabular-nums">
                  {data.patientCard.emergencyContactPhone}
                </span>
              </a>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-4">
              <Link
                href="/settings"
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--card)] px-6 text-base font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-white"
              >
                <Phone className="h-5 w-5" strokeWidth={1.75} />
                <span>
                  {bn ? 'সেটিংস থেকে পরিবারের ফোন নম্বর যোগ করুন' : 'Add family phone in Settings'}
                </span>
              </Link>
            </div>
          )}

          {/* #2 Scheduled Doses — Completed Periods Auto-Collapsed */}
          {data.doses.length > 0 && (
            <section id="doses-section" className="space-y-4">
              <h2 className="px-1 text-lg font-bold text-[var(--ink)]">
                {bn ? 'আজকের সব ওষুধের তালিকা' : "All Today's Medicines"}
              </h2>

              {periodOrder.map((period) => {
                const group = data.doses.filter(
                  (d) => periodOfHour(getLocalHour(d.scheduledAt, data.timezone)) === period,
                );
                if (group.length === 0) return null;

                const hasPendingOrMissed = group.some(
                  (d) => d.status === 'pending' || d.status === 'missed',
                );
                const isExpanded = openPeriods[period] ?? true;
                const takenInGroup = group.filter(
                  (d) => d.status === 'taken' || d.status === 'taken_late',
                ).length;

                const PeriodIcon = periodMeta[period].Icon;
                return (
                  <section
                    key={period}
                    className={`overflow-hidden rounded-3xl ${periodMeta[period].boxClass}`}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setOpenPeriods((prev) => ({ ...prev, [period]: !isExpanded }))
                      }
                      className="grid min-h-[64px] w-full cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-3 px-5 py-4 transition-opacity hover:opacity-90 sm:px-6"
                    >
                      <span
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${periodMeta[period].badgeClass}`}
                      >
                        <PeriodIcon className="h-5 w-5" strokeWidth={2} />
                      </span>
                      <h3 className="text-center text-xl font-bold text-white sm:text-2xl">
                        {periodMeta[period].label}
                      </h3>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${
                            hasPendingOrMissed
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-[var(--safe)]'
                          }`}
                        >
                          {hasPendingOrMissed
                            ? `${fmtNum(takenInGroup, bn)}/${fmtNum(group.length, bn)}`
                            : bn
                              ? 'সব শেষ ✓'
                              : 'Done ✓'}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-5 w-5 text-white" strokeWidth={2.2} />
                        ) : (
                          <ChevronDown className="h-5 w-5 text-white" strokeWidth={2.2} />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="space-y-3 px-4 pb-4 sm:px-5 sm:pb-5">
                        {group.map((d) => {
                          const medName = formatMedicineName(d.schedule.nameEn, d.schedule.nameBn);
                          return (
                            <div
                              key={d.id}
                              className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 space-y-2">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <h4 className="break-words text-[20px] font-bold text-[var(--ink)]">
                                    {medName}
                                  </h4>
                                  {statusLabelPill(d.status)}
                                </div>
                                <p className="text-base font-bold text-[var(--primary)] tabular-nums">
                                  {formatFullDoseWhen(d, data.timezone, lang)}
                                </p>
                                <div className="flex flex-wrap items-center gap-2.5 text-sm font-medium text-[var(--muted)] tabular-nums">
                                  <span>
                                    {fmtNum(d.schedule.dosageQty, bn)}{' '}
                                    {fmtUnit(d.schedule.dosageUnit, bn)}
                                  </span>
                                  {d.schedule.stockCount !== null && (
                                    <span
                                      className={`font-semibold ${
                                        d.schedule.stockCount <= 5
                                          ? 'text-[var(--danger)]'
                                          : 'text-[var(--muted)]'
                                      }`}
                                    >
                                      ·{' '}
                                      {bn
                                        ? `বাকি আছে ${fmtNum(d.schedule.stockCount, bn)}টি`
                                        : `${fmtNum(d.schedule.stockCount, bn)} left`}
                                    </span>
                                  )}
                                  {d.skipReason && (
                                    <span>
                                      · {bn ? 'কারণ:' : 'Reason:'} {d.skipReason}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                                {d.status === 'pending' && (
                                  <>
                                    <Button
                                      type="button"
                                      variant="accent"
                                      className="min-h-[54px] rounded-full px-7 text-lg font-bold"
                                      disabled={busyId === d.id}
                                      onClick={() =>
                                        void updateDose(d.id, 'taken', {
                                          medicineName: d.schedule.nameEn,
                                        })
                                      }
                                    >
                                      <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
                                      <span>{bn ? 'খেয়েছি' : 'Taken'}</span>
                                    </Button>
                                    <button
                                      type="button"
                                      disabled={busyId === d.id}
                                      onClick={() => {
                                        setSkipTarget(d);
                                        setSkipReason('');
                                      }}
                                      className="inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-full px-3 py-1.5 text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:text-[var(--ink)]"
                                    >
                                      {bn ? 'এড়িয়ে গেছি' : 'Skip'}
                                    </button>
                                  </>
                                )}
                                {d.status === 'missed' && (
                                  <Button
                                    type="button"
                                    variant="accent"
                                    className="min-h-[54px] rounded-full px-7 text-lg font-bold"
                                    disabled={busyId === d.id}
                                    onClick={() =>
                                      void updateDose(d.id, 'taken_late', {
                                        medicineName: d.schedule.nameEn,
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
                                    <span>{bn ? 'খেয়েছি' : 'Taken'}</span>
                                  </Button>
                                )}
                                {(d.status === 'taken' ||
                                  d.status === 'taken_late' ||
                                  d.status === 'skipped') && (
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    className="min-h-[48px] rounded-full px-5 text-sm"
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
                    )}
                  </section>
                );
              })}
            </section>
          )}

          {/* #4 Plain-Bangla PRN ("দরকার হলে খাবেন") */}
          {data.prnSchedules.length > 0 && (
            <section className={softCard}>
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-6 py-4">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-teal)] text-white">
                  <Pill className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <h2 className="text-[17px] font-bold text-[var(--ink)]">
                  {bn ? 'দরকার হলে খাবেন' : 'As-Needed Medicines'}
                </h2>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {data.prnSchedules.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <h3 className="break-words text-lg font-bold text-[var(--ink)]">
                        {formatMedicineName(s.nameEn, s.nameBn)}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)] tabular-nums">
                        <span>
                          {fmtNum(s.dosageQty, bn)} {fmtUnit(s.dosageUnit, bn)}
                        </span>
                        {s.stockCount !== null && (
                          <span>
                            ·{' '}
                            {bn
                              ? `বাকি আছে ${fmtNum(s.stockCount, bn)}টি`
                              : `${fmtNum(s.stockCount, bn)} left`}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-[48px] rounded-full px-5 text-base font-semibold"
                      disabled={busyId === s.id}
                      onClick={() => void handleRecordPrn(s.id, false, s.nameEn)}
                    >
                      <Plus className="h-4 w-4" strokeWidth={2} />
                      <span>{bn ? 'নিয়েছি' : 'Log'}</span>
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Focused colorful action buttons */}
          <section className="space-y-4 pt-2">
            <h2 className="px-1 text-base font-bold text-[var(--muted)]">
              {bn ? 'অন্যান্য দরকারি কাজ' : 'More options'}
            </h2>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Link
                href="/patient/prescriptions"
                className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-indigo)] px-2.5 py-3 text-center text-sm leading-snug font-bold text-white transition-[transform,opacity] duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5 sm:px-4 sm:text-base"
              >
                <Plus className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                <span>{bn ? 'প্রেসক্রিপশন' : 'Prescriptions'}</span>
              </Link>
              <Link
                href="/patient/history"
                className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-teal)] px-2.5 py-3 text-center text-sm leading-snug font-bold text-white transition-[transform,opacity] duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5 sm:px-4 sm:text-base"
              >
                <History className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                <span>{bn ? 'প্রেশার ও সুগার' : 'History & BP'}</span>
              </Link>
              <Link
                href="/patient/summary-card"
                className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-amber)] px-2.5 py-3 text-center text-sm leading-snug font-bold text-white transition-[transform,opacity] duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5 sm:px-4 sm:text-base"
              >
                <FileText className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                <span>{bn ? 'ডাক্তারের কার্ড' : 'Visit Card'}</span>
              </Link>
              <Link
                href="/medicines"
                className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-emerald)] px-2.5 py-3 text-center text-sm leading-snug font-bold text-white transition-[transform,opacity] duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5 sm:px-4 sm:text-base"
              >
                <Pill className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                <span>{bn ? 'কম দামের ওষুধ' : 'Savings'}</span>
              </Link>
            </div>
          </section>
        </>
      ) : null}

      {/* Skip reason modal */}
      <Modal
        open={!!skipTarget}
        title={bn ? 'কেন খেতে পারেননি? (না লিখলেও চলবে)' : 'Reason for skipping (optional)'}
        onClose={() => setSkipTarget(null)}
      >
        <form onSubmit={handleSkipSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            {bn ? 'ওষুধ:' : 'Medicine:'}{' '}
            <strong>
              {formatMedicineName(skipTarget?.schedule.nameEn, skipTarget?.schedule.nameBn)}
            </strong>
          </p>
          <Input
            id="skip-reason"
            label={bn ? 'কারণ লিখুন' : 'Reason'}
            placeholder={
              bn ? 'যেমন: বাইরে ছিলাম, ওষুধ শেষ' : 'e.g. Away from home, ran out'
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
                  গত ২০ মিনিটের মধ্যে <strong>{confirmTarget?.medicineName}</strong> ইতিমধ্যে নেওয়া হয়েছে। আপনি কি আবার লিখতে চান?
                </>
              ) : (
                <>
                  <strong>{confirmTarget?.medicineName}</strong> was already taken within the last 20 minutes. Record again?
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

      {/* Medicine Stock modal (sorted LOW -> HIGH) with inline Restock */}
      <Modal
        open={showStockModal}
        title={bn ? 'সব ওষুধের স্টক (কমগুলো আগে)' : 'Medicine Stock (Lowest First)'}
        onClose={() => {
          setShowStockModal(false);
          setRestockTarget(null);
        }}
      >
        {stockList.length === 0 ? (
          <p className="text-base text-[var(--muted)]">
            {bn ? 'এখনো কোনো ওষুধ যোগ করা হয়নি।' : 'No active medicines yet.'}
          </p>
        ) : (
          <div className="space-y-3">
            {stockList.map((item) => {
              const isLow = item.stockCount !== null && item.stockCount <= 5;
              const isMedium =
                item.stockCount !== null && item.stockCount > 5 && item.stockCount <= 10;
              const isEditing = restockTarget?.scheduleId === item.scheduleId;
              return (
                <div
                  key={item.scheduleId}
                  className={`rounded-2xl border px-4 py-3.5 ${
                    isLow
                      ? 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)]'
                      : isMedium
                        ? 'border-[var(--tint-amber-border)] bg-[var(--tint-amber)]'
                        : 'border-[var(--border)] bg-[var(--navbar)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-base font-bold text-[var(--ink)]">
                        {formatMedicineName(item.nameEn, item.nameBn)}
                      </p>
                      <p className="text-sm text-[var(--muted)] tabular-nums">
                        {fmtNum(item.dosageQty, bn)} {fmtUnit(item.dosageUnit, bn)}
                        {item.isPrn ? (bn ? ' · দরকার হলে' : ' · As needed') : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${
                          isLow
                            ? 'bg-[var(--danger)] text-white'
                            : isMedium
                              ? 'bg-[var(--warn)] text-white'
                              : 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                        }`}
                      >
                        {item.stockCount !== null
                          ? bn
                            ? `${fmtNum(item.stockCount, bn)}টি বাকি`
                            : `${fmtNum(item.stockCount, bn)} left`
                          : bn
                            ? 'হিসাব নেই'
                            : 'Not tracked'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setRestockTarget(null);
                          } else {
                            setRestockTarget({
                              scheduleId: item.scheduleId,
                              nameEn: item.nameEn,
                              nameBn: item.nameBn,
                            });
                            setRestockQty('10');
                          }
                        }}
                        className={`inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors ${
                          isEditing
                            ? 'bg-[var(--canvas)] text-[var(--ink)]'
                            : 'bg-[var(--accent)] text-white hover:bg-[var(--primary)]'
                        }`}
                      >
                        <PackagePlus className="h-4 w-4" strokeWidth={2} />
                        <span>
                          {isEditing
                            ? bn
                              ? 'বন্ধ করুন'
                              : 'Close'
                            : bn
                              ? 'নতুন কিনেছি'
                              : 'Add Stock'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={handleRestockSubmit}
                      className="mt-3 space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5"
                    >
                      <div className="flex flex-wrap gap-2">
                        {[10, 20, 30].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRestockQty(String(preset))}
                            className={`inline-flex min-h-[48px] cursor-pointer items-center rounded-full px-4 text-sm font-bold tabular-nums transition-colors ${
                              restockQty === String(preset)
                                ? 'bg-[var(--primary)] text-white'
                                : 'bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--tint-indigo)]'
                            }`}
                          >
                            +{fmtNum(preset, bn)}
                          </button>
                        ))}
                      </div>
                      <Input
                        id={`stock-add-${item.scheduleId}`}
                        type="number"
                        min="1"
                        label={bn ? 'কয়টি নতুন ওষুধ কিনেছেন?' : 'How many units bought?'}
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
                        <Button
                          type="submit"
                          variant="accent"
                          className="rounded-full"
                          disabled={restockBusy}
                        >
                          {restockBusy
                            ? bn
                              ? 'আপডেট হচ্ছে...'
                              : 'Updating...'
                            : bn
                              ? 'আপডেট করুন'
                              : 'Update'}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Early dose warning modal */}
      <Modal
        open={!!earlyWarningDose}
        title={bn ? 'এখনো খাওয়ার সময় হয়নি!' : 'Not Time Yet!'}
        onClose={() => setEarlyWarningDose(null)}
      >
        {earlyWarningDose && data && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] p-4 text-[var(--danger)]">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" strokeWidth={2} />
              <div className="space-y-1 text-base">
                <p className="font-bold">
                  {formatMedicineName(
                    earlyWarningDose.schedule.nameEn,
                    earlyWarningDose.schedule.nameBn,
                  )}
                </p>
                <p className="text-[var(--ink)]">
                  {bn
                    ? `এই ওষুধ খাওয়ার নির্ধারিত সময়: ${formatFullDoseWhen(earlyWarningDose, data.timezone, lang)}।`
                    : `Scheduled time: ${formatFullDoseWhen(earlyWarningDose, data.timezone, lang)}.`}
                </p>
                <p className="text-sm font-medium text-[var(--muted)]">
                  {bn
                    ? 'সময়ের আগে ওষুধ খাবেন না। নির্ধারিত সময়ের ৩০ মিনিট আগে থেকে এটি চিহ্নিত করা যাবে।'
                    : 'Please do not take medicine before its scheduled window (opens 30 minutes before due time).'}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="primary"
                className="min-h-[48px] rounded-full px-6"
                onClick={() => setEarlyWarningDose(null)}
              >
                {bn ? 'বুঝেছি' : 'Got it'}
              </Button>
            </div>
          </div>
        )}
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
