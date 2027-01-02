'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Database,
  Home,
  Layers,
  Pill,
  RefreshCw,
  Shield,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum } from '@/lib/patient-format';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Skeleton } from '@/components/ui/skeleton';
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

interface AuditItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  diff_json: Record<string, unknown> | null;
  actor: { id: string; name: string; role: string };
  created_at: string;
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
    must_change_password: ['পাসওয়ার্ড বদল', 'Must change password'],
    locked_until: ['লক মেয়াদ', 'Locked until'],
    last_verified_at: ['যাচাই সময়', 'Verified at'],
    retried_count: ['রিট্রাই সংখ্যা', 'Retried'],
    failed_login_count: ['ব্যর্থ চেষ্টা', 'Failed logins'],
  };

  return Object.entries(diff)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .slice(0, 5)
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
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [dq, setDq] = useState<DataQualityData | null>(null);
  const [lockedUsersCount, setLockedUsersCount] = useState(0);
  const [audits, setAudits] = useState<AuditItem[]>([]);
  const [showAllAudits, setShowAllAudits] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userMustChangePw = Boolean(user?.mustChangePassword);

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
        const [ovRes, dqRes, usersRes, auditRes] = await Promise.all([
          apiFetch<{ success: true; data: OverviewData }>('/api/v1/admin/overview', {
            signal: controller.signal,
          }),
          apiFetch<{ success: true; data: DataQualityData }>('/api/v1/admin/data-quality', {
            signal: controller.signal,
          }),
          apiFetch<{ success: true; data: { items: UserSummaryItem[] } }>('/api/v1/admin/users', {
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

        setOverview(ovRes.data);
        setDq(dqRes.data);
        setLockedUsersCount(locked);
        setAudits(auditRes.data.items);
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

  const visibleAudits = showAllAudits ? audits : audits.slice(0, 5);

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
      {/* Minimal CareHub-matched Admin Hero */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-5 py-6 sm:px-8 sm:py-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-[var(--on-accent)]">
                <Shield className="h-5 w-5" strokeWidth={1.75} />
              </span>
            </div>

            <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
              {bn ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin Dashboard'}
            </h1>
            <p className="text-sm font-medium text-[var(--muted)]">
              {bn
                ? 'ক্যাটালগ যাচাই, ইউজার সাপোর্ট ও সিস্টেম মনিটরিং — রোগীর স্বাস্থ্য তথ্য এখানে দেখানো হয় না।'
                : 'Catalog verification, user support, and system status — patient health data is private.'}
            </p>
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
              href="/"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-90"
            >
              <Home className="h-4 w-4" strokeWidth={1.75} />
              <span>{bn ? 'হোমে যান' : 'Home Page'}</span>
            </Link>
          </div>
        </div>

        {/* 4 Essential Clickable KPI Tiles (matching the 4 management tabs) */}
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
                <p className="mt-1 text-xs font-medium text-[var(--on-accent)]/85 tabular-nums">
                  {bn
                    ? `রোগী ${fmtNum(overview.users.active_patients, bn)} · কেয়ারগিভার ${fmtNum(overview.users.active_caregivers, bn)} · অ্যাডমিন ${fmtNum(overview.users.active_admins, bn)}${lockedUsersCount > 0 ? ` · লকড ${fmtNum(lockedUsersCount, bn)}` : ''}`
                    : `${fmtNum(overview.users.active_patients, bn)} patients · ${fmtNum(overview.users.active_caregivers, bn)} caregivers · ${fmtNum(overview.users.active_admins, bn)} admins${lockedUsersCount > 0 ? ` · ${fmtNum(lockedUsersCount, bn)} locked` : ''}`}
                </p>
              </div>
            </Link>

            <Link
              href="/admin/catalog?tab=generics"
              className="flex flex-col justify-between gap-2 rounded-2xl bg-[var(--jewel-emerald)] p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card)]/20">
                  <Layers className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[28px] leading-none font-bold tabular-nums">
                  {fmtNum(overview.catalog.generics, bn)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--on-accent)]">
                  {bn ? 'মোট জেনেরিক' : 'Total generics'}
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--on-accent)]/85">
                  {bn ? 'ওষুধের মূল উপাদান গ্রুপ' : 'Active medicine ingredients'}
                </p>
              </div>
            </Link>

            <Link
              href="/admin/catalog?tab=brands"
              className="flex flex-col justify-between gap-2 rounded-2xl bg-[var(--jewel-teal)] p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card)]/20">
                  <Pill className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[28px] leading-none font-bold tabular-nums">
                  {fmtNum(overview.catalog.brands, bn)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--on-accent)]">
                  {bn ? 'মোট ব্র্যান্ড' : 'Total brands'}
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--on-accent)]/85 tabular-nums">
                  {bn
                    ? `যাচাইকৃত ${fmtNum(overview.catalog.verified_brands, bn)} · বাকি ${fmtNum(dq?.unverified_brands_count ?? 0, bn)}`
                    : `${fmtNum(overview.catalog.verified_brands, bn)} verified · ${fmtNum(dq?.unverified_brands_count ?? 0, bn)} unverified`}
                </p>
              </div>
            </Link>

            <Link
              href="/admin/catalog?tab=interactions"
              className="flex flex-col justify-between gap-2 rounded-2xl bg-[var(--jewel-amber)] p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-92 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--card)]/20">
                  <ShieldAlert className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[28px] leading-none font-bold tabular-nums">
                  {fmtNum(overview.catalog.interactions, bn)}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--on-accent)]">
                  {bn ? 'ইন্টারঅ্যাকশন রুল' : 'Interaction rules'}
                </p>
                <p className="mt-1 text-xs font-medium text-[var(--on-accent)]/85 tabular-nums">
                  {bn
                    ? `যাচাইকৃত ${fmtNum(overview.catalog.verified_interactions, bn)} · খসড়া ${fmtNum(overview.catalog.draft_interactions, bn)}`
                    : `${fmtNum(overview.catalog.verified_interactions, bn)} verified · ${fmtNum(overview.catalog.draft_interactions, bn)} draft`}
                </p>
              </div>
            </Link>
          </div>
        )}
      </section>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-3xl" />
          <Skeleton className="h-16 w-full rounded-3xl" />
          <Skeleton className="h-44 w-full rounded-3xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadAll()} />
      ) : (
        <div className="space-y-6">
          {/* Essential Data Quality Checklist */}
          <section className={`${softCard} p-5 sm:p-6`}>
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
          </section>

          {/* Clean Recent Audit Logs */}
          <section className={softCard}>
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-4 sm:px-6">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--jewel-teal)] text-[var(--on-accent)]">
                <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <h2 className="text-[17px] font-bold text-[var(--ink)]">{t(lang, 'auditTitle')}</h2>
            </div>

            {audits.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-[var(--muted)]">
                {t(lang, 'noAuditMsg')}
              </p>
            ) : (
              <>
                <div className="divide-y divide-[var(--border)]">
                  {visibleAudits.map((a) => {
                    const diffItems = a.diff_json ? fmtDiffItems(a.diff_json, bn) : [];
                    return (
                      <div key={a.id} className="space-y-1.5 px-5 py-4 text-sm sm:px-6">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-bold text-[var(--ink)]">
                            {fmtAuditAction(a.action, bn)}
                          </p>
                          <span className="text-sm text-[var(--muted)] tabular-nums">
                            {new Date(a.created_at).toLocaleString(bn ? 'bn-BD' : 'en-US')}
                          </span>
                        </div>
                        <p className="text-sm text-[var(--muted)]">
                          {a.actor.name} · {fmtRole(a.actor.role, bn)}
                        </p>
                        {diffItems.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {diffItems.map((item) => (
                              <span
                                key={item}
                                className="rounded-full bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--muted)] tabular-nums"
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
                {audits.length > 5 && (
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
                          ? `আরও দেখুন (${fmtNum(audits.length - 5, bn)})`
                          : `Show more (${fmtNum(audits.length - 5, bn)})`}
                    </button>
                  </div>
                )}
              </>
            )}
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
