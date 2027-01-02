'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Database,
  LayoutGrid,
  Lock,
  Pill,
  RefreshCw,
  Shield,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum } from '@/lib/patient-format';
import { smartFilterAndRank } from '@/lib/smart-search';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SmartSearchInput } from '@/components/ui/smart-search-input';
import { ErrorState } from '@/components/ui/error';
import { Toast } from '@/components/ui/toast';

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

interface UserSummaryItem {
  id: string;
  is_active: boolean;
  locked_until: string | null;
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

type AuditCategory = 'all' | 'users' | 'catalog' | 'rules' | 'jobs';

function getAuditCategory(action: string): Exclude<AuditCategory, 'all'> {
  if (action.startsWith('USER_')) return 'users';
  if (action.startsWith('INTERACTION_')) return 'rules';
  if (action.startsWith('JOB')) return 'jobs';
  return 'catalog';
}

function fmtBdt(val: number, bn: boolean): string {
  try {
    return `৳${new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(val)}`;
  } catch {
    return `৳${val}`;
  }
}

function fmtTimeOnly(date: Date, bn: boolean): string {
  try {
    return new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return '';
  }
}

function fmtHeartbeat(age: number | null | undefined, bn: boolean): string {
  if (age === null || age === undefined) return bn ? 'তথ্য নেই' : 'No data';
  if (age < 60) return bn ? `${fmtNum(age, bn)} সেকেন্ড আগে` : `${fmtNum(age, bn)}s ago`;
  const mins = Math.round(age / 60);
  if (mins < 60) return bn ? `${fmtNum(mins, bn)} মিনিট আগে` : `${fmtNum(mins, bn)}m ago`;
  const hrs = Math.round(mins / 60);
  return bn ? `${fmtNum(hrs, bn)} ঘণ্টা আগে` : `${fmtNum(hrs, bn)}h ago`;
}

function fmtJobTrigger(trigger: string, bn: boolean): string {
  const map: Record<string, [string, string]> = {
    schedule_created: ['নতুন শিডিউল তৈরি', 'Schedule created'],
    schedule_updated: ['শিডিউল পরিবর্তন', 'Schedule updated'],
    schedule_deleted: ['শিডিউল মুছে ফেলা', 'Schedule deleted'],
    brand_switched: ['ব্র্যান্ড পরিবর্তন', 'Brand switched'],
    rule_updated: ['ইন্টারঅ্যাকশন রুল আপডেট', 'Interaction rule updated'],
    manual_retry: ['পুনরায় চেষ্টা', 'Manual retry'],
  };
  const found = map[trigger];
  if (found) return bn ? found[0] : found[1];
  return trigger.replace(/_/g, ' ');
}

function fmtAuditAction(action: string, bn: boolean): string {
  const map: Record<string, [string, string]> = {
    GENERIC_CREATED: ['নতুন জেনেরিক যোগ', 'Generic created'],
    GENERIC_UPDATED: ['জেনেরিক আপডেট', 'Generic updated'],
    BRAND_CREATED: ['নতুন ব্র্যান্ড যোগ', 'Brand created'],
    BRAND_UPDATED: ['ব্র্যান্ড আপডেট', 'Brand updated'],
    INTERACTION_CREATED: ['ইন্টারঅ্যাকশন রুল তৈরি', 'Interaction rule created'],
    INTERACTION_UPDATED: ['ইন্টারঅ্যাকশন রুল আপডেট', 'Interaction rule updated'],
    INTERACTION_DELETED: ['ইন্টারঅ্যাকশন রুল মুছে ফেলা', 'Interaction rule deleted'],
    USER_STATUS_UPDATED: ['ইউজার অবস্থা পরিবর্তন', 'User status updated'],
    USER_UNLOCKED: ['ইউজার আনলক', 'User unlocked'],
    USER_PASSWORD_RESET: ['পাসওয়ার্ড রিসেট', 'Password reset'],
    JOB_RETRIED: ['জব রিট্রাই', 'Job retried'],
    JOBS_BULK_RETRIED: ['ব্যর্থ জবগুলো রিট্রাই', 'Failed jobs retried'],
  };
  const found = map[action];
  if (found) return bn ? found[0] : found[1];
  return action.replace(/_/g, ' ').toLowerCase();
}

function fmtRole(role: string, bn: boolean): string {
  if (role === 'ADMIN') return bn ? 'অ্যাডমিন' : 'Admin';
  if (role === 'CAREGIVER') return bn ? 'কেয়ারগিভার' : 'Caregiver';
  if (role === 'PATIENT') return bn ? 'রোগী' : 'Patient';
  return role;
}

function fmtDiffItems(diff: Record<string, unknown>, bn: boolean): string[] {
  const labels: Record<string, [string, string]> = {
    name_en: ['নাম', 'Name'],
    name_bn: ['বাংলা নাম', 'Bangla name'],
    company: ['কোম্পানি', 'Company'],
    unit_price: ['দাম', 'Price'],
    price_unit: ['দামের একক', 'Price unit'],
    dosage_form: ['ধরন', 'Form'],
    release_type: ['রিলিজ ধরন', 'Release'],
    is_nti: ['NTI', 'NTI'],
    is_active: ['সক্রিয়', 'Active'],
    review_status: ['অবস্থা', 'Status'],
    severity: ['ঝুঁকি', 'Severity'],
    data_source: ['তথ্যসূত্র', 'Source'],
    pill_color: ['পিলের রঙ', 'Pill color'],
    pill_shape: ['পিলের আকৃতি', 'Pill shape'],
    role: ['ভূমিকা', 'Role'],
    phone: ['মোবাইল', 'Phone'],
    must_change_password: ['পাসওয়ার্ড বদল বাধ্যতামূলক', 'Must change password'],
    locked_until: ['লক মেয়াদ', 'Locked until'],
    last_verified_at: ['যাচাই সময়', 'Verified at'],
    retried_count: ['রিট্রাই সংখ্যা', 'Retried'],
    failed_login_count: ['ব্যর্থ চেষ্টা', 'Failed logins'],
  };

  return Object.entries(diff)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .slice(0, 6)
    .map(([key, value]) => {
      const label = labels[key] ? (bn ? labels[key][0] : labels[key][1]) : key.replace(/_/g, ' ');
      let formatted: string;
      if (typeof value === 'boolean') {
        formatted = value ? (bn ? 'হ্যাঁ' : 'Yes') : bn ? 'না' : 'No';
      } else if (key === 'unit_price' && typeof value === 'number') {
        formatted = fmtBdt(value, bn);
      } else if (key === 'review_status') {
        formatted =
          value === 'verified'
            ? bn
              ? 'যাচাইকৃত'
              : 'Verified'
            : bn
              ? 'ড্রাফট'
              : 'Draft';
      } else if (key === 'severity') {
        formatted =
          value === 'RED'
            ? bn
              ? 'লাল (গুরুতর)'
              : 'Red'
            : bn
              ? 'হলুদ (সতর্কতা)'
              : 'Yellow';
      } else if (key === 'role' && typeof value === 'string') {
        formatted = fmtRole(value, bn);
      } else if (typeof value === 'number') {
        formatted = fmtNum(value, bn);
      } else if (typeof value === 'string' && (key === 'last_verified_at' || key === 'locked_until')) {
        formatted = value.slice(0, 10);
      } else if (typeof value === 'string') {
        formatted = value.length > 48 ? `${value.slice(0, 48)}...` : value;
      } else if (Array.isArray(value)) {
        const joined = value.map((v) => String(v)).join(', ');
        formatted = joined.length > 48 ? `${joined.slice(0, 48)}...` : joined;
      } else if (typeof value === 'object') {
        const serialized = JSON.stringify(value);
        formatted = serialized.length > 48 ? `${serialized.slice(0, 48)}...` : serialized;
      } else {
        formatted = String(value);
      }
      return `${label}: ${formatted}`;
    });
}

function AdminOpsInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [dq, setDq] = useState<DataQualityData | null>(null);
  const [lockedUsersCount, setLockedUsersCount] = useState(0);
  const [inactiveUsersCount, setInactiveUsersCount] = useState(0);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [jobFilter, setJobFilter] = useState<'all' | 'pending' | 'processing' | 'done' | 'failed'>(
    'all',
  );
  const [showJobsPanel, setShowJobsPanel] = useState(false);
  const [showAllJobs, setShowAllJobs] = useState(false);
  const [audits, setAudits] = useState<AuditItem[]>([]);
  const [auditFilter, setAuditFilter] = useState<AuditCategory>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [showAllAudits, setShowAllAudits] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userMustChangePw = Boolean(user?.mustChangePassword);

