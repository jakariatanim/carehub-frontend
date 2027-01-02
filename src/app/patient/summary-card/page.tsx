'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  HeartPulse,
  Phone,
  Pill,
  Printer,
  ShieldAlert,
  User,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { AuthGate } from '@/components/ui/auth-gate';
import { ErrorState } from '@/components/ui/error';
import { Skeleton } from '@/components/ui/skeleton';
import { fmtNum, fmtUnit, formatClock24ToLabel, formatMedicineName } from '@/lib/patient-format';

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
    <div className="print-exact print-avoid-break rounded-2xl border border-[var(--border)] bg-[var(--navbar)] p-4 print:border-[var(--border-strong)] print:bg-[var(--navbar)]">
      <div className="mb-1.5 flex items-center justify-between text-sm text-[var(--muted)] tabular-nums">
        <span className="font-bold text-[var(--ink)]">{label}</span>
        <span className="rounded-full bg-[var(--card)] px-2.5 py-0.5 font-semibold text-[var(--primary)]">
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
        <div className="mt-1 flex justify-between text-sm text-[var(--muted)] tabular-nums">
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

  const adherencePct = data ? Math.min(100, Math.max(0, data.adherence.adherencePct)) : 0;

  return (
    <div className="space-y-6">
      {/* Screen-only clean centered hero header (no icon box, no "A4 ভিজিট কার্ড" label) */}
      <section className="no-print rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-6 py-7 text-center sm:px-8 sm:py-9 print:hidden">
        <div className="mx-auto flex max-w-2xl flex-col items-center space-y-2">
          <h1 className="text-[28px] leading-tight font-bold text-[var(--ink)] sm:text-[34px]">
            {bn ? 'ডাক্তার ভিজিট সামারি কার্ড' : 'Doctor Visit Summary Card'}
          </h1>
          <p className="text-base text-[var(--muted)] sm:text-[17px]">
            {bn
              ? 'ডাক্তারের কাছে দেখানোর জন্য এক পাতায় সুন্দরভাবে প্রিন্ট করে নিয়ে যান।'
              : 'Print on one clean A4 page to share easily with your doctor.'}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/patient/history"
            className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-6 text-base font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--primary)] hover:text-white"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={2} />
            <span>{bn ? 'হিস্ট্রিতে ফিরুন' : 'Back to History'}</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-full bg-[var(--accent)] px-7 text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] active:translate-y-0"
          >
            <Printer className="h-5 w-5" strokeWidth={2} />
            <span>{bn ? 'A4 প্রিন্ট করুন' : 'Print A4'}</span>
          </button>
        </div>
      </section>

      {loading ? (
        <Skeleton className="h-64 w-full rounded-3xl" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadSummary()} />
      ) : data ? (
        <article className="print-exact mx-auto max-w-4xl overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--card)] print:max-w-none print:rounded-2xl print:border-[var(--primary)]/25">
          {/* Branded CareHub A4 Letterhead */}
          <header className="print-exact border-b-4 border-[var(--accent)] bg-[var(--primary)] px-6 py-6 text-white sm:px-8 print:px-6 print:py-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <span className="inline-flex shrink-0 items-center rounded-xl bg-white px-3.5 py-2">
                  <img
                    src="/logo.svg"
                    alt="CareHub"
                    className="h-7 w-auto object-contain sm:h-8 print:h-7"
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-bold tracking-tight text-white sm:text-xl">
                    CareHub
                  </p>
                  <p className="text-sm text-white/85">
                    {bn ? 'পরিবারের ওষুধ ও স্বাস্থ্য যত্ন' : 'Family Medicine & Health Care'}
                  </p>
                </div>
              </div>

              <div className="sm:text-right">
                <p className="text-base font-bold text-white sm:text-lg">
                  {bn ? 'রোগীর স্বাস্থ্য সারসংক্ষেপ' : 'Patient Health Summary'}
                </p>
                <p className="mt-0.5 text-sm text-white/85 tabular-nums">
                  {bn ? 'তৈরির তারিখ:' : 'Generated:'}{' '}
                  {new Date(data.generatedAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  ·{' '}
                  {bn
                    ? `গত ${fmtNum(data.periodDays, bn)} দিন`
                    : `Last ${fmtNum(data.periodDays, bn)} days`}
                </p>
              </div>
            </div>
          </header>

          <div className="space-y-6 p-6 sm:p-8 print:space-y-4 print:p-5">
            {/* Patient Identity Section */}
            <section className="print-avoid-break space-y-3">
              <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                <span className="print-exact inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--tint-indigo)] text-[var(--primary)]">
                  <User className="h-4 w-4" strokeWidth={2.2} />
                </span>
                <h2 className="text-lg font-bold text-[var(--primary)]">
                  {bn ? 'রোগীর তথ্য' : 'Patient Information'}
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 print:gap-2">
                <div className="print-exact rounded-2xl border border-[var(--border)] bg-[var(--navbar)] p-3.5 print:rounded-xl print:p-2.5">
                  <p className="text-sm font-medium text-[var(--muted)]">{bn ? 'নাম' : 'Name'}</p>
                  <p className="mt-0.5 text-base font-bold text-[var(--ink)]">
                    {data.patient.name}
                  </p>
                </div>
                <div className="print-exact rounded-2xl border border-[var(--border)] bg-[var(--navbar)] p-3.5 print:rounded-xl print:p-2.5">
                  <p className="text-sm font-medium text-[var(--muted)]">{bn ? 'ফোন' : 'Phone'}</p>
                  <p className="mt-0.5 text-base font-bold text-[var(--ink)] tabular-nums">
                    {data.patient.phone}
                  </p>
                </div>
                <div className="print-exact rounded-2xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] p-3.5 print:rounded-xl print:p-2.5">
                  <p className="text-sm font-medium text-[var(--danger)]">
                    {bn ? 'রক্তের গ্রুপ' : 'Blood Group'}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--danger)]">
                    {data.patient.bloodGroup || (bn ? 'উল্লেখ নেই' : 'Not set')}
                  </p>
                </div>
                <div className="print-exact rounded-2xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-3.5 print:rounded-xl print:p-2.5">
                  <p className="inline-flex items-center gap-1 text-sm font-medium text-[var(--safe)]">
                    <Phone className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>{bn ? 'জরুরি যোগাযোগ' : 'Emergency'}</span>
                  </p>
                  <p className="mt-0.5 text-base font-bold text-[var(--ink)] tabular-nums">
                    {data.patient.emergencyContactPhone || (bn ? 'উল্লেখ নেই' : 'Not set')}
                  </p>
                </div>
              </div>

              <div className="print-exact rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-4 py-3 text-base text-[var(--ink)] print:rounded-xl print:py-2">
                <span className="font-semibold text-[var(--primary)]">
                  {bn ? 'দীর্ঘমেয়াদী রোগ:' : 'Chronic Conditions:'}{' '}
                </span>
                <span className="font-bold">
                  {data.patient.chronicConditions.length > 0
                    ? data.patient.chronicConditions.join(' · ')
                    : bn
                      ? 'উল্লেখ নেই'
                      : 'None listed'}
                </span>
              </div>
            </section>

            {/* Allergy Safety Highlight Box */}
            <section className="print-exact print-avoid-break rounded-2xl border-l-4 border-[var(--danger)] bg-[var(--tint-rose)] p-4 sm:p-5 print:p-3.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 shrink-0 text-[var(--danger)]" strokeWidth={2.2} />
                <h2 className="text-lg font-bold text-[var(--danger)] tabular-nums">
                  {bn
                    ? `যেসব ওষুধে অ্যালার্জি আছে (${fmtNum(data.allergies.length, bn)})`
                    : `Allergic Medicines (${fmtNum(data.allergies.length, bn)})`}
                </h2>
              </div>
              {data.allergies.length === 0 ? (
                <p className="mt-2 text-base text-[var(--ink)]">
                  {bn ? 'কোনো ওষুধের অ্যালার্জি উল্লেখ করা হয়নি।' : 'No known allergies recorded.'}
                </p>
              ) : (
                <ul className="mt-2.5 grid gap-2 sm:grid-cols-2 print:grid-cols-2">
                  {data.allergies.map((a) => (
                    <li
                      key={a.id}
                      className="rounded-xl border border-[var(--tint-rose-border)] bg-white px-3.5 py-2.5 text-base text-[var(--ink)]"
                    >
                      <p className="font-bold text-[var(--danger)]">
                        {a.nameEn} <span className="text-[var(--ink)]">({a.nameBn})</span>
                      </p>
                      {a.reactionNote && (
                        <p className="mt-0.5 text-sm text-[var(--muted)]">{a.reactionNote}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Active Medicines Clean Structured Table */}
            <section className="print-avoid-break space-y-3">
              <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                <span className="print-exact inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--tint-emerald)] text-[var(--safe)]">
                  <Pill className="h-4 w-4" strokeWidth={2.2} />
                </span>
                <h2 className="text-lg font-bold text-[var(--ink)] tabular-nums">
                  {bn
                    ? `চলমান ওষুধসমূহ (${fmtNum(data.activeMedicines.length, bn)})`
                    : `Active Medicines (${fmtNum(data.activeMedicines.length, bn)})`}
                </h2>
              </div>
              {data.activeMedicines.length === 0 ? (
                <p className="text-base text-[var(--muted)]">
                  {bn ? 'কোনো সক্রিয় ওষুধ নেই।' : 'No active medicines.'}
                </p>
              ) : (
                <>
                  {/* Mobile Card View (no horizontal table scroll on phones) */}
                  <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] sm:hidden print:hidden">
                    {data.activeMedicines.map((m, idx) => (
                      <div
                        key={m.id}
                        className={`space-y-1.5 px-4 py-3.5 ${
                          idx % 2 === 1 ? 'bg-[var(--navbar)]' : 'bg-[var(--card)]'
                        }`}
                      >
                        <p className="text-base leading-snug font-bold text-[var(--ink)]">
                          {formatMedicineName(m.nameEn, m.nameBn)}
                        </p>
                        <p className="text-sm text-[var(--muted)] tabular-nums">
                          {bn ? 'পরিমাণ: ' : 'Dose: '}
                          <span className="font-semibold text-[var(--ink)]">
                            {fmtNum(m.dosageQty, bn)} {fmtUnit(m.dosageUnit, bn)}
                          </span>
                        </p>
                        <p className="text-sm font-semibold text-[var(--primary)] tabular-nums">
                          {bn ? 'সময়: ' : 'Time: '}
                          {m.scheduleType === 'prn'
                            ? bn
                              ? 'দরকার হলে খাবেন'
                              : 'As needed'
                            : m.times.map((tm) => formatClock24ToLabel(tm, bn)).join(' · ')}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Tablet / Desktop / Print Table View */}
                  <div className="hidden overflow-x-auto rounded-2xl border border-[var(--border)] sm:block print:block print:rounded-xl">
                    <table className="w-full border-collapse text-left text-base text-[var(--ink)]">
                    <thead>
                      <tr className="print-exact bg-[var(--tint-emerald)] text-sm font-bold text-[var(--safe)]">
                        <th className="px-4 py-2.5">{bn ? 'ওষুধের নাম' : 'Medicine'}</th>
                        <th className="px-4 py-2.5">{bn ? 'পরিমাণ' : 'Dose'}</th>
                        <th className="px-4 py-2.5">{bn ? 'খাওয়ার সময়' : 'Timing'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {data.activeMedicines.map((m, idx) => (
                        <tr
                          key={m.id}
                          className={
                            idx % 2 === 1 ? 'print-exact bg-[var(--navbar)]' : 'bg-[var(--card)]'
                          }
                        >
                          <td className="px-4 py-3 font-bold text-[var(--ink)] print:py-2">
                            {formatMedicineName(m.nameEn, m.nameBn)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap tabular-nums print:py-2">
                            {fmtNum(m.dosageQty, bn)} {fmtUnit(m.dosageUnit, bn)}
                          </td>
                          <td className="px-4 py-3 font-medium text-[var(--primary)] tabular-nums print:py-2">
                            {m.scheduleType === 'prn'
                              ? bn
                                ? 'দরকার হলে খাবেন'
                                : 'As needed'
                              : m.times.map((tm) => formatClock24ToLabel(tm, bn)).join(' · ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </section>

            {/* Adherence Summary Card */}
            <section className="print-avoid-break space-y-3">
              <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                <span className="print-exact inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--tint-teal)] text-[var(--jewel-teal)]">
                  <Activity className="h-4 w-4" strokeWidth={2.2} />
                </span>
                <h2 className="text-lg font-bold text-[var(--ink)] tabular-nums">
                  {bn
                    ? `ওষুধ খাওয়ার নিয়মিততা (গত ${fmtNum(data.periodDays, bn)} দিন)`
                    : `Adherence Summary (Last ${fmtNum(data.periodDays, bn)} Days)`}
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3 print:grid-cols-5 print:gap-2">
                <div className="print-exact col-span-2 rounded-2xl bg-[var(--accent)] px-3 py-2.5 text-center text-white sm:col-span-1 sm:px-4 sm:py-3 print:rounded-xl print:py-2">
                  <p className="text-sm leading-snug font-medium text-white/90">
                    {bn ? 'নিয়মিততা' : 'Rate'}
                  </p>
                  <p className="mt-0.5 text-3xl leading-tight font-bold tabular-nums">
                    {fmtNum(adherencePct, bn)}%
                  </p>
                </div>
                <div className="print-exact rounded-2xl border border-[var(--border)] bg-[var(--navbar)] px-2.5 py-2.5 text-center sm:px-3 sm:py-3 print:rounded-xl print:py-2">
                  <p className="text-sm leading-snug text-[var(--muted)]">{bn ? 'মোট' : 'Total'}</p>
                  <p className="mt-0.5 text-xl font-bold text-[var(--ink)] tabular-nums">
                    {fmtNum(data.adherence.totalScheduled, bn)}
                  </p>
                </div>
                <div className="print-exact rounded-2xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-2.5 py-2.5 text-center sm:px-3 sm:py-3 print:rounded-xl print:py-2">
                  <p className="text-sm leading-snug font-medium text-[var(--safe)]">{bn ? 'খাওয়া' : 'Taken'}</p>
                  <p className="mt-0.5 text-xl font-bold text-[var(--safe)] tabular-nums">
                    {fmtNum(data.adherence.takenCount, bn)}
                  </p>
                </div>
                <div className="print-exact rounded-2xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-2.5 py-2.5 text-center sm:px-3 sm:py-3 print:rounded-xl print:py-2">
                  <p className="text-sm leading-snug font-medium text-[var(--danger)]">
                    {bn ? 'মিসড' : 'Missed'}
                  </p>
                  <p className="mt-0.5 text-xl font-bold text-[var(--danger)] tabular-nums">
                    {fmtNum(data.adherence.missedCount, bn)}
                  </p>
                </div>
                <div className="print-exact rounded-2xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] px-2.5 py-2.5 text-center sm:px-3 sm:py-3 print:rounded-xl print:py-2">
                  <p className="text-sm leading-snug font-medium text-[var(--warn)]">{bn ? 'এড়ানো' : 'Skipped'}</p>
                  <p className="mt-0.5 text-xl font-bold text-[var(--warn)] tabular-nums">
                    {fmtNum(data.adherence.skippedCount, bn)}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Permanent Page 2 for A4 Print: Vitals Trend + Doctor Notes + Branded Footer */}
          <div className="print-page-break space-y-6 border-t border-[var(--border)] px-6 pt-6 pb-6 sm:px-8 sm:pt-7 sm:pb-8 print:space-y-4 print:border-t-0 print:px-5 print:pt-2 print:pb-4">
            {/* Compact branded mini-header shown ONLY on printed Page 2 */}
            <div className="print-exact hidden items-center justify-between border-b-2 border-[var(--accent)] pb-2.5 print:flex">
              <div className="flex items-center gap-2.5">
                <img src="/logo.svg" alt="CareHub" className="h-5 w-auto object-contain" />
                <span className="text-sm font-bold text-[var(--primary)]">
                  CareHub · {data.patient.name}
                </span>
              </div>
              <span className="text-sm font-semibold text-[var(--muted)] tabular-nums">
                {bn ? 'পৃষ্ঠা ২ / ২' : 'Page 2 / 2'}
              </span>
            </div>

            {/* 14-Day Vitals Trend */}
            <section className="space-y-3">
              <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
                <span className="print-exact inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--tint-indigo)] text-[var(--primary)]">
                  <HeartPulse className="h-4 w-4" strokeWidth={2.2} />
                </span>
                <h2 className="text-lg font-bold text-[var(--ink)] tabular-nums">
                  {bn
                    ? `গত ১৪ দিনের প্রেশার ও সুগার ট্রেন্ড (${fmtNum(data.vitalsTrend.length, bn)})`
                    : `14-Day Vitals Trend (${fmtNum(data.vitalsTrend.length, bn)})`}
                </h2>
              </div>

              {(systolicSeries.length >= 2 || sugarSeries.length >= 2) && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2">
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
                <p className="text-base text-[var(--muted)]">
                  {bn
                    ? 'গত ১৪ দিনে কোনো প্রেশার-সুগার রেকর্ড নেই।'
                    : 'No vitals recorded in the last 14 days.'}
                </p>
              ) : (
                <>
                  {/* Mobile Card View for vitals trend (no side-scroll on 360px phones) */}
                  <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] sm:hidden print:hidden">
                    {data.vitalsTrend.map((v, idx) => (
                      <div
                        key={v.id}
                        className={`space-y-2 px-4 py-3.5 tabular-nums ${
                          idx % 2 === 1 ? 'bg-[var(--navbar)]' : 'bg-[var(--card)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--ink)]">
                            {new Date(v.measuredAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB')}
                          </span>
                          {v.isAbnormal ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tint-rose)] px-2.5 py-0.5 text-xs font-bold text-[var(--danger)]">
                              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
                              {bn ? 'সতর্কতা' : 'Alert'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tint-emerald)] px-2.5 py-0.5 text-xs font-bold text-[var(--safe)]">
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                              {bn ? 'স্বাভাবিক' : 'Normal'}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-sm">
                          <div>
                            <p className="text-xs text-[var(--muted)]">{bn ? 'প্রেশার' : 'BP'}</p>
                            <p className="font-semibold text-[var(--ink)]">
                              {v.systolicBp !== null
                                ? `${fmtNum(v.systolicBp, bn)}/${
                                    v.diastolicBp !== null ? fmtNum(v.diastolicBp, bn) : '-'
                                  }`
                                : '-'}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-[var(--muted)]">{bn ? 'সুগার' : 'Sugar'}</p>
                            <p className="font-semibold text-[var(--ink)]">
                              {v.bloodSugarMmol !== null ? fmtNum(v.bloodSugarMmol, bn) : '-'}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-[var(--muted)]">{bn ? 'ওজন' : 'Weight'}</p>
                            <p className="font-semibold text-[var(--ink)]">
                              {v.weightKg !== null ? fmtNum(v.weightKg, bn) : '-'}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Tablet / Desktop / Print Table View */}
                  <div className="hidden overflow-x-auto rounded-2xl border border-[var(--border)] sm:block print:block print:rounded-xl">
                    <table className="w-full border-collapse text-left text-sm text-[var(--ink)] tabular-nums sm:text-base print:text-sm">
                    <thead>
                      <tr className="print-exact bg-[var(--tint-indigo)] font-bold text-[var(--primary)]">
                        <th className="px-4 py-2.5 print:py-2">{bn ? 'তারিখ' : 'Date'}</th>
                        <th className="px-4 py-2.5 print:py-2">{bn ? 'প্রেশার' : 'BP'}</th>
                        <th className="px-4 py-2.5 print:py-2">{bn ? 'সুগার' : 'Sugar'}</th>
                        <th className="px-4 py-2.5 print:py-2">{bn ? 'ওজন' : 'Weight'}</th>
                        <th className="px-4 py-2.5 print:py-2">{bn ? 'অবস্থা' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {data.vitalsTrend.map((v, idx) => (
                        <tr
                          key={v.id}
                          className={`print-avoid-break ${
                            idx % 2 === 1 ? 'print-exact bg-[var(--navbar)]' : 'bg-[var(--card)]'
                          }`}
                        >
                          <td className="px-4 py-2.5 print:py-1.5">
                            {new Date(v.measuredAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB')}
                          </td>
                          <td className="px-4 py-2.5 font-semibold print:py-1.5">
                            {v.systolicBp !== null
                              ? `${fmtNum(v.systolicBp, bn)}/${
                                  v.diastolicBp !== null ? fmtNum(v.diastolicBp, bn) : '-'
                                }`
                              : '-'}
                          </td>
                          <td className="px-4 py-2.5 print:py-1.5">
                            {v.bloodSugarMmol !== null ? fmtNum(v.bloodSugarMmol, bn) : '-'}
                          </td>
                          <td className="px-4 py-2.5 print:py-1.5">
                            {v.weightKg !== null ? fmtNum(v.weightKg, bn) : '-'}
                          </td>
                          <td className="px-4 py-2.5 print:py-1.5">
                            {v.isAbnormal ? (
                              <span className="print-exact inline-flex items-center gap-1 rounded-full bg-[var(--tint-rose)] px-2.5 py-0.5 font-bold text-[var(--danger)]">
                                <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
                                {bn ? 'সতর্কতা' : 'Alert'}
                              </span>
                            ) : (
                              <span className="print-exact inline-flex items-center gap-1 rounded-full bg-[var(--tint-emerald)] px-2.5 py-0.5 font-bold text-[var(--safe)]">
                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                                {bn ? 'স্বাভাবিক' : 'Normal'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </section>

            {/* Doctor Notes area for printed paper */}
            <section className="print-avoid-break rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--navbar)] p-4 print:p-3">
              <p className="text-sm font-bold text-[var(--primary)]">
                {bn
                  ? 'ডাক্তারের মন্তব্য / পরবর্তী ভিজিটের তারিখ:'
                  : "Doctor's Notes / Next Visit Date:"}
              </p>
              <div className="mt-4 space-y-4">
                <div className="border-b border-[var(--border-strong)]" />
                <div className="border-b border-[var(--border-strong)]" />
              </div>
            </section>
          </div>

          {/* Branded CareHub Print Footer */}
          <footer className="print-exact print-avoid-break space-y-1 border-t-2 border-[var(--accent)] bg-[var(--navbar)] px-6 py-3.5 text-center text-sm text-[var(--muted)] sm:px-8 print:px-6 print:py-2.5">
            <p className="font-bold text-[var(--primary)]">
              CareHub · {bn ? 'পরিবারের ওষুধ ও স্বাস্থ্য যত্ন' : 'Family Medicine & Health Care'}
            </p>
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              {bn
                ? 'চিকিৎসা সতর্কবার্তা: এটি চিকিৎসকের বিকল্প নয়। চিকিৎসকের পরামর্শ ছাড়া কোনো ওষুধ পরিবর্তন বা বন্ধ করবেন না।'
                : 'Medical disclaimer: Not a substitute for a doctor. Never change or stop any medicine without consulting a doctor.'}
            </p>
          </footer>
        </article>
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
