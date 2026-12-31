'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Printer } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { AuthGate } from '@/components/ui/auth-gate';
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
    nameBn?: string;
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

function MiniTrendChart({
  values,
  label,
  color,
}: {
  values: number[];
  label: string;
  color: string;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 260;
  const h = 56;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (w - 16) + 8;
      const y = h - 8 - ((v - min) / span) * (h - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3">
      <div className="mb-1 flex items-center justify-between text-xs text-[var(--muted)]">
        <span className="font-semibold text-[var(--ink)]">{label}</span>
        <span>
          {min}–{max}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" role="img" aria-label={label}>
        <polyline fill="none" stroke={color} strokeWidth="2.5" points={pts} />
        {values.map((v, i) => {
          const x = (i / (values.length - 1)) * (w - 16) + 8;
          const y = h - 8 - ((v - min) / span) * (h - 16);
          return <circle key={i} cx={x} cy={y} r="3" fill={color} />;
        })}
      </svg>
    </div>
  );
}

function PatientSummaryCardInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const [data, setData] = useState<SummaryCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!user || user.role !== 'PATIENT' || user.mustChangePassword) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ success: true; data: SummaryCardData }>(
        `/api/v1/patients/${user.id}/summary-card?days=30`,
      );
      setData(res.data);
    } catch (err) {
      const isBn = bnRef.current;
      setError(
        err instanceof ApiError
          ? isBn
            ? err.messageBn
            : err.messageEn
          : isBn
            ? 'ভিজিট কার্ড লোড করা যায়নি।'
            : 'Could not load doctor visit card.',
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const orderedVitals = data ? [...data.vitalsTrend].reverse() : [];
  const systolicSeries = orderedVitals
    .map((v) => v.systolicBp)
    .filter((v): v is number => v !== null);
  const sugarSeries = orderedVitals
    .map((v) => v.bloodSugarMmol)
    .filter((v): v is number => v !== null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">
            {bn ? 'ডাক্তার ভিজিট সামারি কার্ড' : 'Doctor Visit Summary Card'}
          </h1>
          <p className="text-base text-[var(--muted)]">
            {bn
              ? 'A4 পেজে প্রিন্ট করে ডাক্তারের কাছে নিয়ে যেতে পারবেন।'
              : 'Print on A4 paper to bring to your doctor visit.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/patient/history">
            <Button type="button" variant="secondary">
              <ArrowLeft className="h-4 w-4" />
              <span>{bn ? 'হিস্ট্রিতে ফিরুন' : 'Back to History'}</span>
            </Button>
          </Link>
          <Button type="button" variant="accent" onClick={() => window.print()}>
            <Printer className="h-5 w-5" />
            <span>{bn ? 'A4 প্রিন্ট করুন' : 'Print A4'}</span>
          </Button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadSummary()} />
      ) : data ? (
        <Card className="space-y-5 print:border-0 print:p-0">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-2xl font-bold text-[var(--ink)]">
                {bn ? 'CareHub — রোগীর সারসংক্ষেপ' : 'CareHub — Patient Summary'}
              </h2>
              <p className="text-sm text-[var(--muted)]">
                {bn ? 'তৈরির তারিখ:' : 'Generated:'}{' '}
                {new Date(data.generatedAt).toLocaleString(bn ? 'bn-BD' : 'en-GB')} •{' '}
                {bn ? `সময়কাল: গত ${data.periodDays} দিন` : `Last ${data.periodDays} days`}
              </p>
            </div>
          </div>

          <section className="grid gap-2 text-base text-[var(--ink)] sm:grid-cols-2">
            <p>
              {bn ? 'নাম:' : 'Name:'} <strong>{data.patient.name}</strong>
            </p>
            <p>
              {bn ? 'ফোন:' : 'Phone:'} <strong>{data.patient.phone}</strong>
            </p>
            <p>
              {bn ? 'রক্তের গ্রুপ:' : 'Blood Group:'}{' '}
              <strong>{data.patient.bloodGroup || (bn ? 'উল্লেখ নেই' : 'Not set')}</strong>
            </p>
            <p>
              {bn ? 'জরুরি যোগাযোগ:' : 'Emergency Contact:'}{' '}
              <strong>{data.patient.emergencyContactPhone || (bn ? 'উল্লেখ নেই' : 'Not set')}</strong>
            </p>
            <p className="sm:col-span-2">
              {bn ? 'দীর্ঘমেয়াদী রোগ:' : 'Chronic Conditions:'}{' '}
              <strong>
                {data.patient.chronicConditions.length > 0
                  ? data.patient.chronicConditions.join(', ')
                  : bn
                    ? 'উল্লেখ নেই'
                    : 'None listed'}
              </strong>
            </p>
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-3">
            <h3 className="text-lg font-bold text-[var(--ink)]">
              {bn ? `অ্যালার্জি (${data.allergies.length})` : `Allergies (${data.allergies.length})`}
            </h3>
            {data.allergies.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                {bn ? 'কোনো অ্যালার্জি উল্লেখ করা হয়নি।' : 'No allergies recorded.'}
              </p>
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
              {bn
                ? `চলমান ওষুধসমূহ (${data.activeMedicines.length})`
                : `Active Medicines (${data.activeMedicines.length})`}
            </h3>
            {data.activeMedicines.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                {bn ? 'কোনো সক্রিয় ওষুধ নেই।' : 'No active medicines.'}
              </p>
            ) : (
              <div className="space-y-1.5 text-base text-[var(--ink)]">
                {data.activeMedicines.map((m) => (
                  <p key={m.id}>
                    • <strong>{bn ? `${m.nameEn}${m.nameBn ? ` / ${m.nameBn}` : ''}` : m.nameEn}</strong> —{' '}
                    {m.dosageQty} {m.dosageUnit} (
                    {m.scheduleType === 'prn'
                      ? bn
                        ? 'প্রয়োজন হলে'
                        : 'As needed'
                      : m.times.join(', ')}
                    )
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-3">
            <h3 className="text-lg font-bold text-[var(--ink)]">
              {bn
                ? `ওষুধ গ্রহণের হার (গত ${data.periodDays} দিন)`
                : `Adherence Rate (Last ${data.periodDays} Days)`}
            </h3>
            <p className="text-base text-[var(--ink)]">
              Adherence: <strong>{data.adherence.adherencePct}%</strong> •{' '}
              {bn ? 'মোট:' : 'Total:'} {data.adherence.totalScheduled} •{' '}
              {bn ? 'খাওয়া:' : 'Taken:'} {data.adherence.takenCount} •{' '}
              {bn ? 'মিসড:' : 'Missed:'} {data.adherence.missedCount} •{' '}
              {bn ? 'এড়ানো:' : 'Skipped:'} {data.adherence.skippedCount}
            </p>
            {data.adherence.skipReasons.length > 0 && (
              <div className="text-sm text-[var(--muted)]">
                {bn ? 'এড়ানোর কারণ:' : 'Skip reasons:'}{' '}
                {data.adherence.skipReasons.map((r) => `${r.reason} (${r.count})`).join(', ')}
              </div>
            )}
          </section>

          <section className="space-y-3 border-t border-[var(--border)] pt-3">
            <h3 className="text-lg font-bold text-[var(--ink)]">
              {bn
                ? `গত ১৪ দিনের Vitals ট্রেন্ড (${data.vitalsTrend.length})`
                : `14-Day Vitals Trend (${data.vitalsTrend.length})`}
            </h3>

            {(systolicSeries.length >= 2 || sugarSeries.length >= 2) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <MiniTrendChart
                  values={systolicSeries}
                  label={bn ? 'সিস্টোলিক BP (mmHg)' : 'Systolic BP (mmHg)'}
                  color="var(--primary)"
                />
                <MiniTrendChart
                  values={sugarSeries}
                  label={bn ? 'ব্লাড সুগার (mmol/L)' : 'Blood Sugar (mmol/L)'}
                  color="var(--accent)"
                />
              </div>
            )}

            {data.vitalsTrend.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                {bn ? 'গত ১৪ দিনে কোনো Vitals রেকর্ড নেই।' : 'No vitals recorded in the last 14 days.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm text-[var(--ink)]">
                  <thead>
                    <tr className="border-b border-[var(--border)]">
                      <th className="py-2 pr-3">{bn ? 'তারিখ' : 'Date'}</th>
                      <th className="py-2 pr-3">BP</th>
                      <th className="py-2 pr-3">{bn ? 'সুগার' : 'Sugar'}</th>
                      <th className="py-2 pr-3">{bn ? 'ওজন' : 'Weight'}</th>
                      <th className="py-2">{bn ? 'অবস্থা' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.vitalsTrend.map((v) => (
                      <tr key={v.id} className="border-b border-[var(--border)]">
                        <td className="py-2 pr-3">
                          {new Date(v.measuredAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB')}
                        </td>
                        <td className="py-2 pr-3">
                          {v.systolicBp !== null ? `${v.systolicBp}/${v.diastolicBp ?? '-'}` : '-'}
                        </td>
                        <td className="py-2 pr-3">{v.bloodSugarMmol ?? '-'}</td>
                        <td className="py-2 pr-3">{v.weightKg ?? '-'}</td>
                        <td className="py-2">
                          {v.isAbnormal ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--danger)]">
                              <AlertTriangle className="h-4 w-4" />
                              {bn ? 'সতর্কতা' : 'Alert'}
                            </span>
                          ) : (
                            <span className="text-[var(--safe)]">
                              {bn ? 'স্বাভাবিক' : 'Normal'}
                            </span>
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
          <Disclaimer variant="footer" />
        </Card>
      ) : null}
    </div>
  );
}

export default function PatientSummaryCardPage() {
  return (
    <AuthGate allowedRoles={['PATIENT']}>
      <PatientSummaryCardInner />
    </AuthGate>
  );
}