  const showApiError = useCallback((err: unknown) => {
    const l = langRef.current;
    const msg =
      err instanceof ApiError
        ? l === 'bn'
          ? err.messageBn
          : err.messageEn
        : t(l, 'errorGeneric');
    setToast({ message: msg, tone: 'danger' });
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!userId || userRole !== 'ADMIN' || userMustChangePw) {
        setLoading(false);
        return;
      }
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);

      try {
        const [ovRes, dqRes, usersRes, jobsRes, auditRes] = await Promise.all([
          apiFetch<{ success: true; data: OverviewData }>('/api/v1/admin/overview', {
            signal: controller.signal,
          }),
          apiFetch<{ success: true; data: DataQualityData }>('/api/v1/admin/data-quality', {
            signal: controller.signal,
          }),
          apiFetch<{ success: true; data: { items: UserSummaryItem[] } }>('/api/v1/admin/users', {
            signal: controller.signal,
          }),
          apiFetch<{ success: true; data: { items: JobItem[] } }>('/api/v1/admin/jobs', {
            signal: controller.signal,
          }),
          apiFetch<{ success: true; data: { items: AuditItem[] } }>('/api/v1/admin/audit-logs', {
            signal: controller.signal,
          }),
        ]);
        const nowMs = Date.now();
        const locked = usersRes.data.items.filter(
          (u) => u.locked_until !== null && new Date(u.locked_until).getTime() > nowMs,
        ).length;
        const inactive = usersRes.data.items.filter((u) => !u.is_active).length;

        setOverview(ovRes.data);
        setDq(dqRes.data);
        setLockedUsersCount(locked);
        setInactiveUsersCount(inactive);
        setJobs(jobsRes.data.items);
        setAudits(auditRes.data.items);
        setLastUpdated(new Date());

        if (!silent && ovRes.data.jobs.failed > 0) {
          setShowJobsPanel(true);
          setJobFilter('failed');
        }
      } catch (err) {
        const l = langRef.current;
        const msg =
          err instanceof DOMException && err.name === 'AbortError'
            ? l === 'bn'
              ? 'সার্ভার থেকে সাড়া পেতে বেশি সময় লাগছে। আবার চেষ্টা করুন।'
              : 'Request timed out. Please try again.'
            : err instanceof ApiError
              ? l === 'bn'
                ? err.messageBn
                : err.messageEn
              : t(l, 'errorGeneric');
        if (silent) setToast({ message: msg, tone: 'danger' });
        else setError(msg);
      } finally {
        window.clearTimeout(timer);
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId, userRole, userMustChangePw],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRetryJob = async (id: string) => {
    if (busyKey) return;
    setBusyKey(`job:${id}`);
    try {
      await apiFetch(`/api/v1/admin/jobs/${id}/retry`, { method: 'POST' });
      setToast({
        message: bn ? 'জবটি পুনরায় কিউতে দেওয়া হয়েছে।' : 'Job queued for retry.',
        tone: 'safe',
      });
      await loadAll(true);
    } catch (err) {
      showApiError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRetryAllFailed = async () => {
    if (busyKey) return;
    setBusyKey('retry-all');
    try {
      await apiFetch('/api/v1/admin/jobs/retry-failed', { method: 'POST' });
      setToast({
        message: bn ? 'সব ব্যর্থ জব পুনরায় কিউতে দেওয়া হয়েছে।' : 'All failed jobs queued for retry.',
        tone: 'safe',
      });
      await loadAll(true);
    } catch (err) {
      showApiError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const jobCounts = useMemo(() => {
    const counts = { all: jobs.length, pending: 0, processing: 0, done: 0, failed: 0 };
    for (const j of jobs) {
      counts[j.status] += 1;
    }
    return counts;
  }, [jobs]);

  const failedJobsCount = Math.max(overview?.jobs.failed ?? 0, jobCounts.failed);
  const filteredJobs = jobFilter === 'all' ? jobs : jobs.filter((j) => j.status === jobFilter);
  const visibleJobs = showAllJobs ? filteredJobs : filteredJobs.slice(0, 8);

  const filteredAudits = useMemo(() => {
    const catFiltered = audits.filter(
      (a) => auditFilter === 'all' || getAuditCategory(a.action) === auditFilter,
    );
    return smartFilterAndRank(catFiltered, auditSearch, (a) => [
      fmtAuditAction(a.action, true),
      fmtAuditAction(a.action, false),
      a.actor.name,
      a.entity_type,
      a.action,
    ]);
  }, [audits, auditFilter, auditSearch]);

  const visibleAudits = showAllAudits ? filteredAudits : filteredAudits.slice(0, 6);

  const heartbeatAge = overview?.worker_heartbeat_age_seconds;
  const heartbeatHealthy =
    heartbeatAge !== null && heartbeatAge !== undefined && heartbeatAge < 300;
  const heartbeatMissing = heartbeatAge === null || heartbeatAge === undefined;

  const jobStatusLabel = (st: JobItem['status'] | 'all') => {
    if (st === 'all') return t(lang, 'allFilterLabel');
    if (st === 'pending') return t(lang, 'jobPending');
    if (st === 'processing') return t(lang, 'jobProcessing');
    if (st === 'done') return t(lang, 'jobDone');
    return t(lang, 'jobFailed');
  };

  const dataQualityRows = [
    {
      key: 'unverified-brands',
      label: t(lang, 'dqUnverifiedBrands'),
      count: dq?.unverified_brands_count ?? 0,
      href: '/admin/catalog?tab=brands&filter=draft',
      tone: 'warn' as const,
    },
    {
      key: 'draft-rules',
      label: t(lang, 'dqDraftRules'),
      count: dq?.draft_interactions_count ?? 0,
      href: '/admin/catalog?tab=interactions&filter=draft',
      tone: 'danger' as const,
    },
    {
      key: 'missing-pill',
      label: t(lang, 'dqMissingPill'),
      count: dq?.brands_missing_pill_info_count ?? 0,
      href: '/admin/catalog?tab=brands&filter=missing-pill',
      tone: 'warn' as const,
    },
    {
      key: 'empty-generics',
      label: t(lang, 'dqEmptyGenerics'),
      count: dq?.generics_without_brands_count ?? 0,
      href: '/admin/catalog?tab=generics&filter=empty',
      tone: 'info' as const,
    },
  ];

  const totalQualityIssues = dataQualityRows.reduce((acc, r) => acc + r.count, 0);

  const softCard = 'overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)]';

  return (
    <div className="space-y-6">
      {/* Flat, airy CareHub-matched Admin hero band */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-5 py-6 sm:px-8 sm:py-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-[var(--on-accent)]">
                <Shield className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-3.5 py-1 text-sm font-semibold text-[var(--primary)]">
                {t(lang, 'roleAdmin')}
              </span>
              {!loading && !error && overview && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-sm font-semibold ${
                    heartbeatMissing
                      ? 'border border-[var(--border-strong)] bg-[var(--card)] text-[var(--muted)]'
                      : heartbeatHealthy
                        ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                        : 'bg-[var(--tint-rose)] text-[var(--danger)]'
                  }`}
                >
                  {heartbeatMissing ? (
                    <Activity className="h-4 w-4" strokeWidth={2} />
                  ) : heartbeatHealthy ? (
                    <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <AlertTriangle className="h-4 w-4" strokeWidth={2} />
                  )}
                  <span>
                    {heartbeatMissing
                      ? t(lang, 'noHeartbeatLabel')
                      : heartbeatHealthy
                        ? bn
                          ? 'সিস্টেম সচল'
                          : 'System healthy'
                        : bn
                          ? 'ওয়ার্কার বিলম্বিত'
                          : 'Worker delayed'}
                  </span>
                </span>
              )}
            </div>

            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
                {t(lang, 'adminOpsTitle')}
              </h1>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-[var(--muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{t(lang, 'catalogPrivacyNote')}</span>
                </span>
                {lastUpdated && (
                  <span className="tabular-nums">
                    · {bn ? 'সর্বশেষ আপডেট:' : 'Updated:'} {fmtTimeOnly(lastUpdated, bn)}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => void loadAll(true)}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors duration-150 hover:border-[var(--accent)] hover:text-[var(--safe)] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 text-[var(--primary)] ${refreshing ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              <span>{t(lang, 'refreshBtn')}</span>
            </button>
            <Link
              href="/admin/catalog"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-90"
            >
              <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
              <span>{t(lang, 'openCatalogBtn')}</span>
            </Link>
          </div>
        </div>

        {/* 4 cohesive clickable jewel KPI tiles */}
        {!loading && !error && overview && (
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Link
              href="/admin/catalog?tab=users"
              className="flex flex-col justify-between gap-2 rounded-2xl bg-[var(--jewel-indigo)] p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card)]/20">
                  <Users className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[28px] leading-none font-bold tabular-nums">
                  {fmtNum(overview.users.total, bn)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--on-accent)]">
                  {t(lang, 'kpiUsersLabel')}
                </p>
                <p className="mt-0.5 text-sm text-[var(--on-dark-muted)] tabular-nums">
                  {t(lang, 'rolePatient')} {fmtNum(overview.users.active_patients, bn)} ·{' '}
                  {t(lang, 'roleCaregiver')} {fmtNum(overview.users.active_caregivers, bn)}
                </p>
              </div>
            </Link>

            <Link
              href={
                lockedUsersCount > 0
                  ? '/admin/catalog?tab=users&filter=locked'
                  : inactiveUsersCount > 0
                    ? '/admin/catalog?tab=users&filter=inactive'
                    : '/admin/catalog?tab=users'
              }
              className={`flex flex-col justify-between gap-2 rounded-2xl p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:p-5 ${
                lockedUsersCount > 0 ? 'bg-[var(--jewel-rose)]' : 'bg-[var(--jewel-emerald)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card)]/20">
                  {lockedUsersCount > 0 ? (
                    <Lock className="h-5 w-5" strokeWidth={2} />
                  ) : (
                    <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
                  )}
                </span>
                <span className="text-[28px] leading-none font-bold tabular-nums">
                  {fmtNum(lockedUsersCount, bn)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--on-accent)]">
                  {bn ? 'লকড অ্যাকাউন্ট' : 'Locked accounts'}
                </p>
                <p className="mt-0.5 text-sm text-[var(--on-dark-muted)] tabular-nums">
                  {t(lang, 'inactiveBadge')}: {fmtNum(inactiveUsersCount, bn)}
                </p>
              </div>
            </Link>

            <Link
              href="/admin/catalog?tab=brands&filter=draft"
              className="flex flex-col justify-between gap-2 rounded-2xl bg-[var(--jewel-amber)] p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card)]/20">
                  <Pill className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[28px] leading-none font-bold tabular-nums">
                  {fmtNum(dq?.unverified_brands_count ?? 0, bn)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--on-accent)]">
                  {bn ? 'যাচাই বাকি ব্র্যান্ড' : 'Unverified brands'}
                </p>
                <p className="mt-0.5 text-sm text-[var(--on-dark-muted)] tabular-nums">
                  {bn ? 'মোট ব্র্যান্ড' : 'Total brands'}: {fmtNum(overview.catalog.brands, bn)}
                </p>
              </div>
            </Link>

            <Link
              href="/admin/catalog?tab=interactions&filter=draft"
              className="flex flex-col justify-between gap-2 rounded-2xl bg-[var(--jewel-teal)] p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card)]/20">
                  <ShieldAlert className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[28px] leading-none font-bold tabular-nums">
                  {fmtNum(dq?.draft_interactions_count ?? 0, bn)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--on-accent)]">
                  {t(lang, 'dqDraftRules')}
                </p>
                <p className="mt-0.5 text-sm text-[var(--on-dark-muted)] tabular-nums">
                  {t(lang, 'verifiedBadge')}: {fmtNum(overview.catalog.verified_interactions, bn)}
                </p>
              </div>
            </Link>
          </div>
        )}
      </section>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Skeleton className="h-36 w-full rounded-3xl" />
            <Skeleton className="h-36 w-full rounded-3xl" />
            <Skeleton className="h-36 w-full rounded-3xl" />
          </div>
          <Skeleton className="h-52 w-full rounded-3xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadAll()} />
      ) : (
        <div className="space-y-6">
          {/* Attention banner if worker delayed or jobs failed */}
          {(failedJobsCount > 0 || (!heartbeatMissing && !heartbeatHealthy)) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-5 py-3.5 text-sm text-[var(--danger)]">
              <div className="flex items-center gap-2.5 font-semibold">
                <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={2} />
                <span>
                  {failedJobsCount > 0
                    ? bn
                      ? `${fmtNum(failedJobsCount, true)}টি ইন্টারঅ্যাকশন জব ব্যর্থ হয়েছে — রিট্রাই করে দেখুন।`
                      : `${failedJobsCount} interaction job(s) failed — please retry.`
                    : bn
                      ? 'ওয়ার্কার হার্টবিট বিলম্বিত হয়েছে। ব্যাকগ্রাউন্ড ওয়ার্কার চালু আছে কি না যাচাই করুন।'
                      : 'Worker heartbeat is delayed. Check if the background worker is running.'}
                </span>
              </div>
              {failedJobsCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowJobsPanel(true);
                    setJobFilter('failed');
                  }}
                  className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--card)] px-4 text-sm font-bold text-[var(--danger)] transition-colors hover:bg-[var(--danger)] hover:text-[var(--on-accent)]"
                >
                  <span>{bn ? 'ব্যর্থ জব দেখুন' : 'View failed'}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2} />
                </button>
              )}
            </div>
          )}

          {/* 2-column Operations & Data Quality grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Worker & Job Queue Summary (5 cols) */}
            <section className={`${softCard} flex flex-col justify-between p-5 sm:p-6 lg:col-span-5`}>
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--jewel-indigo)] text-[var(--on-accent)]">
                      <Activity className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <h2 className="text-[17px] font-bold text-[var(--ink)]">
                      {bn ? 'ওয়ার্কার ও জব কিউ' : 'Worker & job queue'}
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${
                      heartbeatMissing
                        ? 'bg-[var(--navbar)] text-[var(--muted)]'
                        : heartbeatHealthy
                          ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                          : 'bg-[var(--tint-rose)] text-[var(--danger)]'
                    }`}
                  >
                    {fmtHeartbeat(heartbeatAge, bn)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--navbar)] p-3.5">
                    <p className="text-sm font-medium text-[var(--muted)]">
                      {t(lang, 'jobPending')}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--ink)] tabular-nums">
                      {fmtNum(jobCounts.pending, bn)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--navbar)] p-3.5">
                    <p className="text-sm font-medium text-[var(--muted)]">
                      {t(lang, 'jobProcessing')}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[var(--ink)] tabular-nums">
                      {fmtNum(jobCounts.processing, bn)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-3.5">
                    <p className="text-sm font-medium text-[var(--safe)]">{t(lang, 'jobDone')}</p>
                    <p className="mt-1 text-2xl font-bold text-[var(--safe)] tabular-nums">
                      {fmtNum(jobCounts.done, bn)}
                    </p>
                  </div>
                  <div
                    className={`rounded-2xl border p-3.5 ${
                      failedJobsCount > 0
                        ? 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)]'
                        : 'border-[var(--border)] bg-[var(--navbar)]'
                    }`}
                  >
                    <p
                      className={`text-sm font-medium ${
                        failedJobsCount > 0 ? 'text-[var(--danger)]' : 'text-[var(--muted)]'
                      }`}
                    >
                      {t(lang, 'jobFailed')}
                    </p>
                    <p
                      className={`mt-1 text-2xl font-bold tabular-nums ${
                        failedJobsCount > 0 ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {fmtNum(failedJobsCount, bn)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowJobsPanel((v) => !v)}
                  aria-expanded={showJobsPanel}
                  className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
                >
                  <span>
                    {showJobsPanel ? (bn ? 'তালিকা লুকান' : 'Hide jobs') : bn ? 'বিস্তারিত দেখুন' : 'Inspect jobs'}
                  </span>
                  {showJobsPanel ? (
                    <ChevronUp className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <ChevronDown className="h-4 w-4" strokeWidth={2} />
                  )}
                </button>
                {failedJobsCount > 0 && (
                  <Button
                    variant="accent"
                    className="min-h-[48px] rounded-full px-5 text-sm"
                    disabled={busyKey !== null}
                    onClick={() => void handleRetryAllFailed()}
                  >
                    <RefreshCw className="h-4 w-4" strokeWidth={2} />
                    <span>{t(lang, 'retryFailedBtn')}</span>
                  </Button>
                )}
              </div>
            </section>

            {/* Data Quality Checklist (7 cols) */}
            <section className={`${softCard} p-5 sm:p-6 lg:col-span-7`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--jewel-amber)] text-[var(--on-accent)]">
                    <Database className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <h2 className="text-[17px] font-bold text-[var(--ink)]">{t(lang, 'dqTitle')}</h2>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${
                    totalQualityIssues === 0
                      ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                      : 'bg-[var(--tint-amber)] text-[var(--warn)]'
                  }`}
                >
                  {totalQualityIssues === 0
                    ? bn
                      ? 'সব যাচাইকৃত'
                      : 'All clean'
                    : bn
                      ? `${fmtNum(totalQualityIssues, true)}টি করণীয়`
                      : `${totalQualityIssues} to review`}
                </span>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {dataQualityRows.map((row) => {
                  const isClear = row.count === 0;
                  const pillCls = isClear
                    ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                    : row.tone === 'danger'
                      ? 'bg-[var(--tint-rose)] text-[var(--danger)]'
                      : row.tone === 'warn'
                        ? 'bg-[var(--tint-amber)] text-[var(--warn)]'
                        : 'bg-[var(--tint-indigo)] text-[var(--primary)]';
                  return (
                    <Link
                      key={row.key}
                      href={row.href}
                      className="flex min-h-[56px] items-center justify-between gap-3 py-3 text-sm transition-colors hover:bg-[var(--navbar)] sm:px-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {isClear ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--safe)]" strokeWidth={2} />
                        ) : (
                          <AlertTriangle
                            className={`h-5 w-5 shrink-0 ${
                              row.tone === 'danger'
                                ? 'text-[var(--danger)]'
                                : row.tone === 'warn'
                                  ? 'text-[var(--warn)]'
                                  : 'text-[var(--primary)]'
                            }`}
                            strokeWidth={2}
                          />
                        )}
                        <span className="truncate text-[15px] font-semibold text-[var(--ink)]">
                          {row.label}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${pillCls}`}>
                          {fmtNum(row.count, bn)}
                        </span>
                        <ArrowRight className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.75} />
                      </div>
                    </Link>
                  );
                })}
              </div>

              {overview && (
                <p className="mt-2 border-t border-[var(--border)] pt-3 text-sm text-[var(--muted)] tabular-nums">
                  {bn
                    ? `ক্যাটালগ সারসংক্ষেপ: ${fmtNum(overview.catalog.generics, true)}টি জেনেরিক · ${fmtNum(overview.catalog.verified_brands, true)}/${fmtNum(overview.catalog.brands, true)} ব্র্যান্ড যাচাইকৃত · ${fmtNum(overview.catalog.verified_interactions, true)}/${fmtNum(overview.catalog.interactions, true)} রুল যাচাইকৃত`
                    : `Catalog summary: ${overview.catalog.generics} generics · ${overview.catalog.verified_brands}/${overview.catalog.brands} brands verified · ${overview.catalog.verified_interactions}/${overview.catalog.interactions} rules verified`}
                </p>
              )}
            </section>
          </div>

          {/* Expandable Jobs Queue Detail Panel */}
          {showJobsPanel && (
            <section className={softCard}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--navbar)] px-5 py-3.5 sm:px-6">
                <div className="flex flex-wrap gap-2">
                  {(['all', 'pending', 'processing', 'done', 'failed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setJobFilter(st);
                        setShowAllJobs(false);
                      }}
                      className={`min-h-[48px] cursor-pointer rounded-full border px-4 text-sm font-semibold tabular-nums transition-colors ${
                        jobFilter === st
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-accent)]'
                          : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)]'
                      }`}
                    >
                      {jobStatusLabel(st)} ({fmtNum(jobCounts[st], bn)})
                    </button>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  className="min-h-[48px] rounded-full px-4 text-sm"
                  disabled={busyKey !== null || failedJobsCount === 0}
                  onClick={() => void handleRetryAllFailed()}
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                  <span>{t(lang, 'retryFailedBtn')}</span>
                </Button>
              </div>

              {filteredJobs.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-[var(--muted)]">
                  {t(lang, 'noJobsMsg')}
                </p>
              ) : (
                <>
                  <div className="divide-y divide-[var(--border)]">
                    {visibleJobs.map((j) => (
                      <div
                        key={j.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm transition-colors hover:bg-[var(--navbar)] sm:px-6"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                              j.status === 'done'
                                ? 'bg-[var(--safe)]'
                                : j.status === 'failed'
                                  ? 'bg-[var(--danger)]'
                                  : 'bg-[var(--warn)]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-[15px] font-bold text-[var(--ink)]">
                              {fmtJobTrigger(j.trigger, bn)}
                            </p>
                            <p className="text-sm text-[var(--muted)] tabular-nums">
                              {t(lang, 'attemptsLabel')}: {fmtNum(j.attempts, bn)}
                              {j.duration_ms !== null
                                ? bn
                                  ? ` · ${fmtNum(j.duration_ms, bn)} মি.সে.`
                                  : ` · ${fmtNum(j.duration_ms, bn)} ms`
                                : ''}
                              {' · '}
                              {new Date(j.created_at).toLocaleString(bn ? 'bn-BD' : 'en-US')}
                            </p>
                            {j.last_error && (
                              <p className="mt-1 text-sm font-medium text-[var(--danger)]">
                                {j.last_error}
                              </p>
                            )}
                          </div>
                        </div>

                        {j.status === 'failed' ? (
                          <Button
                            variant="accent"
                            className="min-h-[48px] rounded-full px-5 text-sm"
                            disabled={busyKey !== null}
                            onClick={() => void handleRetryJob(j.id)}
                          >
                            {t(lang, 'retryJobBtn')}
                          </Button>
                        ) : (
                          <span
                            className={`rounded-full px-3 py-1 text-sm font-semibold ${
                              j.status === 'done'
                                ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                                : 'bg-[var(--tint-amber)] text-[var(--warn)]'
                            }`}
                          >
                            {jobStatusLabel(j.status)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                  {filteredJobs.length > 8 && (
                    <div className="border-t border-[var(--border)] px-6 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setShowAllJobs((v) => !v)}
                        className="min-h-[48px] cursor-pointer rounded-full px-5 text-sm font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--tint-indigo)]"
                      >
                        {showAllJobs
                          ? bn
                            ? 'কম দেখুন'
                            : 'Show less'
                          : bn
                            ? `আরও দেখুন (${fmtNum(filteredJobs.length - 8, bn)})`
                            : `Show more (${fmtNum(filteredJobs.length - 8, bn)})`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* Filterable & Searchable Audit Logs */}
          <section className={softCard}>
            <div className="flex flex-col gap-3 border-b border-[var(--border)] px-5 py-4 sm:px-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--jewel-teal)] text-[var(--on-accent)]">
                    <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <h2 className="text-[17px] font-bold text-[var(--ink)]">
                    {t(lang, 'auditTitle')}{' '}
                    <span className="font-medium text-[var(--muted)] tabular-nums">
                      ({fmtNum(filteredAudits.length, bn)})
                    </span>
                  </h2>
                </div>

                <SmartSearchInput
                  value={auditSearch}
                  onChange={setAuditSearch}
                  suggestions={audits.map((a) => ({
                    id: a.id,
                    label: fmtAuditAction(a.action, bn),
                    sublabel: a.actor.name,
                    value: fmtAuditAction(a.action, bn),
                    searchFields: [fmtAuditAction(a.action, !bn), a.actor.name, a.entity_type, a.action],
                  }))}
                  placeholder={bn ? 'অ্যাকশন বা নাম খুঁজুন...' : 'Search action or actor...'}
                  ariaLabel={bn ? 'অডিট লগ খুঁজুন' : 'Search audit logs'}
                  bn={bn}
                  className="w-full sm:w-64"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['all', bn ? 'সব' : 'All'],
                    ['users', bn ? 'ইউজার' : 'Users'],
                    ['catalog', bn ? 'ক্যাটালগ' : 'Catalog'],
                    ['rules', bn ? 'রুল' : 'Rules'],
                    ['jobs', bn ? 'জব' : 'Jobs'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setAuditFilter(key);
                      setShowAllAudits(false);
                    }}
                    className={`min-h-[48px] cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors ${
                      auditFilter === key
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-accent)]'
                        : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAudits.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-[var(--muted)]">
                {auditSearch.trim() || auditFilter !== 'all'
                  ? bn
                    ? 'এই ফিল্টারে কোনো অডিট লগ পাওয়া যায়নি।'
                    : 'No audit logs match this filter.'
                  : t(lang, 'noAuditMsg')}
              </p>
            ) : (
              <>
                <div className="divide-y divide-[var(--border)]">
                  {visibleAudits.map((a) => {
                    const diffItems = a.diff_json ? fmtDiffItems(a.diff_json, bn) : [];
                    return (
                      <div
                        key={a.id}
                        className="space-y-1.5 px-5 py-4 text-sm transition-colors hover:bg-[var(--navbar)] sm:px-6"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-[15px] font-bold text-[var(--ink)]">
                            {fmtAuditAction(a.action, bn)}
                          </p>
                          <span className="text-sm text-[var(--muted)] tabular-nums">
                            {new Date(a.created_at).toLocaleString(bn ? 'bn-BD' : 'en-US')}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[var(--muted)]">
                          {a.actor.name} · {fmtRole(a.actor.role, bn)}
                        </p>
                        {diffItems.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {diffItems.map((item) => (
                              <span
                                key={item}
                                className="rounded-full border border-[var(--border)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--muted)] tabular-nums"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {filteredAudits.length > 6 && (
                  <div className="border-t border-[var(--border)] px-6 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllAudits((v) => !v)}
                      className="min-h-[48px] cursor-pointer rounded-full px-5 text-sm font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--tint-indigo)]"
                    >
                      {showAllAudits
                        ? bn
                          ? 'কম দেখুন'
                          : 'Show less'
                        : bn
                          ? `আরও দেখুন (${fmtNum(filteredAudits.length - 6, bn)})`
                          : `Show more (${fmtNum(filteredAudits.length - 6, bn)})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Cohesive 4-tile jewel quick-action strip matching Caregiver Dashboard */}
          <section className="space-y-3 pt-1">
            <h2 className="px-1 text-base font-bold text-[var(--muted)]">
              {bn ? 'দ্রুত ব্যবস্থাপনা' : 'Quick management'}
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Link
                href="/admin/catalog?tab=brands"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-emerald)] px-4 py-3 text-center text-base font-bold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:flex-row sm:gap-2.5"
              >
                <Pill className="h-5 w-5 shrink-0" strokeWidth={2} />
                <span>{bn ? 'ব্র্যান্ড ও দাম' : 'Brands & Prices'}</span>
              </Link>
              <Link
                href="/admin/catalog?tab=interactions"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-amber)] px-4 py-3 text-center text-base font-bold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:flex-row sm:gap-2.5"
              >
                <ShieldAlert className="h-5 w-5 shrink-0" strokeWidth={2} />
                <span>{bn ? 'ইন্টারঅ্যাকশন রুল' : 'Interaction Rules'}</span>
              </Link>
              <Link
                href="/admin/catalog?tab=users"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-indigo)] px-4 py-3 text-center text-base font-bold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:flex-row sm:gap-2.5"
              >
                <Users className="h-5 w-5 shrink-0" strokeWidth={2} />
                <span>{bn ? 'ইউজার ম্যানেজমেন্ট' : 'Users'}</span>
              </Link>
              <Link
                href="/medicines"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-teal)] px-4 py-3 text-center text-base font-bold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:flex-row sm:gap-2.5"
              >
                <LayoutGrid className="h-5 w-5 shrink-0" strokeWidth={2} />
                <span>{bn ? 'পাবলিক ওষুধ তালিকা' : 'Medicines Catalog'}</span>
              </Link>
            </div>
          </section>
        </div>
      )}

      {toast && (
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto max-w-md lg:bottom-6 lg:left-auto">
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
