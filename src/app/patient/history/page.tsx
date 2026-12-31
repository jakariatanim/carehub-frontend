'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock, FileText, History, XCircle } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Skeleton } from '@/components/ui/skeleton';
import { VitalsPanel } from '@/components/vitals';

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

  const [activeTab, setActiveTab] = useState<'history' | 'vitals'>('history');
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [history, setHistory] = useState<HistoryResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(
    async (selectedRange: '7d' | '30d') => {
      if (!user || user.role !== 'PATIENT' || user.mustChangePassword) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<HistoryResponse>(
          `/api/v1/patients/${user.id}/doses/history?range=${selectedRange}`,
        );
        setHistory(res.data);
      } catch (err) {
        const isBn = bnRef.current;
        setError(
          err instanceof ApiError
            ? isBn
              ? err.messageBn
              : err.messageEn
            : isBn
              ? 'হিস্ট্রি লোড করা যায়নি।'
              : 'Could not load dose history.',
        );
      } finally {
        setLoading(false);
      }
    },
    [user],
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
  useLiveEvents(Boolean(user && user.role === 'PATIENT' && !user.mustChangePassword), handleLiveEvent);

  function statusTag(status: HistoryDose['status']) {
    if (status === 'taken' || status === 'taken_late') {
      return (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--safe)]">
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
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" />
          <span>{bn ? 'মিসড' : 'Missed'}</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--warn)]">
          <XCircle className="h-4 w-4" />
          <span>{bn ? 'এড়ানো হয়েছে' : 'Skipped'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--muted)]">
        <Clock className="h-4 w-4" />
        <span>{bn ? 'বাকি' : 'Pending'}</span>
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">
            {bn ? 'হিস্ট্রি ও Vitals' : 'History & Vitals'}
          </h1>
          <p className="text-base text-[var(--muted)]">
            {bn
              ? 'ওষুধ খাওয়ার ধারাবাহিকতা ও রক্তচাপ/সুগারের রেকর্ড দেখুন।'
              : 'Track medication adherence history and blood pressure / sugar logs.'}
          </p>
        </div>
        <Link href="/patient/summary-card">
          <Button type="button" variant="secondary">
            <FileText className="h-5 w-5 text-[var(--primary)]" />
            <span>{bn ? 'ডাক্তার ভিজিট কার্ড' : 'Doctor Visit Card'}</span>
          </Button>
        </Link>
      </div>

      {/* 2-tab switcher per spec */}
      <div className="grid grid-cols-2 gap-2 sm:max-w-md">
        <Button
          type="button"
          variant={activeTab === 'history' ? 'primary' : 'secondary'}
          onClick={() => setActiveTab('history')}
        >
          <History className="h-4 w-4" />
          <span>{bn ? 'ডোজ হিস্ট্রি' : 'Dose History'}</span>
        </Button>
        <Button
          type="button"
          variant={activeTab === 'vitals' ? 'primary' : 'secondary'}
          onClick={() => setActiveTab('vitals')}
        >
          <Activity className="h-4 w-4" />
          <span>{bn ? 'Vitals ট্র্যাকার' : 'Vitals Tracker'}</span>
        </Button>
      </div>

      {activeTab === 'vitals' && user ? (
        <VitalsPanel patientId={user.id} />
      ) : (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn ? 'ডোজ হিস্ট্রি' : 'Dose History'}
            </h2>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={range === '7d' ? 'primary' : 'secondary'}
                onClick={() => setRange('7d')}
              >
                {bn ? '৭ দিন' : '7 Days'}
              </Button>
              <Button
                type="button"
                variant={range === '30d' ? 'primary' : 'secondary'}
                onClick={() => setRange('30d')}
              >
                {bn ? '৩০ দিন' : '30 Days'}
              </Button>
            </div>
          </div>

          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadHistory(range)} />
          ) : history ? (
            <>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-4">
                <p className="text-sm text-[var(--muted)]">
                  {bn
                    ? `ওষুধ গ্রহণের হার (Adherence — গত ${range === '30d' ? '৩০' : '৭'} দিন)`
                    : `Adherence Rate (last ${range === '30d' ? '30' : '7'} days)`}
                </p>
                <p className="text-3xl font-bold text-[var(--ink)]">{history.adherencePct}%</p>
                <p className="text-sm text-[var(--muted)]">
                  {bn ? 'মোট নির্ধারিত:' : 'Scheduled:'} {history.totalScheduled} •{' '}
                  {bn ? 'খাওয়া হয়েছে:' : 'Taken:'} {history.takenCount}
                </p>
              </div>

              {history.doses.length === 0 ? (
                <EmptyState
                  message={
                    bn
                      ? 'এই সময়ের মধ্যে কোনো ডোজ রেকর্ড পাওয়া যায়নি।'
                      : 'No dose records found for this period.'
                  }
                />
              ) : (
                <div className="space-y-2">
                  {history.doses.slice(0, 50).map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3"
                    >
                      <div>
                        <p className="text-base font-bold text-[var(--ink)]">
                          {bn ? `${d.schedule.nameEn} / ${d.schedule.nameBn}` : d.schedule.nameEn}
                        </p>
                        <p className="text-sm text-[var(--muted)]">
                          {d.localScheduledDate} • {d.schedule.dosageQty} {d.schedule.dosageUnit}
                          {d.skipReason ? ` • ${bn ? 'কারণ:' : 'Reason:'} ${d.skipReason}` : ''}
                        </p>
                      </div>
                      {statusTag(d.status)}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </Card>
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
