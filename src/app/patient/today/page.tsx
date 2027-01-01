'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
import {
  fmtNum,
  fmtUnit,
  formatDisplayDate,
  formatLocalTime,
  friendlyZone,
  getLocalHour,
} from '@/lib/patient-format';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { PillVisual } from '@/components/patient/pill-visual';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Disclaimer } from '@/components/ui/disclaimer';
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

function periodOfHour(hour: number): DayPeriod {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 16) return 'noon';
  if (hour >= 16 && hour < 20) return 'evening';
  return 'night';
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
  const [allergies, setAllergies] = useState<AllergyItem[]>([]);
  const [refills, setRefills] = useState<RefillItem[]>([]);
  const [savings, setSavings] = useState<SavingsSummary | null>(null);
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
        setOfflineFallback(false);
        if (allergyRes) setAllergies(allergyRes.data.allergies);
        if (refillRes) setRefills(refillRes.data.items);
        if (savingsRes) setSavings(savingsRes.data);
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
      await apiFetch(`/api/v1/schedules/${restockTarget.schedule_id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ addCount: qty }),
      });
      setRestockTarget(null);
      setNotice({
        tone: 'safe',
        message: bn ? 'ওষুধের সংখ্যা যোগ করা হয়েছে।' : 'Medicine stock updated.',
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
          <span>{bn ? 'মিস হয়েছে' : 'Missed'}</span>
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

  const softCard =
    'overflow-hidden rounded-3xl bg-[var(--card)] shadow-[0_8px_28px_rgba(15,23,42,0.05)]';

  return (
    <div className="space-y-6">
      {/* #2 Calm, uncluttered hero header */}
      <section className="rounded-3xl bg-[var(--tint-indigo)] px-6 py-6 sm:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white shadow-sm">
                <Pill className="h-5 w-5" strokeWidth={1.75} />
              </span>
              {data && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card)] px-3.5 py-1 text-sm font-medium text-[var(--muted)] shadow-sm">
                  <Clock className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {friendlyZone(data.timezone, bn)} · {formatDisplayDate(data.date, bn)}
                  </span>
                </span>
              )}
            </div>
            <h1 className="text-[28px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
              {bn ? 'আজকের ওষুধ' : "Today's Medicines"}
            </h1>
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
            onClick={() => setShowEmergency(true)}
            className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--card)] px-5 text-base font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--tint-rose)]"
          >
            <ShieldAlert className="h-5 w-5 text-[var(--danger)]" strokeWidth={1.75} />
            <span>{bn ? 'জরুরি কার্ড' : 'Emergency Card'}</span>
          </button>
        </div>
      </section>

      {/* #3 Clear 9-second confirmation banner with one-tap Undo */}
      {notice && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-base font-semibold shadow-sm ${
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
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--card)] px-4 text-sm font-bold text-[var(--ink)] shadow-sm hover:bg-[var(--navbar)]"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                <span>{bn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--card)]/60"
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
          {/* Active Alert Banner */}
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
                <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                <span className="truncate font-semibold">
                  {bn ? alerts[0].title_bn : alerts[0].title_en}
                </span>
                {alerts.length > 1 && (
                  <span className="shrink-0 rounded-full bg-[var(--card)] px-2.5 py-0.5 text-xs font-bold tabular-nums">
                    +{fmtNum(alerts.length - 1, bn)}
                  </span>
                )}
              </div>
              <span className="shrink-0 text-sm font-bold underline underline-offset-4">
                {bn ? 'দেখুন' : 'View'}
              </span>
            </Link>
          )}

          {/* #1 BIG SENIOR-FRIENDLY FOCUS CARD: "এখন আপনার ওষুধ" */}
          {data.doses.length === 0 ? (
            <div className={`${softCard} space-y-4 p-8 text-center`}>
              <EmptyState
                message={
                  bn
                    ? 'আজকের জন্য কোনো ওষুধ যোগ করা হয়নি। শুরু করতে প্রেসক্রিপশন বা ওষুধ যোগ করুন।'
                    : 'No scheduled doses for today yet. Add a medicine to get started.'
                }
              />
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/patient/prescriptions">
                  <Button variant="accent" className="min-h-[52px] rounded-full px-6 text-base">
                    <Plus className="h-5 w-5" strokeWidth={1.75} />
                    <span>{bn ? 'নতুন ওষুধ যোগ করুন' : 'Add Medicine'}</span>
                  </Button>
                </Link>
                <Link href="/settings">
                  <Button variant="secondary" className="min-h-[52px] rounded-full px-6 text-base">
                    {bn ? 'পরিবার যুক্ত করুন' : 'Connect Family'}
                  </Button>
                </Link>
              </div>
            </div>
          ) : focusDose ? (
            <section
              className={`rounded-3xl p-6 shadow-[0_12px_36px_rgba(15,23,42,0.08)] sm:p-8 ${
                focusDose.status === 'missed'
                  ? 'border-2 border-[var(--danger)]/25 bg-[var(--tint-rose)]'
                  : 'bg-[var(--card)]'
              }`}
            >
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold ${
                      focusDose.status === 'missed'
                        ? 'bg-[var(--jewel-rose)] text-white'
                        : 'bg-[var(--tint-indigo)] text-[var(--primary)]'
                    }`}
                  >
                    {focusDose.status === 'missed' ? (
                      <>
                        <AlertTriangle className="h-4 w-4" strokeWidth={2} />
                        <span>
                          {bn ? 'সময় পার হয়েছে — মনে করে খেয়ে নিন' : 'Missed — please take it'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-4 w-4" strokeWidth={2} />
                        <span>{bn ? 'এখন / পরবর্তী ওষুধ' : 'Next medicine'}</span>
                      </>
                    )}
                  </span>
                  <span className="text-lg font-bold text-[var(--ink)] tabular-nums">
                    {formatLocalTime(focusDose.scheduledAt, data.timezone, lang)}
                  </span>
                </div>

                <div className="space-y-3">
                  <h2 className="text-[26px] leading-snug font-bold text-[var(--ink)] sm:text-[30px]">
                    {bn
                      ? focusDose.schedule.nameBn || focusDose.schedule.nameEn
                      : focusDose.schedule.nameEn}
                  </h2>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full bg-[var(--canvas)] px-4 py-1.5 text-base font-bold text-[var(--ink)] tabular-nums">
                      {fmtNum(focusDose.schedule.dosageQty, bn)}{' '}
                      {fmtUnit(focusDose.schedule.dosageUnit, bn)}
                    </span>
                    <PillVisual colorLabel={focusDose.schedule.pillColor} large />
                    {focusDose.schedule.stockCount !== null && (
                      <span
                        className={`text-sm font-semibold tabular-nums ${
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
                    className="min-h-[60px] w-full rounded-full text-[20px] font-bold shadow-md"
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
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:bg-[var(--canvas)] hover:text-[var(--ink)]"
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
            <section className="rounded-3xl bg-[var(--tint-emerald)] px-6 py-8 text-center shadow-sm">
              <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--jewel-emerald)] text-white shadow-sm">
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

          {/* #5 Direct One-Tap Family Call Button (always visible outside modal!) */}
          {data.patientCard.emergencyContactPhone ? (
            <a
              href={`tel:${data.patientCard.emergencyContactPhone}`}
              className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-[var(--card)] px-6 text-lg font-bold text-[var(--ink)] shadow-[0_6px_20px_rgba(15,23,42,0.06)] transition-colors hover:bg-[var(--tint-rose)] hover:text-[var(--danger)]"
            >
              <Phone className="h-5 w-5 text-[var(--danger)]" strokeWidth={2} />
              <span>
                {bn ? 'পরিবারে কল করুন' : 'Call Family'} ·{' '}
                <span className="tabular-nums">{data.patientCard.emergencyContactPhone}</span>
              </span>
            </a>
          ) : (
            <Link
              href="/settings"
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[var(--card)] px-6 text-base font-semibold text-[var(--primary)] shadow-sm transition-colors hover:bg-[var(--tint-indigo)]"
            >
              <Phone className="h-5 w-5" strokeWidth={1.75} />
              <span>
                {bn ? 'সেটিংস থেকে পরিবারের ফোন নম্বর যোগ করুন' : 'Add family phone in Settings'}
              </span>
            </Link>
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
                const isExpanded = openPeriods[period] ?? hasPendingOrMissed;
                const takenInGroup = group.filter(
                  (d) => d.status === 'taken' || d.status === 'taken_late',
                ).length;

                return (
                  <section key={period} className={softCard}>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setOpenPeriods((prev) => ({ ...prev, [period]: !isExpanded }))
                      }
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-[var(--navbar)]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`h-3 w-3 rounded-full ${periodMeta[period].dot}`} />
                        <h3 className="text-[17px] font-bold text-[var(--ink)]">
                          {periodMeta[period].label}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                            hasPendingOrMissed
                              ? 'bg-[var(--canvas)] text-[var(--ink)]'
                              : 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                          }`}
                        >
                          {hasPendingOrMissed
                            ? `${fmtNum(takenInGroup, bn)}/${fmtNum(group.length, bn)}`
                            : bn
                              ? 'সব শেষ ✓'
                              : 'Done ✓'}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-5 w-5 text-[var(--muted)]" strokeWidth={1.75} />
                        ) : (
                          <ChevronDown className="h-5 w-5 text-[var(--muted)]" strokeWidth={1.75} />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                        {group.map((d) => {
                          const medName = bn
                            ? d.schedule.nameBn || d.schedule.nameEn
                            : d.schedule.nameEn;
                          return (
                            <div
                              key={d.id}
                              className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 space-y-2">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <h4 className="break-words text-[20px] font-bold text-[var(--ink)]">
                                    {medName}
                                  </h4>
                                  {statusLabelPill(d.status)}
                                </div>
                                <p className="text-base font-medium text-[var(--muted)] tabular-nums">
                                  {formatLocalTime(d.scheduledAt, data.timezone, lang)} ·{' '}
                                  {fmtNum(d.schedule.dosageQty, bn)}{' '}
                                  {fmtUnit(d.schedule.dosageUnit, bn)}
                                </p>
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <PillVisual colorLabel={d.schedule.pillColor} />
                                  {d.schedule.stockCount !== null && (
                                    <span
                                      className={`text-sm font-medium tabular-nums ${
                                        d.schedule.stockCount <= 5
                                          ? 'text-[var(--danger)]'
                                          : 'text-[var(--muted)]'
                                      }`}
                                    >
                                      {bn
                                        ? `বাকি আছে ${fmtNum(d.schedule.stockCount, bn)}টি`
                                        : `${fmtNum(d.schedule.stockCount, bn)} left`}
                                    </span>
                                  )}
                                  {d.skipReason && (
                                    <span className="text-sm text-[var(--muted)]">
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
                                      className="min-h-[54px] rounded-full px-7 text-lg font-bold shadow-sm"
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
                                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-3 py-1.5 text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:text-[var(--ink)]"
                                    >
                                      {bn ? 'এড়িয়ে গেছি' : 'Skip'}
                                    </button>
                                  </>
                                )}
                                {d.status === 'missed' && (
                                  <Button
                                    type="button"
                                    variant="accent"
                                    className="min-h-[54px] rounded-full px-7 text-lg font-bold shadow-sm"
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
                                    className="min-h-[44px] rounded-full px-5 text-sm"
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
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-teal)] text-white shadow-sm">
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
                        {bn ? s.nameBn || s.nameEn : s.nameEn}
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
                        <PillVisual colorLabel={s.pillColor} />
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

          {/* Refill reminders (next 7 days) */}
          {refills.length > 0 && (
            <section className={softCard}>
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-6 py-4">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-amber)] text-white shadow-sm">
                  <PackagePlus className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <h2 className="text-[17px] font-bold text-[var(--ink)]">
                  {bn ? 'যে ওষুধগুলো শীঘ্রই শেষ হবে' : 'Refills due soon'}
                </h2>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {refills.map((r) => (
                  <div
                    key={r.schedule_id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-base font-bold text-[var(--ink)]">
                        {bn ? r.medicine_name_bn || r.medicine_name_en : r.medicine_name_en}
                      </p>
                      <p className="text-sm text-[var(--muted)] tabular-nums">
                        {bn
                          ? `বাকি আছে ${fmtNum(r.stock_count, bn)}টি · প্রায় ${fmtNum(r.remaining_days, bn)} দিন চলবে`
                          : `${fmtNum(r.stock_count, bn)} left · ~${fmtNum(r.remaining_days, bn)} days`}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-[44px] rounded-full px-5 text-sm font-semibold"
                      onClick={() => {
                        setRestockTarget(r);
                        setRestockQty(String(Math.max(10, Math.round(r.suggested_buy_qty || 30))));
                      }}
                    >
                      <PackagePlus className="h-4 w-4" strokeWidth={1.75} />
                      <span>{bn ? 'নতুন কিনেছি' : 'Restock'}</span>
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* #2 Quiet secondary section at the bottom (keeps first screen calm for elderly users) */}
          <section className="space-y-4 pt-2">
            <h2 className="px-1 text-base font-bold text-[var(--muted)]">
              {bn ? 'অন্যান্য দরকারি কাজ' : 'More options'}
            </h2>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Link
                href="/patient/prescriptions"
                className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--tint-indigo)]"
              >
                <Plus className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                <span>{bn ? 'প্রেসক্রিপশন' : 'Prescriptions'}</span>
              </Link>
              <Link
                href="/patient/history"
                className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--tint-teal)]"
              >
                <History className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                <span>{bn ? 'প্রেশার ও সুগার' : 'History & BP'}</span>
              </Link>
              <Link
                href="/patient/summary-card"
                className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--tint-amber)]"
              >
                <FileText className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                <span>{bn ? 'ডাক্তারের কার্ড' : 'Visit Card'}</span>
              </Link>
              <Link
                href="/medicines"
                className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--tint-emerald)]"
              >
                <Pill className="h-4 w-4 text-[var(--safe)]" strokeWidth={1.75} />
                <span>{bn ? 'কম দামের ওষুধ' : 'Savings'}</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--card)] px-5 py-4 shadow-sm">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--ink)] tabular-nums">
                <Flame className="h-5 w-5 text-[var(--warn)]" strokeWidth={1.75} />
                <span>
                  {bn
                    ? `টানা ${fmtNum(data.summary.streakDays, bn)} দিন নিয়মিত ওষুধ খাচ্ছেন`
                    : `${fmtNum(data.summary.streakDays, bn)}-day adherence streak`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playOfflineAlarmSound(data.patientCard.alarmSound);
                  setNotice({
                    tone: 'safe',
                    message: bn ? 'অ্যালার্ম সাউন্ড বাজানো হয়েছে।' : 'Alarm chime played.',
                  });
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--canvas)] px-4 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--tint-indigo)]"
              >
                <Bell className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                <span>{bn ? 'অ্যালার্ম টেস্ট' : 'Test Alarm'}</span>
              </button>
            </div>

            {/* Monthly Savings — tucked cleanly below for patient/family review */}
            {savings && savings.items.length > 0 && (
              <section className={softCard}>
                <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-emerald)] text-white shadow-sm">
                      <Tag className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <h3 className="text-[16px] font-bold text-[var(--ink)]">
                      {bn ? 'কম দামের একই ওষুধ (সাশ্রয়)' : 'Cheaper same-generic options'}
                    </h3>
                  </div>
                  <span className="rounded-full bg-[var(--tint-emerald)] px-3 py-1 text-sm font-bold text-[var(--safe)] tabular-nums">
                    ৳{fmtNum(Math.round(savings.total_monthly_savings_bdt), bn)}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {savings.items.slice(0, 3).map((item) => (
                    <div key={item.schedule_id} className="space-y-1 px-6 py-3.5">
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
                      <p className="text-sm text-[var(--muted)] tabular-nums">
                        {bn
                          ? `মাসে আনুমানিক ৳${fmtNum(Math.round(item.monthly_savings_bdt), bn)} সাশ্রয়`
                          : `Est. ৳${fmtNum(Math.round(item.monthly_savings_bdt), bn)}/mo savings`}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="border-t border-[var(--border)] px-6 py-3">
                  <Link
                    href="/patient/prescriptions"
                    className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[var(--primary)] underline underline-offset-4"
                  >
                    {bn
                      ? 'ডাক্তারের পরামর্শে ব্র্যান্ড পরিবর্তন দেখুন'
                      : 'View brand options in Prescriptions'}
                  </Link>
                </div>
              </section>
            )}
          </section>

          <Disclaimer variant="card" />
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
              {bn
                ? skipTarget?.schedule.nameBn || skipTarget?.schedule.nameEn
                : skipTarget?.schedule.nameEn}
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

      {/* Emergency Card modal */}
      <Modal
        open={showEmergency}
        title={bn ? 'জরুরি স্বাস্থ্য কার্ড' : 'Emergency Health Card'}
        onClose={() => setShowEmergency(false)}
      >
        {data && (
          <div className="space-y-3 text-base text-[var(--ink)]">
            <p>
              {bn ? 'নাম:' : 'Patient:'} <strong>{data.patientCard.name}</strong>
            </p>
            <p>
              {bn ? 'রক্তের গ্রুপ:' : 'Blood Group:'}{' '}
              <strong>{data.patientCard.bloodGroup || (bn ? 'দেওয়া হয়নি' : 'Not set')}</strong>
            </p>
            <p>
              {bn ? 'দীর্ঘমেয়াদী রোগ:' : 'Conditions:'}{' '}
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
                className="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold text-[var(--primary)] underline underline-offset-4"
              >
                {bn ? 'সেটিংস থেকে অ্যালার্জি যোগ বা পরিবর্তন করুন' : 'Manage allergies in Settings'}
              </Link>
            </div>

            {data.patientCard.emergencyContactPhone ? (
              <a
                href={`tel:${data.patientCard.emergencyContactPhone}`}
                className="mt-2 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[var(--jewel-rose)] px-4 py-2 text-base font-bold text-white shadow-sm"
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
        title={bn ? 'নতুন কেনা ওষুধ যোগ করুন' : 'Restock Medicine'}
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
