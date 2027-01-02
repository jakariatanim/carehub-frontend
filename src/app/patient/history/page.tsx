'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  History,
  XCircle,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { AuthGate } from '@/components/ui/auth-gate';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { CustomSelect } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { VitalsPanel } from '@/components/vitals';
import {
  fmtNum,
  fmtUnit,
  formatDisplayDate,
  formatLocalTime,
  formatMedicineName,
} from '@/lib/patient-format';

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

type StatusFilter = 'all' | 'taken' | 'pending' | 'missed' | 'skipped';

function getRelativeDateHeading(dateStr: string, tz: string, bn: boolean): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const todayStr = fmt.format(new Date());
    const yesterdayStr = fmt.format(new Date(Date.now() - 86_400_000));
    const display = formatDisplayDate(dateStr, bn);
    if (dateStr === todayStr) return bn ? `আজ · ${display}` : `Today · ${display}`;
    if (dateStr === yesterdayStr) return bn ? `গতকাল · ${display}` : `Yesterday · ${display}`;
    return display;
  } catch {
    return dateStr;
  }
}

function PatientHistoryInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userTz = user?.timezone || 'Asia/Dhaka';
  const mustChangePw = Boolean(user?.mustChangePassword);

  const [activeTab, setActiveTab] = useState<'history' | 'vitals'>('history');
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [medicineFilter, setMedicineFilter] = useState<string>('all');
  const [visibleLimit, setVisibleLimit] = useState(30);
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

  const medicineOptions = useMemo(() => {
    if (!history) return [];
    const map = new Map<string, string>();
    for (const d of history.doses) {
      const key = d.schedule.nameEn;
      if (!map.has(key)) {
        map.set(key, formatMedicineName(d.schedule.nameEn, d.schedule.nameBn));
      }
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [history]);

  const scopedDoses = useMemo(() => {
    if (!history) return [];
    if (medicineFilter === 'all') return history.doses;
    return history.doses.filter((d) => d.schedule.nameEn === medicineFilter);
  }, [history, medicineFilter]);

  const categoryCounts = useMemo(() => {
    const counts = {
      all: scopedDoses.length,
      taken: 0,
      pending: 0,
      missed: 0,
      skipped: 0,
    };
    for (const d of scopedDoses) {
      if (d.status === 'taken' || d.status === 'taken_late') counts.taken++;
      else if (d.status === 'pending') counts.pending++;
      else if (d.status === 'missed') counts.missed++;
      else if (d.status === 'skipped') counts.skipped++;
    }
    return counts;
  }, [scopedDoses]);

  const filteredDoses = useMemo(() => {
    if (statusFilter === 'all') return scopedDoses;
    if (statusFilter === 'taken') {
      return scopedDoses.filter((d) => d.status === 'taken' || d.status === 'taken_late');
    }
    return scopedDoses.filter((d) => d.status === statusFilter);
  }, [scopedDoses, statusFilter]);

  const groupedByDate = useMemo(() => {
    const slice = filteredDoses.slice(0, visibleLimit);
    const groups: Array<{ date: string; items: HistoryDose[] }> = [];
    const map = new Map<string, HistoryDose[]>();
    for (const d of slice) {
      let arr = map.get(d.localScheduledDate);
      if (!arr) {
        arr = [];
        map.set(d.localScheduledDate, arr);
        groups.push({ date: d.localScheduledDate, items: arr });
      }
      arr.push(d);
    }
    return groups;
  }, [filteredDoses, visibleLimit]);

  function selectStatusFilter(next: StatusFilter) {
    setStatusFilter(next);
    setVisibleLimit(30);
  }

  function statusTag(status: HistoryDose['status']) {
    if (status === 'taken') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-emerald)] px-3.5 py-1.5 text-sm font-semibold text-[var(--safe)]">
          <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
          <span>{bn ? 'নেওয়া হয়েছে' : 'Taken'}</span>
        </span>
      );
    }
    if (status === 'taken_late') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-amber)] px-3.5 py-1.5 text-sm font-semibold text-[var(--warn)]">
          <Clock className="h-4 w-4" strokeWidth={2} />
          <span>{bn ? 'দেরিতে নেওয়া হয়েছে' : 'Taken late'}</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-rose)] px-3.5 py-1.5 text-sm font-semibold text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" strokeWidth={2} />
          <span>{bn ? 'মিসড' : 'Missed'}</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-amber)] px-3.5 py-1.5 text-sm font-semibold text-[var(--warn)]">
          <XCircle className="h-4 w-4" strokeWidth={2} />
          <span>{bn ? 'এড়ানো হয়েছে' : 'Skipped'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--tint-indigo)] px-3.5 py-1.5 text-sm font-semibold text-[var(--primary)]">
        <Clock className="h-4 w-4" strokeWidth={2} />
        <span>{bn ? 'বাকি আছে' : 'Pending'}</span>
      </span>
    );
  }

  function emptyMessageForFilter(): string {
    if (statusFilter === 'missed') {
      return bn ? 'দারুণ! এই সময়ে কোনো ওষুধ মিস হয়নি।' : 'Great! No missed doses in this period.';
    }
    if (statusFilter === 'pending') {
      return bn ? 'এই মুহূর্তে কোনো বাকি ডোজ নেই।' : 'No pending doses right now.';
    }
    if (statusFilter === 'skipped') {
      return bn ? 'এই সময়ে কোনো ওষুধ এড়িয়ে যাওয়া হয়নি।' : 'No skipped doses in this period.';
    }
    if (statusFilter === 'taken') {
      return bn ? 'এই সময়ে নেওয়া ডোজের রেকর্ড নেই।' : 'No taken doses recorded in this period.';
    }
    return bn
      ? 'এই সময়ের মধ্যে কোনো ডোজ রেকর্ড পাওয়া যায়নি।'
      : 'No dose records found for this period.';
  }

  const filterChips: Array<{
    key: StatusFilter;
    label: string;
    count: number;
    activeClass: string;
    inactiveClass: string;
  }> = [
    {
      key: 'all',
      label: bn ? 'সবগুলো' : 'All',
      count: categoryCounts.all,
      activeClass: 'bg-[var(--primary)] text-white border-[var(--primary)]',
      inactiveClass:
        'bg-[var(--card)] text-[var(--ink)] border-[var(--border-strong)] hover:bg-[var(--tint-indigo)]',
    },
    {
      key: 'taken',
      label: bn ? 'নেওয়া হয়েছে' : 'Taken',
      count: categoryCounts.taken,
      activeClass: 'bg-[var(--jewel-emerald)] text-white border-[var(--jewel-emerald)]',
      inactiveClass:
        'bg-[var(--tint-emerald)] text-[var(--safe)] border-[var(--tint-emerald-border)] hover:opacity-90',
    },
    {
      key: 'pending',
      label: bn ? 'বাকি আছে' : 'Pending',
      count: categoryCounts.pending,
      activeClass: 'bg-[var(--jewel-teal)] text-white border-[var(--jewel-teal)]',
      inactiveClass:
        'bg-[var(--tint-teal)] text-[var(--jewel-teal)] border-[var(--tint-teal-border)] hover:opacity-90',
    },
    {
      key: 'missed',
      label: bn ? 'মিসড / নেওয়া হয়নি' : 'Missed',
      count: categoryCounts.missed,
      activeClass: 'bg-[var(--jewel-rose)] text-white border-[var(--jewel-rose)]',
      inactiveClass:
        'bg-[var(--tint-rose)] text-[var(--danger)] border-[var(--tint-rose-border)] hover:opacity-90',
    },
    {
      key: 'skipped',
      label: bn ? 'এড়ানো হয়েছে' : 'Skipped',
      count: categoryCounts.skipped,
      activeClass: 'bg-[var(--jewel-amber)] text-white border-[var(--jewel-amber)]',
      inactiveClass:
        'bg-[var(--tint-amber)] text-[var(--warn)] border-[var(--tint-amber-border)] hover:opacity-90',
    },
  ];

  const softCard = 'rounded-3xl border border-[var(--border)] bg-[var(--card)]';

  return (
    <div className="space-y-6">
      {/* Centered, calm hero band (matching Prescriptions redesign; no badge or top icon) */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-6 py-7 text-center sm:px-8 sm:py-9">
        <div className="mx-auto flex max-w-2xl flex-col items-center space-y-2">
          <h1 className="text-[28px] leading-tight font-bold text-[var(--ink)] sm:text-[34px]">
            {bn ? 'হিস্ট্রি ও প্রেশার-সুগার' : 'History & Vitals'}
          </h1>
          <p className="text-base text-[var(--muted)] sm:text-[17px]">
            {bn
              ? 'ওষুধ খাওয়ার ধারাবাহিকতা ও রক্তচাপ/সুগারের রেকর্ড এক জায়গায় সহজে দেখুন।'
              : 'Track medication adherence history and blood pressure / sugar logs easily.'}
          </p>
        </div>

        {/* Centered 2 clean colored tab tiles */}
        <div className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-3">
          <button
            type="button"
            aria-pressed={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-3 text-sm leading-snug font-bold transition-[color,background-color,border-color,opacity] sm:gap-2 sm:px-4 sm:text-base ${
              activeTab === 'history'
                ? 'border-[var(--jewel-indigo)] bg-[var(--jewel-indigo)] text-white'
                : 'border-[var(--tint-indigo-border)] bg-[var(--card)] text-[var(--primary)] hover:bg-[var(--jewel-indigo)] hover:text-white'
            }`}
          >
            <History className="h-5 w-5 shrink-0" strokeWidth={2} />
            <span>{bn ? 'ডোজ হিস্ট্রি' : 'Dose History'}</span>
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'vitals'}
            onClick={() => setActiveTab('vitals')}
            className={`inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[var(--jewel-emerald)] bg-[var(--jewel-emerald)] px-3 text-sm leading-snug font-bold text-white transition-[color,background-color,border-color,opacity] sm:gap-2 sm:px-4 sm:text-base ${
              activeTab === 'vitals'
                ? 'opacity-100'
                : 'opacity-90 hover:opacity-100'
            }`}
          >
            <Activity className="h-5 w-5 shrink-0" strokeWidth={2} />
            <span>{bn ? 'প্রেশার ও সুগার' : 'Vitals Tracker'}</span>
          </button>
        </div>
      </section>

      {activeTab === 'vitals' && userId ? (
        <VitalsPanel patientId={userId} />
      ) : (
        <section className={softCard}>
          {/* Header with range toggle + optional medicine dropdown */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
            <h2 className="text-[19px] font-bold text-[var(--ink)]">
              {bn ? 'ডোজ হিস্ট্রি' : 'Dose History'}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {medicineOptions.length > 1 && (
                <CustomSelect
                  ariaLabel={bn ? 'ওষুধ অনুযায়ী ফিল্টার' : 'Filter by medicine'}
                  value={medicineFilter}
                  onChange={(val) => {
                    setMedicineFilter(val);
                    setVisibleLimit(30);
                  }}
                  options={[
                    { value: 'all', label: bn ? 'সব ওষুধ' : 'All medicines' },
                    ...medicineOptions.map(([key, label]) => ({ value: key, label })),
                  ]}
                />
              )}
              {(['7d', '30d'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRange(r);
                    setVisibleLimit(30);
                  }}
                  className={`min-h-[48px] cursor-pointer rounded-full border px-5 text-sm font-bold transition-colors ${
                    range === r
                      ? 'border-[var(--jewel-indigo)] bg-[var(--jewel-indigo)] text-white'
                      : 'border-[var(--border-strong)] bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--tint-indigo)]'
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
              {/* Clickable summary jewel cards */}
              <div className="grid grid-cols-2 gap-2.5 border-b border-[var(--border)] p-4 sm:gap-3 sm:p-6 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={() => selectStatusFilter('all')}
                  className="cursor-pointer rounded-2xl bg-[var(--jewel-emerald)] px-5 py-4 text-left text-white transition-transform hover:-translate-y-0.5"
                >
                  <p className="text-sm font-medium text-white/90">
                    {bn ? 'নিয়মিততার হার' : 'Adherence rate'}
                  </p>
                  <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                    {fmtNum(history.adherencePct, bn)}%
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => selectStatusFilter('all')}
                  className="cursor-pointer rounded-2xl bg-[var(--jewel-indigo)] px-5 py-4 text-left text-white transition-transform hover:-translate-y-0.5"
                >
                  <p className="text-sm font-medium text-white/90">
                    {bn ? 'মোট ডোজ' : 'Total scheduled'}
                  </p>
                  <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                    {fmtNum(categoryCounts.all, bn)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => selectStatusFilter('taken')}
                  className="cursor-pointer rounded-2xl bg-[var(--jewel-teal)] px-5 py-4 text-left text-white transition-transform hover:-translate-y-0.5"
                >
                  <p className="text-sm font-medium text-white/90">
                    {bn ? 'নেওয়া হয়েছে' : 'Taken'}
                  </p>
                  <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                    {fmtNum(categoryCounts.taken, bn)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    selectStatusFilter(categoryCounts.missed > 0 ? 'missed' : 'pending')
                  }
                  className="cursor-pointer rounded-2xl bg-[var(--jewel-rose)] px-5 py-4 text-left text-white transition-transform hover:-translate-y-0.5"
                >
                  <p className="text-sm font-medium text-white/90">
                    {bn ? 'মিসড / নেওয়া হয়নি' : 'Missed'}
                  </p>
                  <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                    {fmtNum(categoryCounts.missed, bn)}
                  </p>
                </button>
              </div>

              {/* Category filter chips */}
              <div
                role="tablist"
                aria-label={bn ? 'অবস্থা অনুযায়ী ফিল্টার' : 'Filter by status'}
                className="flex flex-wrap gap-2.5 border-b border-[var(--border)] bg-[var(--navbar)] px-5 py-4 sm:px-6"
              >
                {filterChips.map((chip) => {
                  const active = statusFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectStatusFilter(chip.key)}
                      className={`inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors sm:text-base ${
                        active ? chip.activeClass : chip.inactiveClass
                      }`}
                    >
                      <span>{chip.label}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-sm font-bold tabular-nums ${
                          active ? 'bg-white/25 text-white' : 'bg-[var(--card)] text-[var(--ink)]'
                        }`}
                      >
                        {fmtNum(chip.count, bn)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Grouped-by-date dose list */}
              {filteredDoses.length === 0 ? (
                <div className="p-5 sm:p-8">
                  <EmptyState message={emptyMessageForFilter()} />
                </div>
              ) : (
                <>
                  <div className="space-y-4 p-5 sm:p-6">
                    {groupedByDate.map((group) => (
                      <div
                        key={group.date}
                        className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]"
                      >
                        <div className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--navbar)] px-5 py-3">
                          <CalendarDays
                            className="h-4 w-4 shrink-0 text-[var(--primary)]"
                            strokeWidth={2}
                          />
                          <h3 className="text-base font-bold text-[var(--ink)]">
                            {getRelativeDateHeading(group.date, userTz, bn)}
                          </h3>
                        </div>
                        <div className="divide-y divide-[var(--border)]">
                          {group.items.map((d) => (
                            <div
                              key={d.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-[var(--navbar)]/60"
                            >
                              <div className="min-w-0 space-y-1">
                                <p className="break-words text-lg font-bold text-[var(--ink)]">
                                  {formatMedicineName(d.schedule.nameEn, d.schedule.nameBn)}
                                </p>
                                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-[var(--muted)] tabular-nums">
                                  <span className="font-bold text-[var(--primary)]">
                                    {formatLocalTime(d.scheduledAt, userTz, lang)}
                                  </span>
                                  <span>
                                    · {fmtNum(d.schedule.dosageQty, bn)}{' '}
                                    {fmtUnit(d.schedule.dosageUnit, bn)}
                                  </span>
                                  {d.skipReason && (
                                    <span>
                                      · {bn ? 'কারণ:' : 'Reason:'} {d.skipReason}
                                    </span>
                                  )}
                                </p>
                              </div>
                              {statusTag(d.status)}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {filteredDoses.length > visibleLimit && (
                    <div className="border-t border-[var(--border)] px-6 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + 30)}
                        className="inline-flex min-h-[48px] cursor-pointer items-center rounded-full border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-6 text-base font-bold text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-white"
                      >
                        {bn
                          ? `আরও দেখুন (${fmtNum(filteredDoses.length - visibleLimit, bn)}টি বাকি)`
                          : `Show more (${fmtNum(filteredDoses.length - visibleLimit, bn)} left)`}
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
