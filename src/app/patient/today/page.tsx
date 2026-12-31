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
import { Card } from '@/components/ui/card';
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

type DayPeriod = 'morning' | 'noon' | 'evening' | 'night';

function periodOfHour(hour: number): DayPeriod {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 16) return 'noon';
  if (hour >= 16 && hour < 20) return 'evening';
  return 'night';
}

function PatientTodayInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const [data, setData] = useState<TodayResponse['data'] | null>(null);
  const [allergies, setAllergies] = useState<AllergyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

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

  const loadToday = useCallback(async () => {
    if (!user || user.role !== 'PATIENT' || user.mustChangePassword) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setOfflineFallback(false);
    try {
      const [res, allergyRes] = await Promise.all([
        apiFetch<TodayResponse>(`/api/v1/patients/${user.id}/doses/today`),
        apiFetch<{ success: true; data: { allergies: AllergyItem[] } }>(
          `/api/v1/patients/${user.id}/allergies`,
        ).catch(() => null),
      ]);
      setData(res.data);
      if (allergyRes) setAllergies(allergyRes.data.allergies);
      window.localStorage.setItem(`carehub_doses_${user.id}`, JSON.stringify(res.data));
    } catch (err) {
      const isBn = bnRef.current;
      // Offline cache fallback for network/server errors (never for auth errors)
      if (!(err instanceof ApiError && (err.status === 401 || err.status === 403))) {
        try {
          const cached = window.localStorage.getItem(`carehub_doses_${user.id}`);
          if (cached) {
            setData(JSON.parse(cached) as TodayResponse['data']);
            setOfflineFallback(true);
            setLoading(false);
            return;
          }
        } catch {
          // ignore corrupt cache
        }
      }
      setError(
        err instanceof ApiError
          ? isBn
            ? err.messageBn
            : err.messageEn
          : isBn
            ? 'আজকের ওষুধ লোড করা যায়নি।'
            : 'Could not load today’s doses.',
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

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
  useLiveEvents(Boolean(user && user.role === 'PATIENT' && !user.mustChangePassword), handleLiveEvent);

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
    setBusyId(scheduleId);
    try {
      await apiFetch('/api/v1/doses/prn', {
        method: 'POST',
        body: JSON.stringify({ scheduleId, ...(confirm ? { confirm: true } : {}) }),
      });
      setToast({
        tone: 'safe',
        message: bn ? 'PRN ডোজ সংরক্ষণ হয়েছে।' : 'PRN dose recorded.',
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

  function statusBadge(status: DoseItem['status']) {
    if (status === 'taken' || status === 'taken_late') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--safe)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--safe)]">
          <CheckCircle2 className="h-4 w-4" />
          <span>
            {status === 'taken_late'
              ? bn
                ? 'দেরিতে নেওয়া'
                : 'Taken late'
              : bn
                ? 'খাওয়া হয়েছে'
                : 'Taken'}
          </span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--danger)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" />
          <span>{bn ? 'মিসড' : 'Missed'}</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--warn)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--warn)]">
          <XCircle className="h-4 w-4" />
          <span>{bn ? 'এড়ানো হয়েছে' : 'Skipped'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--muted)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--muted)]">
        <Clock className="h-4 w-4" />
        <span>{bn ? 'বাকি আছে' : 'Pending'}</span>
      </span>
    );
  }

  const periodOrder: DayPeriod[] = ['morning', 'noon', 'evening', 'night'];
  const periodLabels: Record<DayPeriod, string> = {
    morning: bn ? 'সকাল (ভোর ৫ – দুপুর ১২)' : 'Morning (5 AM – 12 PM)',
    noon: bn ? 'দুপুর (১২ – বিকেল ৪)' : 'Noon (12 PM – 4 PM)',
    evening: bn ? 'বিকেল / সন্ধ্যা (৪ – রাত ৮)' : 'Evening (4 PM – 8 PM)',
    night: bn ? 'রাত (৮ – ভোর ৫)' : 'Night (8 PM – 5 AM)',
  };

  const progressPct =
    data && data.summary.total > 0
      ? Math.round((data.summary.taken / data.summary.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">
            {bn ? 'আজকের ওষুধ' : "Today's Medicines"}
          </h1>
          {data && (
            <p className="text-base text-[var(--muted)]">
              {bn ? 'তারিখ:' : 'Date:'} {data.date} ({data.timezone})
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => setShowEmergency(true)}>
            <ShieldAlert className="h-5 w-5 text-[var(--danger)]" />
            <span>{bn ? 'জরুরি কার্ড' : 'Emergency Card'}</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              playOfflineAlarmSound(data?.patientCard.alarmSound);
              setToast({
                tone: 'safe',
                message: bn ? 'অ্যালার্ম সাউন্ড বাজানো হয়েছে।' : 'Alarm chime played.',
              });
            }}
          >
            <Bell className="h-5 w-5 text-[var(--primary)]" />
            <span>{bn ? 'অ্যালার্ম টেস্ট' : 'Test Alarm'}</span>
          </Button>
        </div>
      </div>

      {/* Patient Quick Links */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link href="/patient/prescriptions">
          <Button variant="secondary" className="w-full text-sm">
            <Plus className="h-4 w-4" />
            <span>{bn ? 'প্রেসক্রিপশন' : 'Prescriptions'}</span>
          </Button>
        </Link>
        <Link href="/patient/history">
          <Button variant="secondary" className="w-full text-sm">
            <History className="h-4 w-4" />
            <span>{bn ? 'হিস্ট্রি ও Vitals' : 'History & Vitals'}</span>
          </Button>
        </Link>
        <Link href="/patient/summary-card">
          <Button variant="secondary" className="w-full text-sm">
            <FileText className="h-4 w-4" />
            <span>{bn ? 'ভিজিট কার্ড' : 'Visit Card'}</span>
          </Button>
        </Link>
        <Link href="/medicines">
          <Button variant="secondary" className="w-full text-sm">
            <Pill className="h-4 w-4" />
            <span>{bn ? 'সাশ্রয়ী বিকল্প' : 'Savings'}</span>
          </Button>
        </Link>
      </div>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}
      {offlineFallback && (
        <p className="flex items-center gap-2 rounded-lg border border-[var(--warn)] bg-[var(--navbar)] px-3 py-2 text-sm font-medium text-[var(--warn)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {bn
              ? 'ইন্টারনেট বা সার্ভার সংযোগ পাওয়া যায়নি—সর্বশেষ সংরক্ষিত তালিকা দেখানো হচ্ছে।'
              : 'Showing last cached dose list while offline.'}
          </span>
        </p>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadToday()} />
      ) : data ? (
        <>
          {/* Summary & streak */}
          <Card className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <p className="text-sm text-[var(--muted)]">
                {bn ? 'আজকের অগ্রগতি' : "Today's Progress"}
              </p>
              <p className="text-2xl font-bold text-[var(--ink)]">
                {data.summary.taken} / {data.summary.total}
              </p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--navbar)] border border-[var(--border)]">
                <div
                  className="h-full bg-[var(--safe)] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Flame className="h-8 w-8 shrink-0 text-[var(--accent)]" />
              <div>
                <p className="text-sm text-[var(--muted)]">
                  {bn ? 'ধারাবাহিক স্ট্রিক' : 'Adherence Streak'}
                </p>
                <p className="text-2xl font-bold text-[var(--ink)]">
                  {data.summary.streakDays} {bn ? 'দিন' : 'days'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--ink)]">
              <span>
                {bn ? 'বাকি:' : 'Pending:'} <strong>{data.summary.pending}</strong>
              </span>
              <span>
                {bn ? 'মিসড:' : 'Missed:'} <strong>{data.summary.missed}</strong>
              </span>
              <span>
                {bn ? 'এড়ানো:' : 'Skipped:'} <strong>{data.summary.skipped}</strong>
              </span>
            </div>
          </Card>

          {/* Scheduled doses grouped by Morning / Noon / Evening / Night */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn ? 'নির্ধারিত ডোজসমূহ' : 'Scheduled Doses'}
            </h2>
            {data.doses.length === 0 ? (
              <Card className="space-y-4">
                <EmptyState
                  message={
                    bn
                      ? 'আজকের জন্য এখনো কোনো ওষুধের শিডিউল নেই। শুরু করতে প্রেসক্রিপশন বা ওষুধ যোগ করুন।'
                      : 'No scheduled doses for today yet. Add a prescription or medicine to get started.'
                  }
                />
                <div className="flex flex-wrap justify-center gap-3">
                  <Link href="/patient/prescriptions">
                    <Button variant="accent">
                      <Plus className="h-5 w-5" />
                      <span>{bn ? 'নতুন প্রেসক্রিপশন ও ওষুধ যোগ করুন' : 'Add Prescription / Medicine'}</span>
                    </Button>
                  </Link>
                  <Link href="/settings">
                    <Button variant="secondary">
                      {bn ? 'পরিবার ও কেয়ারগিভার যুক্ত করুন' : 'Connect Caregiver'}
                    </Button>
                  </Link>
                </div>
              </Card>
            ) : (
              periodOrder.map((period) => {
                const group = data.doses.filter(
                  (d) => periodOfHour(getLocalHour(d.scheduledAt, data.timezone)) === period,
                );
                if (group.length === 0) return null;
                return (
                  <div key={period} className="space-y-3 border-l-[3px] border-[var(--primary)] pl-3">
                    <h3 className="text-base font-bold text-[var(--primary)]">
                      {periodLabels[period]}
                    </h3>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {group.map((d) => {
                        const medName = bn
                          ? `${d.schedule.nameEn} / ${d.schedule.nameBn}`
                          : d.schedule.nameEn;
                        return (
                          <Card key={d.id} className="flex flex-col justify-between gap-4">
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h4 className="break-words text-[20px] font-bold text-[var(--ink)]">
                                    {medName}
                                  </h4>
                                  <p className="text-base text-[var(--muted)]">
                                    {d.schedule.dosageQty} {d.schedule.dosageUnit} •{' '}
                                    {formatLocalTime(d.scheduledAt, data.timezone, lang)}
                                  </p>
                                </div>
                                {statusBadge(d.status)}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
                                {d.schedule.pillColor && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--navbar)] px-2 py-0.5">
                                    <Tag className="h-3.5 w-3.5" />
                                    <span>{d.schedule.pillColor}</span>
                                  </span>
                                )}
                                {d.schedule.stockCount !== null && (
                                  <span>
                                    {bn ? 'বাকি স্টক:' : 'Stock:'} {d.schedule.stockCount}
                                  </span>
                                )}
                              </div>

                              {d.skipReason && (
                                <p className="text-sm text-[var(--muted)]">
                                  {bn ? 'কারণ:' : 'Reason:'} {d.skipReason}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                              {d.status === 'pending' && (
                                <>
                                  <Button
                                    type="button"
                                    variant="accent"
                                    disabled={busyId === d.id}
                                    onClick={() =>
                                      void updateDose(d.id, 'taken', {
                                        medicineName: d.schedule.nameEn,
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="h-5 w-5" />
                                    <span>{bn ? 'খেয়েছি' : 'Taken'}</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    disabled={busyId === d.id}
                                    onClick={() => {
                                      setSkipTarget(d);
                                      setSkipReason('');
                                    }}
                                  >
                                    <XCircle className="h-5 w-5" />
                                    <span>{bn ? 'এড়িয়ে গেছি' : 'Skip'}</span>
                                  </Button>
                                </>
                              )}
                              {d.status === 'missed' && (
                                <Button
                                  type="button"
                                  variant="accent"
                                  disabled={busyId === d.id}
                                  onClick={() =>
                                    void updateDose(d.id, 'taken_late', {
                                      medicineName: d.schedule.nameEn,
                                    })
                                  }
                                >
                                  <CheckCircle2 className="h-5 w-5" />
                                  <span>{bn ? 'দেরিতে খেয়েছি' : 'Taken Late'}</span>
                                </Button>
                              )}
                              {(d.status === 'taken' ||
                                d.status === 'taken_late' ||
                                d.status === 'skipped') && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  disabled={busyId === d.id}
                                  onClick={() => void updateDose(d.id, 'undo')}
                                >
                                  <RotateCcw className="h-4 w-4" />
                                  <span>{bn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
                                </Button>
                              )}
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* PRN section */}
          {data.prnSchedules.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--ink)]">
                {bn ? 'প্রয়োজন হলে (PRN) ওষুধ' : 'As-Needed (PRN) Medicines'}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.prnSchedules.map((s) => (
                  <Card key={s.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-bold text-[var(--ink)]">
                        {bn ? s.nameBn || s.nameEn : s.nameEn}
                      </h3>
                      <p className="text-sm text-[var(--muted)]">
                        {s.dosageQty} {s.dosageUnit}
                        {s.stockCount !== null
                          ? ` • ${bn ? 'স্টক:' : 'Stock:'} ${s.stockCount}`
                          : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busyId === s.id}
                      onClick={() => void handleRecordPrn(s.id, false, s.nameEn)}
                    >
                      <Plus className="h-5 w-5" />
                      <span>{bn ? 'নিয়েছি' : 'Log'}</span>
                    </Button>
                  </Card>
                ))}
              </div>
            </section>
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
                ? 'যেমন: বাইরে ছিলাম, ওষুধ শেষ, ডাক্তার বন্ধ করেছেন...'
                : 'e.g. Away from home, ran out, doctor stopped...'
            }
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSkipTarget(null)}>
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary">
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
          <p className="flex items-start gap-2 rounded-lg border border-[var(--warn)] bg-[var(--navbar)] p-3 text-base text-[var(--ink)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)]" />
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
            <Button type="button" variant="secondary" onClick={() => setConfirmTarget(null)}>
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="accent"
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

            <div className="rounded-lg border border-[var(--danger)] bg-[var(--navbar)] p-3">
              <p className="font-bold text-[var(--danger)]">
                {bn ? `অ্যালার্জি (${data.patientCard.allergyCount}টি)` : `Allergies (${data.patientCard.allergyCount})`}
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
            </div>

            {data.patientCard.emergencyContactPhone ? (
              <a
                href={`tel:${data.patientCard.emergencyContactPhone}`}
                className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--danger)] px-4 py-2 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-90 active:translate-y-0"
              >
                <Phone className="h-5 w-5" />
                <span>
                  {bn ? 'জরুরি কল:' : 'Emergency Call:'} {data.patientCard.emergencyContactPhone}
                </span>
              </a>
            ) : (
              <Link href="/settings" onClick={() => setShowEmergency(false)}>
                <Button variant="secondary" className="w-full">
                  {bn ? 'সেটিংস থেকে জরুরি নম্বর যোগ করুন' : 'Add emergency phone in Settings'}
                </Button>
              </Link>
            )}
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
