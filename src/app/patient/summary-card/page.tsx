'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, FileText, Printer } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { AuthGate } from '@/components/ui/auth-gate';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ErrorState } from '@/components/ui/error';
import { Skeleton } from '@/components/ui/skeleton';
import { fmtNum, fmtUnit, formatClock24ToLabel } from '@/lib/patient-format';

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
  dates,
  label,
  color,
  bn,
}: {
  values: number[];
  dates: string[];
  label: string;
  color: string;
  bn: boolean;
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
    <div className="rounded-2xl bg-[var(--navbar)] p-4 print:border print:border-[var(--border)] print:bg-white">
      <div className="mb-1 flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
        <span className="font-semibold text-[var(--ink)]">{label}</span>
        <span>
          {fmtNum(min, bn)}–{fmtNum(max, bn)}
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
      {dates.length >= 2 && (
        <div className="mt-1 flex justify-between text-xs text-[var(--muted)] tabular-nums">
          <span>{dates[0]}</span>
          <span>{dates[dates.length - 1]}</span>
        </div>
      )}
    </div>
  );
}

function PatientSummaryCardInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const mustChangePw = Boolean(user?.mustChangePassword);

  const [data, setData] = useState<SummaryCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!userId || userRole !== 'PATIENT' || mustChangePw) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await apiFetch<{ success: true; data: SummaryCardData }>(
        `/api/v1/patients/${userId}/summary-card?days=30`,
        { signal: controller.signal },
      );
      setData(res.data);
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
              ? 'ভিজিট কার্ড লোড করা যায়নি।'
              : 'Could not load doctor visit card.',
      );
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }, [userId, userRole, mustChangePw]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const orderedVitals = data ? [...data.vitalsTrend].reverse() : [];
  const bpItems = orderedVitals.filter((v) => v.systolicBp !== null);
  const systolicSeries = bpItems.map((v) => v.systolicBp as number);
  const systolicDates = bpItems.map((v) =>
    new Date(v.measuredAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', {
      day: 'numeric',
      month: 'short',
    }),
  );
  const sugarItems = orderedVitals.filter((v) => v.bloodSugarMmol !== null);
  const sugarSeries = sugarItems.map((v) => v.bloodSugarMmol as number);
  const sugarDates = sugarItems.map((v) =>
    new Date(v.measuredAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', {
      day: 'numeric',
      month: 'short',
    }),
  );

  const softCard =
    'rounded-3xl bg-[var(--card)] p-6 shadow-[0_8px_28px_rgba(15,23,42,0.05)] sm:p-8 print:rounded-none print:border-0 print:bg-white print:p-0 print:shadow-none';

  return (
    <div className="space-y-6">
      {/* Screen-only CareHub-matched hero band */}
      <section className="rounded-3xl bg-[var(--tint-rose)] px-6 py-7 sm:px-8 sm:py-8 print:hidden">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-rose)] text-white shadow-sm">
                <FileText className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full bg-[var(--card)] px-3.5 py-1 text-xs font-semibold text-[var(--ink)] shadow-sm">
                {bn ? 'A4 ভিজিট কার্ড' : 'A4 Visit Card'}
              </span>
            </div>
            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[30px]">
                {bn ? 'ডাক্তার ভিজিট সামারি কার্ড' : 'Doctor Visit Summary Card'}
              </h1>
              <p className="max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
                {bn
                  ? 'A4 পেজে প্রিন্ট করে ডাক্তারের কাছে সহজেই নিয়ে যেতে পারবেন।'
                  : 'Print on A4 paper to bring to your doctor visit.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/patient/history"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--navbar)]"
            >
              <ArrowLeft className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
              <span>{bn ? 'হিস্ট্রিতে ফিরুন' : 'Back to History'}</span>
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <Printer className="h-4 w-4" strokeWidth={1.75} />
              <span>{bn ? 'A4 প্রিন্ট করুন' : 'Print A4'}</span>
            </button>
          </div>
        </div>
      </section>

      {loading ? (
        <Skeleton className="h-64 w-full rounded-3xl" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadSummary()} />
      ) : data ? (
        <section className={`${softCard} space-y-6`}>
          <div className="border-b border-[var(--border)] pb-4">
            <h2 className="text-2xl font-bold text-[var(--ink)]">
              {bn ? 'CareHub — রোগীর সারসংক্ষেপ' : 'CareHub — Patient Summary'}
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)] tabular-nums">
              {bn ? 'তৈরির তারিখ:' : 'Generated:'}{' '}
              {new Date(data.generatedAt).toLocaleString(bn ? 'bn-BD' : 'en-GB')} ·{' '}
              {bn
                ? `সময়কাল: গত ${fmtNum(data.periodDays, bn)} দিন`
                : `Last ${fmtNum(data.periodDays, bn)} days`}
            </p>
          </div>

          <section className="grid gap-3 text-base text-[var(--ink)] sm:grid-cols-2">
            <p>
              {bn ? 'নাম:' : 'Name:'} <strong>{data.patient.name}</strong>
            </p>
            <p className="tabular-nums">
              {bn ? 'ফোন:' : 'Phone:'} <strong>{data.patient.phone}</strong>
            </p>
            <p>
              {bn ? 'রক্তের গ্রুপ:' : 'Blood Group:'}{' '}
              <strong>{data.patient.bloodGroup || (bn ? 'উল্লেখ নেই' : 'Not set')}</strong>
            </p>
            <p className="tabular-nums">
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

          <section className="space-y-2 border-t border-[var(--border)] pt-4">
            <h3 className="text-lg font-bold text-[var(--ink)] tabular-nums">
              {bn
                ? `অ্যালার্জি (${fmtNum(data.allergies.length, bn)})`
                : `Allergies (${fmtNum(data.allergies.length, bn)})`}
            </h3>
            {data.allergies.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                {bn ? 'কোনো অ্যালার্জি উল্লেখ করা হয়নি।' : 'No allergies recorded.'}
              </p>
            ) : (
              <ul className="list-disc space-y-1 pl-5 text-base text-[var(--ink)]">
                {data.allergies.map((a) => (
                  <li key={a.id}>
                    <strong>{a.nameEn}</strong> ({a.nameBn})
                    {a.reactionNote ? ` — ${a.reactionNote}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-4">
            <h3 className="text-lg font-bold text-[var(--ink)] tabular-nums">
              {bn
                ? `চলমান ওষুধসমূহ (${fmtNum(data.activeMedicines.length, bn)})`
                : `Active Medicines (${fmtNum(data.activeMedicines.length, bn)})`}
            </h3>
            {data.activeMedicines.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                {bn ? 'কোনো সক্রিয় ওষুধ নেই।' : 'No active medicines.'}
              </p>
            ) : (
              <div className="space-y-1.5 text-base text-[var(--ink)]">
                {data.activeMedicines.map((m) => (
                  <p key={m.id}>
                    ·{' '}
                    <strong>
                      {bn ? `${m.nameEn}${m.nameBn ? ` / ${m.nameBn}` : ''}` : m.nameEn}
                    </strong>{' '}
                    — {fmtNum(m.dosageQty, bn)} {fmtUnit(m.dosageUnit, bn)} (
                    {m.scheduleType === 'prn'
                      ? bn
                        ? 'দরকার হলে খাবেন'
                        : 'As needed'
                      : m.times.map((tm) => formatClock24ToLabel(tm, bn)).join(', ')}
                    )
                  </p>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2 border-t border-[var(--border)] pt-4">
            <h3 className="text-lg font-bold text-[var(--ink)] tabular-nums">
              {bn
                ? `ওষুধ গ্রহণের হার (গত ${fmtNum(data.periodDays, bn)} দিন)`
                : `Adherence Rate (Last ${fmtNum(data.periodDays, bn)} Days)`}
            </h3>
            <p className="text-base text-[var(--ink)] tabular-nums">
              {bn ? 'নিয়মিততা:' : 'Adherence:'}{' '}
              <strong>{fmtNum(data.adherence.adherencePct, bn)}%</strong> ·{' '}
              {bn ? 'মোট:' : 'Total:'} {fmtNum(data.adherence.totalScheduled, bn)} ·{' '}
              {bn ? 'খাওয়া:' : 'Taken:'} {fmtNum(data.adherence.takenCount, bn)} ·{' '}
              {bn ? 'মিসড:' : 'Missed:'} {fmtNum(data.adherence.missedCount, bn)} ·{' '}
              {bn ? 'এড়ানো:' : 'Skipped:'} {fmtNum(data.adherence.skippedCount, bn)}
            </p>
            {data.adherence.skipReasons.length > 0 && (
              <div className="text-sm text-[var(--muted)]">
                {bn ? 'এড়ানোর কারণ:' : 'Skip reasons:'}{' '}
                {data.adherence.skipReasons
                  .map((r) => `${r.reason} (${fmtNum(r.count, bn)})`)
                  .join(', ')}
              </div>
            )}
          </section>

          <section className="space-y-3 border-t border-[var(--border)] pt-4">
            <h3 className="text-lg font-bold text-[var(--ink)] tabular-nums">
              {bn
                ? `গত ১৪ দিনের প্রেশার ও সুগার ট্রেন্ড (${fmtNum(data.vitalsTrend.length, bn)})`
                : `14-Day Vitals Trend (${fmtNum(data.vitalsTrend.length, bn)})`}
            </h3>

            {(systolicSeries.length >= 2 || sugarSeries.length >= 2) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <MiniTrendChart
                  values={systolicSeries}
                  dates={systolicDates}
                  label={bn ? 'উপরের প্রেশার (মি.মি. পারদ)' : 'Systolic BP (mmHg)'}
                  color="var(--primary)"
                  bn={bn}
                />
                <MiniTrendChart
                  values={sugarSeries}
                  dates={sugarDates}
                  label={bn ? 'ব্লাড সুগার (মিলিমোল/লি.)' : 'Blood Sugar (mmol/L)'}
                  color="var(--accent)"
                  bn={bn}
                />
              </div>
            )}

            {data.vitalsTrend.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                {bn
                  ? 'গত ১৪ দিনে কোনো প্রেশার-সুগার রেকর্ড নেই।'
                  : 'No vitals recorded in the last 14 days.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm text-[var(--ink)] tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                      <th className="py-2 pr-3 font-semibold">{bn ? 'তারিখ' : 'Date'}</th>
                      <th className="py-2 pr-3 font-semibold">{bn ? 'প্রেশার' : 'BP'}</th>
                      <th className="py-2 pr-3 font-semibold">{bn ? 'সুগার' : 'Sugar'}</th>
                      <th className="py-2 pr-3 font-semibold">{bn ? 'ওজন' : 'Weight'}</th>
                      <th className="py-2 font-semibold">{bn ? 'অবস্থা' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.vitalsTrend.map((v) => (
                      <tr key={v.id} className="border-b border-[var(--border)]">
                        <td className="py-2.5 pr-3">
                          {new Date(v.measuredAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB')}
                        </td>
                        <td className="py-2.5 pr-3">
                          {v.systolicBp !== null
                            ? `${fmtNum(v.systolicBp, bn)}/${
                                v.diastolicBp !== null ? fmtNum(v.diastolicBp, bn) : '-'
                              }`
                            : '-'}
                        </td>
                        <td className="py-2.5 pr-3">
                          {v.bloodSugarMmol !== null ? fmtNum(v.bloodSugarMmol, bn) : '-'}
                        </td>
                        <td className="py-2.5 pr-3">
                          {v.weightKg !== null ? fmtNum(v.weightKg, bn) : '-'}
                        </td>
                        <td className="py-2.5">
                          {v.isAbnormal ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--danger)]">
                              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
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
        </section>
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
