'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Database,
  FlaskConical,
  LayoutGrid,
  Lock,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Toast } from '@/components/ui/toast';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

interface OverviewData {
  users: { total: number; active_patients: number; active_caregivers: number; active_admins: number };
  catalog: {
    generics: number;
    brands: number;
    verified_brands: number;
    interactions: number;
    draft_interactions: number;
    verified_interactions: number;
  };
  jobs: { pending: number; processing: number; done: number; failed: number };
  worker_heartbeat_age_seconds: number | null;
}

interface DataQualityData {
  unverified_brands_count: number;
  draft_interactions_count: number;
  brands_missing_pill_info_count: number;
  generics_without_brands_count: number;
}

interface JobItem {
  id: string;
  trigger: string;
  status: 'pending' | 'processing' | 'done' | 'failed';
  attempts: number;
  duration_ms: number | null;
  last_error: string | null;
  created_at: string;
}

interface AuditItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  diff_json: Record<string, unknown> | null;
  actor: { id: string; name: string; role: string };
  created_at: string;
}

interface GenericOption {
  id: string;
  name_en: string;
  name_bn: string;
}

interface SimMatch {
  id: string;
  generic_a: { name_en: string };
  generic_b: { name_en: string };
  severity: 'RED' | 'YELLOW';
  warning_bn: string;
  warning_en: string | null;
  review_status: 'draft' | 'verified';
}

function AdminOpsInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [dq, setDq] = useState<DataQualityData | null>(null);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [jobFilter, setJobFilter] = useState<'all' | 'pending' | 'processing' | 'done' | 'failed'>('all');
  const [audits, setAudits] = useState<AuditItem[]>([]);
  const [generics, setGenerics] = useState<GenericOption[]>([]);
  const [busy, setBusy] = useState(false);

  // Simulator state
  const [selectedGenIds, setSelectedGenIds] = useState<string[]>([]);
  const [simResults, setSimResults] = useState<SimMatch[] | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAll = useCallback(async () => {
    if (!user || user.role !== 'ADMIN' || user.mustChangePassword) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ovRes, dqRes, jobsRes, auditRes, genRes] = await Promise.all([
        apiFetch<{ success: true; data: OverviewData }>('/api/v1/admin/overview'),
        apiFetch<{ success: true; data: DataQualityData }>('/api/v1/admin/data-quality'),
        apiFetch<{ success: true; data: { items: JobItem[] } }>('/api/v1/admin/jobs'),
        apiFetch<{ success: true; data: { items: AuditItem[] } }>('/api/v1/admin/audit-logs'),
        apiFetch<{ success: true; data: { items: GenericOption[] } }>('/api/v1/admin/generics'),
      ]);
      setOverview(ovRes.data);
      setDq(dqRes.data);
      setJobs(jobsRes.data.items);
      setAudits(auditRes.data.items);
      setGenerics(genRes.data.items);
    } catch (err) {
      const l = langRef.current;
      setError(
        err instanceof ApiError
          ? l === 'bn'
            ? err.messageBn
            : err.messageEn
          : t(l, 'errorGeneric'),
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRetryJob = async (id: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/jobs/${id}/retry`, { method: 'POST' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll();
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const handleRetryAllFailed = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/admin/jobs/retry-failed', { method: 'POST' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll();
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const toggleGenericSelection = (id: string) => {
    setSelectedGenIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSimulate = async () => {
    if (selectedGenIds.length < 2) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ success: true; data: { matches: SimMatch[] } }>(
        '/api/v1/admin/interactions/simulate',
        { method: 'POST', body: JSON.stringify({ generic_ids: selectedGenIds }) },
      );
      setSimResults(res.data.matches);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const filteredJobs = jobFilter === 'all' ? jobs : jobs.filter((j) => j.status === jobFilter);
  const heartbeatAge = overview?.worker_heartbeat_age_seconds;
  const heartbeatHealthy = heartbeatAge !== null && heartbeatAge !== undefined && heartbeatAge < 300;

  return (
    <div className="space-y-6">
      <ScrollReveal>
        <section className="space-y-4 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--card)] text-[var(--primary)] shadow-sm">
                <Shield className="h-6 w-6" />
              </span>
              <div className="space-y-1">
                <h1 className="text-2xl font-bold text-[var(--ink)]">
                  {t(lang, 'adminOpsTitle')}
                </h1>
                <p className="text-base text-[var(--muted)]">{t(lang, 'adminOpsSubtitle')}</p>
              </div>
            </div>
            <Link href="/admin/catalog" className="group">
              <Button
                variant="accent"
                className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <LayoutGrid className="h-4 w-4 transition-transform duration-200 group-hover:scale-105" />
                <span>{t(lang, 'openCatalogBtn')}</span>
              </Button>
            </Link>
          </div>
          <p className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-sm font-medium text-[var(--muted)]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span>{t(lang, 'catalogPrivacyNote')}</span>
          </p>
        </section>
      </ScrollReveal>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm"
            >
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadAll()} />
      ) : (
        <div className="space-y-6">
          {/* 6 Privacy-safe KPI cards per spec */}
          <ScrollReveal delay={40}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <p className="text-sm font-semibold text-[var(--muted)]">{t(lang, 'kpiUsersLabel')}</p>
                <p className="text-2xl font-bold text-[var(--ink)]">{overview?.users.total ?? 0}</p>
                <p className="text-xs font-medium text-[var(--muted)]">
                  P: {overview?.users.active_patients ?? 0} · C:{' '}
                  {overview?.users.active_caregivers ?? 0} · A: {overview?.users.active_admins ?? 0}
                </p>
              </div>
              <div className="space-y-1.5 rounded-2xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <p className="text-sm font-semibold text-[var(--muted)]">
                  {bn ? 'সক্রিয় রোগী ও কেয়ারগিভার' : 'Active Patients & Caregivers'}
                </p>
                <p className="text-2xl font-bold text-[var(--ink)]">
                  {(overview?.users.active_patients ?? 0) + (overview?.users.active_caregivers ?? 0)}
                </p>
                <p className="text-xs font-medium text-[var(--muted)]">
                  {bn ? 'রোগী:' : 'Patients:'} {overview?.users.active_patients ?? 0} ·{' '}
                  {bn ? 'কেয়ারগিভার:' : 'Caregivers:'} {overview?.users.active_caregivers ?? 0}
                </p>
              </div>
              <div className="space-y-1.5 rounded-2xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <p className="text-sm font-semibold text-[var(--muted)]">{t(lang, 'kpiBrandsLabel')}</p>
                <p className="text-2xl font-bold text-[var(--ink)]">
                  {overview?.catalog.brands ?? 0} / {overview?.catalog.generics ?? 0}
                </p>
                <p className="text-xs font-medium text-[var(--muted)]">
                  {bn ? 'সক্রিয় ক্যাটালগ সংখ্যা' : 'Total catalog entries'}
                </p>
              </div>
              <div className="space-y-1.5 rounded-2xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <p className="text-sm font-semibold text-[var(--muted)]">
                  {bn ? 'যাচাইকৃত ব্র্যান্ড দাম' : 'Verified Brand Prices'}
                </p>
                <p className="text-2xl font-bold text-[var(--ink)]">
                  {overview?.catalog.verified_brands ?? 0} / {overview?.catalog.brands ?? 0}
                </p>
                <p className="text-xs font-medium text-[var(--muted)]">
                  {bn ? 'বাকি ডেমো দাম:' : 'Unverified demo:'}{' '}
                  {dq?.unverified_brands_count ?? 0}
                </p>
              </div>
              <div className="space-y-1.5 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--card)] p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)] hover:shadow-md">
                <p className="text-sm font-semibold text-[var(--muted)]">{t(lang, 'kpiRulesLabel')}</p>
                <p className="text-2xl font-bold text-[var(--ink)]">
                  {overview?.catalog.interactions ?? 0}
                </p>
                <p className="text-xs font-medium text-[var(--muted)]">
                  draft: {overview?.catalog.draft_interactions ?? 0} · verified:{' '}
                  {overview?.catalog.verified_interactions ?? 0}
                </p>
              </div>
              <div
                className={`space-y-1.5 rounded-2xl border p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  heartbeatHealthy
                    ? 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)]'
                    : 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)]'
                }`}
              >
                <p className="text-sm font-semibold text-[var(--muted)]">
                  {t(lang, 'kpiHeartbeatLabel')}
                </p>
                <p
                  className={`flex items-center gap-2 text-2xl font-bold ${
                    heartbeatHealthy ? 'text-[var(--safe)]' : 'text-[var(--danger)]'
                  }`}
                >
                  <Activity className="h-5 w-5" />
                  <span>
                    {heartbeatAge !== null && heartbeatAge !== undefined
                      ? `${heartbeatAge}s`
                      : 'N/A'}
                  </span>
                </p>
                <p className="text-xs font-medium text-[var(--muted)]">
                  {bn ? 'পেন্ডিং/ব্যর্থ জব:' : 'Pending/Failed jobs:'}{' '}
                  {overview?.jobs.pending ?? 0} / {overview?.jobs.failed ?? 0}
                </p>
              </div>
            </div>
          </ScrollReveal>

          {/* Data Quality + Simulator */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ScrollReveal delay={60}>
              <section className="h-full space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
                <h2 className="flex items-center gap-2.5 text-[20px] font-bold text-[var(--ink)]">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] text-[var(--primary)]">
                    <Database className="h-5 w-5" />
                  </span>
                  <span>{t(lang, 'dqTitle')}</span>
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
                    <p className="text-sm font-medium text-[var(--muted)]">
                      {t(lang, 'dqUnverifiedBrands')}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--warn)]">
                      {dq?.unverified_brands_count ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
                    <p className="text-sm font-medium text-[var(--muted)]">
                      {t(lang, 'dqDraftRules')}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--danger)]">
                      {dq?.draft_interactions_count ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
                    <p className="text-sm font-medium text-[var(--muted)]">
                      {t(lang, 'dqMissingPill')}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--ink)]">
                      {dq?.brands_missing_pill_info_count ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
                    <p className="text-sm font-medium text-[var(--muted)]">
                      {t(lang, 'dqEmptyGenerics')}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--ink)]">
                      {dq?.generics_without_brands_count ?? 0}
                    </p>
                  </div>
                </div>
              </section>
            </ScrollReveal>

            <ScrollReveal delay={100}>
              <section className="h-full space-y-4 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--card)] p-5 shadow-sm">
                <h2 className="flex items-center gap-2.5 text-[20px] font-bold text-[var(--ink)]">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] text-[var(--primary)]">
                    <FlaskConical className="h-5 w-5" />
                  </span>
                  <span>{t(lang, 'simTitle')}</span>
                </h2>
                <p className="text-sm text-[var(--muted)]">{t(lang, 'simDesc')}</p>
                <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-3">
                  {generics.map((g) => {
                    const selected = selectedGenIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGenericSelection(g.id)}
                        className={`min-h-[40px] rounded-lg border px-3 py-1 text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 ${
                          selected
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm'
                            : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--tint-indigo-border)] hover:bg-[var(--tint-indigo)]'
                        }`}
                      >
                        {g.name_en}
                      </button>
                    );
                  })}
                </div>
                <Button
                  variant="primary"
                  disabled={busy || selectedGenIds.length < 2}
                  onClick={() => void handleSimulate()}
                  className="transition-all duration-200 hover:-translate-y-0.5"
                >
                  {t(lang, 'simRunBtn')} ({selectedGenIds.length})
                </Button>
                {simResults !== null &&
                  (simResults.length === 0 ? (
                    <div className="rounded-xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-3">
                      <EmptyState message={t(lang, 'simNoMatch')} />
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {simResults.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl border border-l-4 p-3.5 text-sm shadow-sm ${
                            m.severity === 'RED'
                              ? 'border-[var(--tint-rose-border)] border-l-[var(--danger)] bg-[var(--tint-rose)] text-[var(--danger)]'
                              : 'border-[var(--tint-amber-border)] border-l-[var(--warn)] bg-[var(--tint-amber)] text-[var(--warn)]'
                          }`}
                        >
                          <p className="flex items-center gap-1.5 font-bold">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>
                              {m.generic_a.name_en} + {m.generic_b.name_en} ({m.severity} ·{' '}
                              {m.review_status})
                            </span>
                          </p>
                          <p className="mt-1 font-medium text-[var(--ink)]">
                            {bn ? m.warning_bn : m.warning_en || m.warning_bn}
                          </p>
                        </div>
                      ))}
                    </div>
                  ))}
                <Disclaimer variant="card" />
              </section>
            </ScrollReveal>
          </div>

          {/* Jobs Queue */}
          <ScrollReveal delay={60}>
            <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2.5 text-[20px] font-bold text-[var(--ink)]">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)]">
                    <Activity className="h-5 w-5" />
                  </span>
                  <span>{t(lang, 'jobsTitle')}</span>
                </h2>
                <Button
                  variant="secondary"
                  disabled={busy || (overview?.jobs.failed ?? 0) === 0}
                  onClick={() => void handleRetryAllFailed()}
                  className="transition-all duration-200 hover:-translate-y-0.5"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{t(lang, 'retryFailedBtn')}</span>
                </Button>
              </div>
              <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-2">
                {(['all', 'pending', 'processing', 'done', 'failed'] as const).map((st) => (
                  <Button
                    key={st}
                    variant={jobFilter === st ? 'primary' : 'secondary'}
                    onClick={() => setJobFilter(st)}
                    className="transition-all duration-200 hover:-translate-y-0.5"
                  >
                    {st}
                  </Button>
                ))}
              </div>
              {filteredJobs.length === 0 ? (
                <EmptyState message={t(lang, 'noJobsMsg')} />
              ) : (
                <div className="space-y-2.5">
                  {filteredJobs.map((j) => {
                    const jobTone =
                      j.status === 'done'
                        ? 'border-[var(--tint-emerald-border)] border-l-[var(--safe)] bg-[var(--tint-emerald)]'
                        : j.status === 'failed'
                          ? 'border-[var(--tint-rose-border)] border-l-[var(--danger)] bg-[var(--tint-rose)]'
                          : 'border-[var(--tint-amber-border)] border-l-[var(--warn)] bg-[var(--tint-amber)]';
                    return (
                      <div
                        key={j.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-l-4 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ${jobTone}`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--ink)]">
                            {j.trigger} · {j.status} · attempts: {j.attempts}
                          </p>
                          <p className="text-xs font-medium text-[var(--muted)]">
                            {j.duration_ms !== null ? `${j.duration_ms}ms · ` : ''}
                            {new Date(j.created_at).toLocaleString()}
                          </p>
                          {j.last_error && (
                            <p className="mt-1 text-xs font-semibold text-[var(--danger)]">
                              {j.last_error}
                            </p>
                          )}
                        </div>
                        {j.status === 'failed' && (
                          <Button
                            variant="accent"
                            disabled={busy}
                            onClick={() => void handleRetryJob(j.id)}
                          >
                            {t(lang, 'retryJobBtn')}
                          </Button>
                        )}
                        {j.status === 'done' && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--tint-emerald-border)] bg-[var(--card)] px-2.5 py-1 text-sm font-semibold text-[var(--safe)]">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>done</span>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </ScrollReveal>

          {/* Audit Logs */}
          <ScrollReveal delay={80}>
            <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
              <h2 className="flex items-center gap-2.5 text-[20px] font-bold text-[var(--ink)]">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] text-[var(--primary)]">
                  <ClipboardList className="h-5 w-5" />
                </span>
                <span>{t(lang, 'auditTitle')}</span>
              </h2>
              {audits.length === 0 ? (
                <EmptyState message={t(lang, 'noAuditMsg')} />
              ) : (
                <div className="space-y-2.5">
                  {audits.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-3.5 text-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--tint-teal-border)] hover:bg-[var(--tint-teal)]"
                    >
                      <p className="font-bold text-[var(--ink)]">
                        {a.action} · {a.entity_type}
                      </p>
                      <p className="text-xs font-medium text-[var(--muted)]">
                        {a.actor.name} ({a.actor.role}) · {new Date(a.created_at).toLocaleString()}
                      </p>
                      {a.diff_json && (
                        <pre className="mt-1.5 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--muted)]">
                          {JSON.stringify(a.diff_json)}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </ScrollReveal>
        </div>
      )}

      {toast && (
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md xl:bottom-6 xl:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function AdminOps() {
  const { lang } = useApp();
  return (
    <AuthGate
      allowedRoles={['ADMIN']}
      title={t(lang, 'adminAccessTitle')}
      description={t(lang, 'adminAccessDesc')}
    >
      <AdminOpsInner />
    </AuthGate>
  );
}
