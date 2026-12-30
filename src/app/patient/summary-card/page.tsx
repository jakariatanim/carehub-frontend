'use client';

import { useCallback, useEffect, useState } from 'react';
import { Printer, AlertTriangle } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ErrorState } from '@/components/ui/error';
import { Skeleton } from '@/components/ui/skeleton';

interface SummaryCardData {
  generatedAt: string;
  periodDays: number;
  patient: {
    name: string;
    phone: string;
    birthYear: number | null;
    bloodGroup: string | null;
    chronicConditions: string[];
    emergencyContactPhone: string | null;
  };
  allergies: Array<{ id: string; nameEn: string; nameBn: string; reactionNote: string | null }>;
  activeMedicines: Array<{
    id: string;
    nameEn: string;
    dosageQty: number;
    dosageUnit: string;
    scheduleType: string;
    times: string[];
  }>;
  adherence: {
    adherencePct: number;
    totalScheduled: number;
    takenCount: number;
    missedCount: number;
    skippedCount: number;
    skipReasons: Array<{ reason: string; count: number }>;
  };
  vitalsTrend: Array<{
    id: string;
    systolicBp: number | null;
    diastolicBp: number | null;
    bloodSugarMmol: number | null;
    weightKg: number | null;
    pulseBpm: number | null;
    isAbnormal: boolean;
    measuredAt: string;
  }>;
}

export default function PatientSummaryCardPage() {
  const [data, setData] = useState<SummaryCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await apiFetch<{ success: true; data: { user: { id: string } } }>('/api/v1/auth/me');
      const res = await apiFetch<{ success: true; data: SummaryCardData }>(
        `/api/v1/patients/${me.data.user.id}/summary-card?days=30`,
      );
      setData(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageBn : 'ভিজিট কার্ড লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">ডাক্তার ভিজিট সামারি কার্ড</h1>
          <p className="text-base text-[var(--muted)]">
            A4 পেজে প্রিন্ট করে ডাক্তারের কাছে নিয়ে যেতে পারবেন।
          </p>
        </div>
        <Button type="button" variant="accent" onClick={() => window.print()}>
          <Printer className="h-5 w-5" />
          <span>A4 প্রিন্ট করুন</span>
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadSummary()} />
      ) : data ? (
        <Card className="space-y-5 print:border-0 print:p-0">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-2xl font-bold text-[var(--ink)]">CareHub — রোগীর সারসংক্ষেপ</h2>
              <p className="text-sm text-[var(--muted)]">
                তৈরির তারিখ: {new Date(data.generatedAt).toLocaleString('en-GB')} • সময়কাল: গত {data.periodDays} দিন
              </p>
            </div>
          </div>

          <section className="grid gap-2 text-base text-[var(--ink)] sm:grid-cols-2">
            <p>নাম: <strong>{data.patient.name}</strong></p>
            <p>ফোন: <strong>{data.patient.phone}</strong></p>
            <p>রক্তের গ্রুপ: <strong>{data.patient.bloodGroup || 'উল্লেখ নেই'}</strong></p>
            <p>জরুরি যোগাযোগ: <strong>{data.patient.emergencyContactPhone || 'উল্লেখ নেই'}</strong></p>
            <p className="sm:col-span-2">
              দীর্ঘমেয়াদী রোগ:{' '}
              <strong>
                {data.patient.chronicConditions.length > 0
                  ? data.patient.chronicConditions.join(', ')
                  : 'উল্লেখ নেই'}
              </strong>
            </p>
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-3">
            <h3 className="text-lg font-bold text-[var(--ink)]">অ্যালার্জি ({data.allergies.length})</h3>
            {data.allergies.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">কোনো অ্যালার্জি উল্লেখ করা হয়নি।</p>
            ) : (
              <ul className="list-disc pl-5 text-base text-[var(--ink)]">
                {data.allergies.map((a) => (
                  <li key={a.id}>
                    <strong>{a.nameEn}</strong> ({a.nameBn})
                    {a.reactionNote ? ` — ${a.reactionNote}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-3">
            <h3 className="text-lg font-bold text-[var(--ink)]">
              চলমান ওষুধসমূহ ({data.activeMedicines.length})
            </h3>
            {data.activeMedicines.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">কোনো সক্রিয় ওষুধ নেই।</p>
            ) : (
              <div className="space-y-1.5 text-base text-[var(--ink)]">
                {data.activeMedicines.map((m) => (
                  <p key={m.id}>
                    • <strong>{m.nameEn}</strong> — {m.dosageQty} {m.dosageUnit} (
                    {m.scheduleType === 'prn' ? 'প্রয়োজন হলে' : m.times.join(', ')})
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-3">
            <h3 className="text-lg font-bold text-[var(--ink)]">
              ওষুধ গ্রহণের হার (গত {data.periodDays} দিন)
            </h3>
            <p className="text-base text-[var(--ink)]">
              Adherence: <strong>{data.adherence.adherencePct}%</strong> • মোট: {data.adherence.totalScheduled} •
              খাওয়া: {data.adherence.takenCount} • মিসড: {data.adherence.missedCount} • এড়ানো:{' '}
              {data.adherence.skippedCount}
            </p>
            {data.adherence.skipReasons.length > 0 && (
              <div className="text-sm text-[var(--muted)]">
                এড়ানোর কারণ:{' '}
                {data.adherence.skipReasons.map((r) => `${r.reason} (${r.count})`).join(', ')}
              </div>
            )}
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-3">
            <h3 className="text-lg font-bold text-[var(--ink)]">
              গত ১৪ দিনের Vitals ট্রেন্ড ({data.vitalsTrend.length})
            </h3>
            {data.vitalsTrend.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">গত ১৪ দিনে কোনো Vitals রেকর্ড নেই।</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm text-[var(--ink)]">
                  <thead>
                    <tr className="border-b border-[var(--border)]">
                      <th className="py-2 pr-3">তারিখ</th>
                      <th className="py-2 pr-3">BP</th>
                      <th className="py-2 pr-3">সুগার</th>
                      <th className="py-2 pr-3">ওজন</th>
                      <th className="py-2">অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.vitalsTrend.map((v) => (
                      <tr key={v.id} className="border-b border-[var(--border)]">
                        <td className="py-2 pr-3">{new Date(v.measuredAt).toLocaleDateString('en-GB')}</td>
                        <td className="py-2 pr-3">
                          {v.systolicBp !== null ? `${v.systolicBp}/${v.diastolicBp ?? '-'}` : '-'}
                        </td>
                        <td className="py-2 pr-3">{v.bloodSugarMmol ?? '-'}</td>
                        <td className="py-2 pr-3">{v.weightKg ?? '-'}</td>
                        <td className="py-2">
                          {v.isAbnormal ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--danger)]">
                              <AlertTriangle className="h-4 w-4" />
                              সতর্কতা
                            </span>
                          ) : (
                            <span className="text-[var(--safe)]">স্বাভাবিক</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <Disclaimer variant="card" />
        </Card>
      ) : null}
    </div>
  );
}
