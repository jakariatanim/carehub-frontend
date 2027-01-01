'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  History,
  XCircle,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { AuthGate } from '@/components/ui/auth-gate';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Skeleton } from '@/components/ui/skeleton';
import { VitalsPanel } from '@/components/vitals';
import { fmtNum, fmtUnit } from '@/lib/patient-format';

interface HistoryDose {
  id: string;
  localScheduledDate: string;
  scheduledAt: string;
  status: 'pending' | 'taken' | 'taken_late' | 'skipped' | 'missed' | 'cancelled';
  skipReason: string | null;
  schedule: {
    nameEn: string;
    nameBn: string;
    dosageQty: number;
    dosageUnit: string;
    scheduleType: string;
  };
}

interface HistoryResponse {
  success: true;
  data: {
    range: '7d' | '30d';
    adherencePct: number;
    totalScheduled: number;
    takenCount: number;
    doses: HistoryDose[];
  };
}

function PatientHistoryInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const mustChangePw = Boolean(user?.mustChangePassword);

  const [activeTab, setActiveTab] = useState<'history' | 'vitals'>('history');
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [visibleLimit, setVisibleLimit] = useState(25);
  const [history, setHistory] = useState<HistoryResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(
    async (selectedRange: '7d' | '30d') => {
      if (!userId || userRole !== 'PATIENT' || mustChangePw) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);
      try {
        const res = await apiFetch<HistoryResponse>(
          `/api/v1/patients/${userId}/doses/history?range=${selectedRange}`,
          { signal: controller.signal },
        );
        setHistory(res.data);
      } catch (err) {
        const isBn = bnRef.current;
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
                ? 'হিস্ট্রি লোড করা যায়নি।'
                : 'Could not load dose history.',
        );
      } finally {
        window.clearTimeout(timer);
        setLoading(false);
      }
    },
    [userId, userRole, mustChangePw],
  );

  useEffect(() => {
    void loadHistory(range);
  }, [loadHistory, range]);

  const handleLiveEvent = useCallback(
    (payload: LiveEventPayload) => {
      if (
        payload.event === 'dose_updated' ||
        payload.event === 'alerts_updated' ||
        payload.event === 'poll_tick'
      ) {
        void loadHistory(range);
      }
    },
    [loadHistory, range],
  );
  useLiveEvents(Boolean(userId && userRole === 'PATIENT' && !mustChangePw), handleLiveEvent);

  function statusTag(status: HistoryDose['status']) {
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
        <span>{bn ? 'বাকি' : 'Pending'}</span>
      </span>
    );
  }

  const softCard =
    'overflow-hidden rounded-3xl bg-[var(--card)] shadow-[0_8px_28px_rgba(15,23,42,0.05)]';

  return (
    <div className="space-y-6">
      {/* Airy CareHub-matched hero band */}
      <section className="rounded-3xl bg-[var(--tint-indigo)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-teal)] text-white shadow-sm">
                <History className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full bg-[var(--card)] px-3.5 py-1 text-xs font-semibold text-[var(--primary)] shadow-sm">
                {bn ? 'রোগী' : 'Patient'}
              </span>
            </div>
            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[30px]">
                {bn ? 'হিস্ট্রি ও প্রেশার-সুগার' : 'History & Vitals'}
              </h1>
              <p className="max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
                {bn
                  ? 'ওষুধ খাওয়ার ধারাবাহিকতা ও রক্তচাপ/সুগারের রেকর্ড এক জায়গায় দেখুন।'
                  : 'Track medication adherence history and blood pressure / sugar logs.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/patient/today"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--navbar)]"
            >
              <ArrowLeft className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
              <span>{bn ? 'আজকের ওষুধ' : 'Today'}</span>
            </Link>
            <Link
              href="/patient/summary-card"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <FileText className="h-4 w-4" strokeWidth={1.75} />
              <span>{bn ? 'ডাক্তার ভিজিট কার্ড' : 'Doctor Visit Card'}</span>
            </Link>
          </div>
        </div>

        {/* 2 clean tab tiles */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md">
          <button
            type="button"
            aria-pressed={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`cursor-pointer rounded-2xl px-5 py-3.5 text-left text-sm font-semibold shadow-sm transition-opacity ${
              activeTab === 'history'
                ? 'bg-[var(--jewel-indigo)] text-white ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                : 'bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--navbar)]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <History className="h-4 w-4" strokeWidth={1.75} />
              <span>{bn ? 'ডোজ হিস্ট্রি' : 'Dose History'}</span>
            </span>
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'vitals'}
            onClick={() => setActiveTab('vitals')}
            className={`cursor-pointer rounded-2xl px-5 py-3.5 text-left text-sm font-semibold shadow-sm transition-opacity ${
              activeTab === 'vitals'
                ? 'bg-[var(--jewel-teal)] text-white ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                : 'bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--navbar)]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Activity className="h-4 w-4" strokeWidth={1.75} />
              <span>{bn ? 'প্রেশার ও সুগার' : 'Vitals Tracker'}</span>
            </span>
          </button>
        </div>
      </section>

      {activeTab === 'vitals' && userId ? (
        <VitalsPanel patientId={userId} />
      ) : (
        <section className={softCard}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
            <h2 className="text-[17px] font-bold text-[var(--ink)]">
              {bn ? 'ডোজ হিস্ট্রি' : 'Dose History'}
            </h2>
            <div className="flex gap-2">
              {(['7d', '30d'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRange(r);
                    setVisibleLimit(25);
                  }}
                  className={`min-h-[44px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                    range === r
                      ? 'bg-[var(--jewel-indigo)] text-white shadow-sm'
                      : 'bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--tint-indigo)]'
                  }`}
                >
                  {r === '7d' ? (bn ? '৭ দিন' : '7 Days') : bn ? '৩০ দিন' : '30 Days'}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-16 w-full rounded-2xl" />
            </div>
          ) : error ? (
            <div className="p-6">
              <ErrorState message={error} onRetry={() => void loadHistory(range)} />
            </div>
          ) : history ? (
            <>
              <div className="grid grid-cols-1 gap-3 border-b border-[var(--border)] p-6 sm:grid-cols-3">
                <div className="rounded-2xl bg-[var(--jewel-emerald)] px-5 py-4 text-white shadow-sm">
                  <p className="text-xs font-medium text-white/80">
                    {bn ? 'নিয়মিততার হার' : 'Adherence rate'}
                  </p>
                  <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                    {fmtNum(history.adherencePct, bn)}%
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--jewel-indigo)] px-5 py-4 text-white shadow-sm">
                  <p className="text-xs font-medium text-white/80">
                    {bn ? 'মোট নির্ধারিত ডোজ' : 'Total scheduled'}
                  </p>
                  <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                    {fmtNum(history.totalScheduled, bn)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--jewel-teal)] px-5 py-4 text-white shadow-sm">
                  <p className="text-xs font-medium text-white/80">
                    {bn ? 'নেওয়া হয়েছে' : 'Taken'}
                  </p>
                  <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                    {fmtNum(history.takenCount, bn)}
                  </p>
                </div>
              </div>

              {history.doses.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    message={
                      bn
                        ? 'এই সময়ের মধ্যে কোনো ডোজ রেকর্ড পাওয়া যায়নি।'
                        : 'No dose records found for this period.'
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="divide-y divide-[var(--border)]">
                    {history.doses.slice(0, visibleLimit).map((d) => (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 transition-colors hover:bg-[var(--navbar)]"
                      >
                        <div className="min-w-0">
                          <p className="break-words text-base font-bold text-[var(--ink)]">
                            {bn ? d.schedule.nameBn || d.schedule.nameEn : d.schedule.nameEn}
                          </p>
                          <p className="text-xs font-medium text-[var(--muted)] tabular-nums">
                            {d.localScheduledDate} · {fmtNum(d.schedule.dosageQty, bn)}{' '}
                            {fmtUnit(d.schedule.dosageUnit, bn)}
                            {d.skipReason ? ` · ${bn ? 'কারণ:' : 'Reason:'} ${d.skipReason}` : ''}
                          </p>
                        </div>
                        {statusTag(d.status)}
                      </div>
                    ))}
                  </div>
                  {history.doses.length > visibleLimit && (
                    <div className="border-t border-[var(--border)] px-6 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + 25)}
                        className="cursor-pointer rounded-full bg-[var(--tint-indigo)] px-5 py-2 text-sm font-semibold text-[var(--primary)] hover:opacity-85"
                      >
                        {bn
                          ? `আরও দেখুন (${fmtNum(history.doses.length - visibleLimit, bn)}টি বাকি)`
                          : `Show more (${fmtNum(history.doses.length - visibleLimit, bn)} left)`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          ) : null}
        </section>
      )}
    </div>
  );
}

export default function PatientHistoryPage() {
  return (
    <AuthGate allowedRoles={['PATIENT']}>
      <PatientHistoryInner />
    </AuthGate>
  );
}
