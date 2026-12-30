'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileText, XCircle, AlertTriangle, Clock } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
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

export default function PatientHistoryPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [history, setHistory] = useState<HistoryResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async (selectedRange: '7d' | '30d') => {
    setLoading(true);
    setError(null);
    try {
      const me = await apiFetch<{ success: true; data: { user: { id: string } } }>('/api/v1/auth/me');
      const uid = me.data.user.id;
      setUserId(uid);
      const res = await apiFetch<HistoryResponse>(
        `/api/v1/patients/${uid}/doses/history?range=${selectedRange}`,
      );
      setHistory(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageBn : 'হিস্ট্রি লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory(range);
  }, [loadHistory, range]);

  const handleLiveEvent = useCallback(
    (payload: LiveEventPayload) => {
      if (payload.event === 'dose_updated' || payload.event === 'vitals_updated') {
        void loadHistory(range);
      }
    },
    [loadHistory, range],
  );
  useLiveEvents(true, handleLiveEvent);

  function statusTag(status: HistoryDose['status']) {
    if (status === 'taken' || status === 'taken_late') {
      return (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--safe)]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{status === 'taken_late' ? 'দেরিতে নেওয়া' : 'খাওয়া হয়েছে'}</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" />
          <span>মিসড</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--warn)]">
          <XCircle className="h-4 w-4" />
          <span>এড়ানো হয়েছে</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--muted)]">
        <Clock className="h-4 w-4" />
        <span>বাকি</span>
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">হিস্ট্রি ও Vitals</h1>
          <p className="text-base text-[var(--muted)]">
            ওষুধ খাওয়ার ধারাবাহিকতা ও রক্তচাপ/সুগারের রেকর্ড দেখুন।
          </p>
        </div>
        <Link href="/patient/summary-card">
          <Button type="button" variant="secondary">
            <FileText className="h-5 w-5 text-[var(--primary)]" />
            <span>ডাক্তার ভিজিট কার্ড</span>
          </Button>
        </Link>
      </div>

      {/* Vitals Panel */}
      {userId && <VitalsPanel patientId={userId} />}

      {/* Dose History Section */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[var(--ink)]">ডোজ হিস্ট্রি</h2>
          <div className="flex gap-2">
            <Button
              type="button"
              variant={range === '7d' ? 'primary' : 'secondary'}
              onClick={() => setRange('7d')}
            >
              ৭ দিন
            </Button>
            <Button
              type="button"
              variant={range === '30d' ? 'primary' : 'secondary'}
              onClick={() => setRange('30d')}
            >
              ৩০ দিন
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
                ওষুধ গ্রহণের হার (Adherence — গত {range === '30d' ? '৩০' : '৭'} দিন)
              </p>
              <p className="text-3xl font-bold text-[var(--ink)]">{history.adherencePct}%</p>
              <p className="text-sm text-[var(--muted)]">
                মোট নির্ধারিত: {history.totalScheduled} • খাওয়া হয়েছে: {history.takenCount}
              </p>
            </div>

            {history.doses.length === 0 ? (
              <EmptyState message="এই সময়ের মধ্যে কোনো ডোজ রেকর্ড পাওয়া যায়নি।" />
            ) : (
              <div className="space-y-2">
                {history.doses.slice(0, 30).map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3"
                  >
                    <div>
                      <p className="text-base font-bold text-[var(--ink)]">{d.schedule.nameEn}</p>
                      <p className="text-sm text-[var(--muted)]">
                        {d.localScheduledDate} • {d.schedule.dosageQty} {d.schedule.dosageUnit}
                        {d.skipReason ? ` • কারণ: ${d.skipReason}` : ''}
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
    </div>
  );
}
