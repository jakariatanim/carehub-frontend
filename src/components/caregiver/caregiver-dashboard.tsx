'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Clock,
  Copy,
  Package,
  RefreshCw,
  Repeat2,
  UserCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Modal } from '@/components/ui/modal';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Toast } from '@/components/ui/toast';

interface LinkItem {
  id: string;
  patientId: string;
  permission: 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER';
  status: string;
  relation: string | null;
  patient: { id: string; name: string; phone: string; timezone: string; bloodGroup?: string | null };
}

interface SavingsItem {
  schedule_id: string;
  current_brand: {
    id: string;
    name_en: string;
    name_bn: string;
    company: string;
    unit_price: number;
    price_unit: string;
    last_verified_at: string | null;
  };
  suggested_brand: {
    id: string;
    name_en: string;
    name_bn: string;
    company: string;
    unit_price: number;
    price_unit: string;
  };
  weekly_units: number;
  monthly_savings_bdt: number;
}

interface ExcludedNtiItem {
  schedule_id: string;
  brand_id: string;
  name_en: string;
  name_bn: string;
  warning_bn: string;
  warning_en: string;
}

interface SavingsSummary {
  patient_id: string;
  total_monthly_savings_bdt: number;
  items: SavingsItem[];
  excluded_nti: ExcludedNtiItem[];
}

interface RefillItem {
  schedule_id: string;
  brand_id: string | null;
  medicine_name_en: string;
  medicine_name_bn: string;
  stock_count: number;
  dosage_unit: string;
  daily_dose: number;
  remaining_days: number;
  suggested_buy_qty: number;
  estimated_cost_bdt: number | null;
  last_verified_at: string | null;
}

interface AlertPreviewItem {
  id: string;
  patient_id: string;
  severity: 'RED' | 'YELLOW' | 'INFO';
  title_bn: string;
  title_en: string;
  message_bn: string;
  message_en: string;
  created_at: string;
}

function formatZoneClock(tz: string, lang: 'bn' | 'en', now: Date): string {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now);
  } catch {
    return tz;
  }
}

const TIMEZONES = [
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Kuala_Lumpur',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'America/Toronto',
  'UTC',
];

function CaregiverDashboardInner() {
  const { user, lang, refreshUnreadCount } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [links, setLinks] = useState<LinkItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [savings, setSavings] = useState<SavingsSummary | null>(null);
  const [refills, setRefills] = useState<RefillItem[]>([]);
  const [patientAlerts, setPatientAlerts] = useState<AlertPreviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  // Switch-brand modal
  const [switchTarget, setSwitchTarget] = useState<SavingsItem | null>(null);
  const [newStock, setNewStock] = useState('0');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Restock drafts
  const [restockDrafts, setRestockDrafts] = useState<Record<string, string>>({});

  // Assisted-create patient modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pRelation, setPRelation] = useState('বাবা/মা');
  const [pTimezone, setPTimezone] = useState('Asia/Dhaka');
  const [pBloodGroup, setPBloodGroup] = useState('');
  const [pBirthYear, setPBirthYear] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdPinInfo, setCreatedPinInfo] = useState<{
    patientName: string;
    patientPhone: string;
    pin: string;
  } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadLinks = useCallback(async () => {
    if (!user || user.role !== 'CAREGIVER' || user.mustChangePassword) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ success: true; data: { links: LinkItem[] } }>('/api/v1/links');
      const approved = res.data.links.filter((l) => l.status === 'approved' && l.patient);
      setLinks(approved);
      setSelectedPatientId((prev) =>
        prev && approved.some((l) => l.patient.id === prev) ? prev : approved[0]?.patient.id ?? null,
      );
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

  const loadPatientData = useCallback(async (patientId: string) => {
    setDetailLoading(true);
    try {
      const [savRes, refRes, alertRes] = await Promise.all([
        apiFetch<{ success: true; data: SavingsSummary }>(
          `/api/v1/patients/${patientId}/savings-summary`,
        ),
        apiFetch<{ success: true; data: { items: RefillItem[] } }>(
          `/api/v1/patients/${patientId}/refill-list?days=7`,
        ),
        apiFetch<{ success: true; data: { items: AlertPreviewItem[] } }>(
          '/api/v1/alerts?unreadOnly=true',
        ).catch(() => null),
      ]);
      setSavings(savRes.data);
      setRefills(refRes.data.items);
      if (alertRes) {
        setPatientAlerts(alertRes.data.items.filter((a) => a.patient_id === patientId).slice(0, 3));
      }
    } catch (err) {
      const l = langRef.current;
      setToast({
        message:
          err instanceof ApiError
            ? l === 'bn'
              ? err.messageBn
              : err.messageEn
            : t(l, 'errorGeneric'),
        tone: 'danger',
      });
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  useEffect(() => {
    if (selectedPatientId) {
      void loadPatientData(selectedPatientId);
    }
  }, [selectedPatientId, loadPatientData]);

  useLiveEvents(Boolean(selectedPatientId && user && !user.mustChangePassword), (ev) => {
    if (
      selectedPatientId &&
      (ev.event === 'alerts_updated' || ev.event === 'dose_updated' || ev.event === 'poll_tick')
    ) {
      void loadPatientData(selectedPatientId);
      void refreshUnreadCount();
    }
  });

  const activeLink = links.find((l) => l.patient.id === selectedPatientId) ?? null;
  const canWriteSchedule = activeLink?.permission === 'PRIMARY';
  const caregiverTz = user?.timezone || 'Asia/Dhaka';

  const handleConfirmSwitch = async () => {
    if (!switchTarget || !confirmed || !selectedPatientId) return;
    const stockVal = Number(newStock);
    if (!Number.isFinite(stockVal) || stockVal < 0) return;

    setSubmitting(true);
    try {
      await apiFetch(`/api/v1/schedules/${switchTarget.schedule_id}/switch-brand`, {
        method: 'POST',
        body: JSON.stringify({
          new_brand_id: switchTarget.suggested_brand.id,
          stock_count: stockVal,
          confirmed: true,
        }),
      });
      setSwitchTarget(null);
      setConfirmed(false);
      setNewStock('0');
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadPatientData(selectedPatientId);
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestock = async (item: RefillItem) => {
    if (!selectedPatientId) return;
    const raw = restockDrafts[item.schedule_id] ?? String(Math.max(1, item.suggested_buy_qty));
    const addCount = Number(raw);
    if (!Number.isFinite(addCount) || addCount <= 0) return;

    setSubmitting(true);
    try {
      await apiFetch(`/api/v1/schedules/${item.schedule_id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ add_count: addCount }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadPatientData(selectedPatientId);
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRefillList = () => {
    if (!refills.length || !activeLink) return;
    const lines = [
      bn
        ? `CareHub রিফিল তালিকা (৭ দিন) — ${activeLink.patient.name}`
        : `CareHub Refill List (7 days) — ${activeLink.patient.name}`,
      ...refills.map((r) => {
        const med = bn ? r.medicine_name_bn || r.medicine_name_en : r.medicine_name_en;
        const cost = r.estimated_cost_bdt !== null ? ` (~৳${r.estimated_cost_bdt.toFixed(0)})` : '';
        return `- ${med}: ${bn ? 'কিনতে হবে' : 'Buy'} ${r.suggested_buy_qty} ${r.dosage_unit}${cost}`;
      }),
    ];
    void navigator.clipboard?.writeText(lines.join('\n'));
    setToast({
      message: bn ? 'রিফিল তালিকা কপি হয়েছে!' : 'Refill list copied!',
      tone: 'safe',
    });
  };

  const handleAssistedCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: pName.trim(),
        phone: pPhone.trim(),
        relation: pRelation.trim() || 'Family',
        timezone: pTimezone,
      };
      if (pBloodGroup.trim()) payload.bloodGroup = pBloodGroup.trim();
      if (pBirthYear.trim()) payload.birthYear = Number(pBirthYear);

      const res = await apiFetch<{
        success: true;
        data: {
          patient: { id: string; name: string; phone: string };
          temporaryPin: string;
        };
      }>('/api/v1/patients/assisted-create', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setShowCreateModal(false);
      setCreatedPinInfo({
        patientName: res.data.patient.name,
        patientPhone: res.data.patient.phone,
        pin: res.data.temporaryPin,
      });
      setPName('');
      setPPhone('');
      setPBloodGroup('');
      setPBirthYear('');
      setSelectedPatientId(res.data.patient.id);
      void loadLinks();
    } catch (err) {
      setCreateError(
        err instanceof ApiError
          ? bn
            ? err.messageBn
            : err.messageEn
          : bn
            ? 'রোগীর অ্যাকাউন্ট তৈরি করা যায়নি।'
            : 'Could not create patient account.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ScrollReveal direction="up">
        <section className="rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-5 transition-colors duration-200 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="flex items-center gap-2.5 text-2xl font-bold text-[var(--ink)] sm:text-[26px]">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--card)] text-[var(--primary)]">
                  <UserCheck className="h-5 w-5" />
                </span>
                <span>{t(lang, 'cgDashTitle')}</span>
              </h1>
              <p className="text-base text-[var(--muted)]">{t(lang, 'cgDashSubtitle')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="accent"
                onClick={() => {
                  setCreateError(null);
                  setShowCreateModal(true);
                }}
              >
                <UserPlus className="h-4 w-4" />
                <span>{bn ? 'নতুন রোগী তৈরি করুন' : 'Assisted-Create Patient'}</span>
              </Button>
              <Link href="/settings">
                <Button variant="secondary">
                  <span>{bn ? 'ইনভাইট কোড যুক্ত করুন' : 'Redeem Invite Code'}</span>
                </Button>
              </Link>
            </div>
          </div>

          {/* Dual timezone clock */}
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] px-3.5 py-2.5 text-sm text-[var(--ink)]">
            <Clock className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span>
              <strong>{bn ? 'আপনার সময়' : 'Your Time'}</strong> ({caregiverTz}):{' '}
              {formatZoneClock(caregiverTz, lang, nowClock)}
            </span>
            {activeLink && (
              <span className="text-[var(--muted)]">
                |{' '}
                <strong className="text-[var(--ink)]">
                  {activeLink.patient.name}
                </strong>{' '}
                ({activeLink.patient.timezone}):{' '}
                {formatZoneClock(activeLink.patient.timezone, lang, nowClock)}
              </span>
            )}
          </div>
        </section>
      </ScrollReveal>

      {/* Distinct soft-tint KPI summary row */}
      {!loading && !error && links.length > 0 && (
        <ScrollReveal direction="up" delay={60}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)]">
              <p className="flex items-center gap-1.5 text-sm font-medium text-[var(--muted)]">
                <UserCheck className="h-4 w-4 text-[var(--primary)]" />
                <span>{bn ? 'সংযুক্ত রোগী' : 'Linked Patients'}</span>
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--ink)]">{links.length}</p>
            </div>
            <div className="rounded-xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--safe)]">
              <p className="flex items-center gap-1.5 text-sm font-medium text-[var(--muted)]">
                <Wallet className="h-4 w-4 text-[var(--safe)]" />
                <span>{bn ? 'সম্ভাব্য সাশ্রয়/মাস' : 'Monthly Savings'}</span>
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--safe)]">
                ৳{(savings?.total_monthly_savings_bdt ?? 0).toFixed(0)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)]">
              <p className="flex items-center gap-1.5 text-sm font-medium text-[var(--muted)]">
                <Package className="h-4 w-4 text-[var(--primary)]" />
                <span>{bn ? 'রিফিল বাকি (৭ দিন)' : 'Refills Due (7d)'}</span>
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--ink)]">{refills.length}</p>
            </div>
            <div
              className={`rounded-xl border p-4 transition-all duration-200 hover:-translate-y-0.5 ${
                patientAlerts.some((a) => a.severity === 'RED')
                  ? 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)] hover:border-[var(--danger)]'
                  : 'border-[var(--tint-amber-border)] bg-[var(--tint-amber)] hover:border-[var(--warn)]'
              }`}
            >
              <p className="flex items-center gap-1.5 text-sm font-medium text-[var(--muted)]">
                <Bell
                  className={`h-4 w-4 ${
                    patientAlerts.some((a) => a.severity === 'RED')
                      ? 'text-[var(--danger)]'
                      : 'text-[var(--warn)]'
                  }`}
                />
                <span>{bn ? 'না-পড়া অ্যালার্ট' : 'Unread Alerts'}</span>
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--ink)]">{patientAlerts.length}</p>
            </div>
          </div>
        </ScrollReveal>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadLinks()} />
      ) : links.length === 0 ? (
        <Card className="space-y-4">
          <EmptyState message={t(lang, 'noLinkedPatients')} />
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              variant="accent"
              onClick={() => {
                setCreateError(null);
                setShowCreateModal(true);
              }}
            >
              <UserPlus className="h-4 w-4" />
              <span>{bn ? 'সরাসরি রোগীর অ্যাকাউন্ট তৈরি করুন' : 'Create Patient Profile'}</span>
            </Button>
            <Link href="/settings">
              <Button variant="secondary">{t(lang, 'goToSettings')}</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Patient Switcher */}
          <ScrollReveal direction="up" delay={100}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {links.map((link) => {
                const isSelected = link.patient.id === selectedPatientId;
                return (
                  <Card
                    key={link.id}
                    className={`group space-y-3 transition-all duration-200 hover:-translate-y-0.5 ${
                      isSelected
                        ? 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)]'
                        : 'hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="break-words text-[20px] font-bold text-[var(--ink)]">
                        {link.patient.name}
                      </p>
                      <p className="text-sm text-[var(--muted)]">
                        {link.patient.phone} · {link.permission}
                        {link.patient.bloodGroup ? ` · ${link.patient.bloodGroup}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant={isSelected ? 'primary' : 'secondary'}
                        onClick={() => setSelectedPatientId(link.patient.id)}
                      >
                        {isSelected ? (bn ? 'নির্বাচিত' : 'Selected') : link.patient.name}
                      </Button>
                      <Link href={`/caregiver/patients/${link.patient.id}`}>
                        <Button variant="accent">
                          <span>{t(lang, 'viewPatientBtn')}</span>
                          <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                        </Button>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          </ScrollReveal>

          {/* Active patient unread alerts preview */}
          {patientAlerts.length > 0 && (
            <ScrollReveal direction="up" delay={120}>
              <section className="space-y-3 rounded-2xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--warn)]">
                    <Bell className="h-5 w-5" />
                    <span>
                      {bn
                        ? `${activeLink?.patient.name ?? 'রোগী'}-এর সাম্প্রতিক অ্যালার্ট (${patientAlerts.length})`
                        : `Recent alerts for ${activeLink?.patient.name ?? 'patient'} (${patientAlerts.length})`}
                    </span>
                  </h2>
                  <Link href="/notifications">
                    <Button variant="secondary">{bn ? 'সব অ্যালার্ট দেখুন' : 'View All Alerts'}</Button>
                  </Link>
                </div>
                <div className="space-y-2">
                  {patientAlerts.map((a) => (
                    <div
                      key={a.id}
                      className={`rounded-xl border border-l-4 p-3 text-sm transition-all duration-200 hover:-translate-y-0.5 ${
                        a.severity === 'RED'
                          ? 'border-[var(--tint-rose-border)] border-l-[var(--danger)] bg-[var(--tint-rose)]'
                          : 'border-[var(--border)] border-l-[var(--warn)] bg-[var(--card)]'
                      }`}
                    >
                      <p className="font-bold text-[var(--ink)]">{bn ? a.title_bn : a.title_en}</p>
                      <p className="text-[var(--muted)]">{bn ? a.message_bn : a.message_en}</p>
                    </div>
                  ))}
                </div>
              </section>
            </ScrollReveal>
          )}

          {detailLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : (
            <ScrollReveal direction="up" delay={150}>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Savings Summary */}
                <section className="space-y-4 rounded-2xl border border-[var(--tint-emerald-border)] bg-[var(--card)] p-5 transition-colors duration-200">
                  <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-4">
                    <div>
                      <h2 className="flex items-center gap-2 text-[20px] font-bold text-[var(--ink)]">
                        <Wallet className="h-5 w-5 text-[var(--safe)]" />
                        <span>{t(lang, 'savingsTitle')}</span>
                      </h2>
                      <p className="text-sm text-[var(--muted)]">{t(lang, 'totalSavingsLabel')}</p>
                    </div>
                    <p className="text-2xl font-bold text-[var(--safe)]">
                      ৳{(savings?.total_monthly_savings_bdt ?? 0).toFixed(2)}
                      <span className="text-sm font-medium text-[var(--muted)]">
                        {t(lang, 'perMonth')}
                      </span>
                    </p>
                  </div>

                  {savings?.excluded_nti.map((nti) => (
                    <div
                      key={nti.schedule_id}
                      className="flex items-start gap-2 rounded-xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] p-3 text-sm text-[var(--warn)]"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <strong>{nti.name_en}:</strong>{' '}
                        {bn ? nti.warning_bn : nti.warning_en}
                      </span>
                    </div>
                  ))}

                  {!savings || savings.items.length === 0 ? (
                    <EmptyState message={t(lang, 'noSavingsMsg')} />
                  ) : (
                    <div className="space-y-3">
                      {savings.items.map((item) => (
                        <div
                          key={item.schedule_id}
                          className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--tint-emerald-border)]"
                        >
                          <p className="text-base font-bold text-[var(--ink)]">
                            {item.current_brand.name_en} → {item.suggested_brand.name_en}
                          </p>
                          <p className="text-sm text-[var(--muted)]">
                            ৳{item.current_brand.unit_price.toFixed(2)} → ৳
                            {item.suggested_brand.unit_price.toFixed(2)} ·{' '}
                            <span className="font-semibold text-[var(--safe)]">
                              ৳{item.monthly_savings_bdt.toFixed(2)}
                              {t(lang, 'perMonth')}
                            </span>
                          </p>
                          {canWriteSchedule && (
                            <Button
                              variant="accent"
                              onClick={() => {
                                setSwitchTarget(item);
                                setNewStock('0');
                                setConfirmed(false);
                              }}
                            >
                              <Repeat2 className="h-4 w-4" />
                              <span>{t(lang, 'switchBrandBtn')}</span>
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <Disclaimer
                    variant="price"
                    lastVerifiedAt={savings?.items[0]?.current_brand.last_verified_at ?? null}
                  />
                </section>

                {/* Refill List (Next 7 days) */}
                <section className="space-y-4 rounded-2xl border border-[var(--tint-teal-border)] bg-[var(--card)] p-5 transition-colors duration-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] p-4">
                    <h2 className="flex items-center gap-2 text-[20px] font-bold text-[var(--ink)]">
                      <Package className="h-5 w-5 text-[var(--primary)]" />
                      <span>{t(lang, 'refillTitle')}</span>
                    </h2>
                    {refills.length > 0 && (
                      <Button variant="secondary" onClick={handleCopyRefillList}>
                        <Copy className="h-4 w-4" />
                        <span>{bn ? 'তালিকা কপি' : 'Copy List'}</span>
                      </Button>
                    )}
                  </div>

                  {refills.length === 0 ? (
                    <EmptyState message={t(lang, 'noRefillNeeded')} />
                  ) : (
                    <div className="space-y-3">
                      {refills.map((item) => (
                        <div
                          key={item.schedule_id}
                          className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--tint-teal-border)]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="break-words text-base font-bold text-[var(--ink)]">
                                {bn ? item.medicine_name_bn : item.medicine_name_en}
                              </p>
                              <p className="text-sm text-[var(--muted)]">
                                {item.stock_count} {item.dosage_unit} · {item.remaining_days}{' '}
                                {t(lang, 'daysLeftLabel')}
                              </p>
                            </div>
                            {item.estimated_cost_bdt !== null && (
                              <p className="text-base font-bold text-[var(--ink)]">
                                ৳{item.estimated_cost_bdt.toFixed(2)}
                              </p>
                            )}
                          </div>

                          {canWriteSchedule && (
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                              <div className="min-w-0 flex-1">
                                <Input
                                  id={`restock-${item.schedule_id}`}
                                  type="number"
                                  min={1}
                                  label={t(lang, 'addStockPrompt')}
                                  value={
                                    restockDrafts[item.schedule_id] ??
                                    String(Math.max(1, item.suggested_buy_qty))
                                  }
                                  onChange={(e) =>
                                    setRestockDrafts((prev) => ({
                                      ...prev,
                                      [item.schedule_id]: e.target.value,
                                    }))
                                  }
                                />
                              </div>
                              <Button
                                variant="primary"
                                disabled={submitting}
                                onClick={() => void handleRestock(item)}
                              >
                                <RefreshCw className="h-4 w-4" />
                                <span>{t(lang, 'restockBtn')}</span>
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <Disclaimer variant="card" />
                </section>
              </div>
            </ScrollReveal>
          )}
        </div>
      )}

      {/* Assisted-create patient modal */}
      <Modal
        open={showCreateModal}
        title={bn ? 'নতুন রোগীর অ্যাকাউন্ট তৈরি করুন' : 'Assisted-Create Patient'}
        onClose={() => setShowCreateModal(false)}
      >
        <form onSubmit={handleAssistedCreate} className="space-y-4">
          <p className="text-sm text-[var(--muted)]">
            {bn
              ? 'রোগী নিজে সাইনআপ করতে না পারলে এখানে তাঁর অ্যাকাউন্ট তৈরি করুন। আপনি স্বয়ংক্রিয়ভাবে PRIMARY কেয়ারগিভার হবেন।'
              : 'Create a patient account on their behalf. You will automatically be linked as their PRIMARY caregiver.'}
          </p>
          {createError && (
            <Toast tone="danger" message={createError} onClose={() => setCreateError(null)} />
          )}
          <Input
            id="ac-name"
            label={bn ? 'রোগীর পূর্ণ নাম' : 'Patient Full Name'}
            placeholder={bn ? 'যেমন: আমেনা বেগম' : 'e.g. Amena Begum'}
            value={pName}
            onChange={(e) => setPName(e.target.value)}
            required
          />
          <Input
            id="ac-phone"
            label={bn ? 'মোবাইল নম্বর (E.164 বা বাংলাদেশ)' : 'Mobile Phone (E.164 or BD)'}
            placeholder="017XXXXXXXX"
            value={pPhone}
            onChange={(e) => setPPhone(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              id="ac-relation"
              label={bn ? 'সম্পর্ক' : 'Relation'}
              value={pRelation}
              onChange={(e) => setPRelation(e.target.value)}
              required
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ac-tz" className="text-sm font-medium text-[var(--ink)]">
                {bn ? 'রোগীর টাইমজোন' : 'Patient Timezone'}
              </label>
              <select
                id="ac-tz"
                value={pTimezone}
                onChange={(e) => setPTimezone(e.target.value)}
                className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
            <Input
              id="ac-blood"
              label={bn ? 'রক্তের গ্রুপ (ঐচ্ছিক)' : 'Blood Group (optional)'}
              placeholder="B+"
              value={pBloodGroup}
              onChange={(e) => setPBloodGroup(e.target.value)}
            />
            <Input
              id="ac-year"
              type="number"
              min={1900}
              max={2026}
              label={bn ? 'জন্ম সাল (ঐচ্ছিক)' : 'Birth Year (optional)'}
              placeholder="1960"
              value={pBirthYear}
              onChange={(e) => setPBirthYear(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="accent" disabled={submitting}>
              {submitting
                ? bn
                  ? 'তৈরি হচ্ছে...'
                  : 'Creating...'
                : bn
                  ? 'অ্যাকাউন্ট ও PIN তৈরি করুন'
                  : 'Create & Generate PIN'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* One-time temporary PIN modal */}
      <Modal
        open={Boolean(createdPinInfo)}
        title={bn ? 'রোগীর অস্থায়ী PIN (একবারই দেখাবে)' : 'Patient Temporary PIN (Shown Once)'}
        onClose={() => setCreatedPinInfo(null)}
      >
        {createdPinInfo && (
          <div className="space-y-4">
            <p className="text-base text-[var(--ink)]">
              <strong>{createdPinInfo.patientName}</strong> ({createdPinInfo.patientPhone})
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-[var(--primary)] bg-[var(--navbar)] p-4">
              <span className="text-3xl font-bold tracking-widest text-[var(--primary)]">
                {createdPinInfo.pin}
              </span>
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(createdPinInfo.pin);
                  setToast({
                    message: bn ? 'PIN কপি হয়েছে!' : 'PIN copied!',
                    tone: 'safe',
                  });
                }}
              >
                <Copy className="h-4 w-4" />
                <span>{bn ? 'কপি' : 'Copy'}</span>
              </Button>
            </div>
            <p className="text-sm text-[var(--muted)]">
              {bn
                ? 'এই PIN দিয়ে প্রথমবার লগইন করার পর রোগীকে অবশ্যই নতুন পাসওয়ার্ড সেট করতে হবে।'
                : 'On first login with this PIN, the patient will be required to set a new password.'}
            </p>
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setCreatedPinInfo(null)}>
                {bn ? 'বুঝেছি' : 'Done'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {switchTarget && (
        <Modal
          open={Boolean(switchTarget)}
          title={t(lang, 'switchModalTitle')}
          onClose={() => setSwitchTarget(null)}
        >
          <div className="space-y-4">
            <p className="text-base text-[var(--ink)]">
              <strong>{switchTarget.current_brand.name_en}</strong> →{' '}
              <strong>{switchTarget.suggested_brand.name_en}</strong>
            </p>
            <Input
              id="switch-stock-count"
              type="number"
              min={0}
              label={t(lang, 'newStockLabel')}
              value={newStock}
              onChange={(e) => setNewStock(e.target.value)}
            />
            <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0"
              />
              <span>{t(lang, 'confirmSwitchLabel')}</span>
            </label>
            <Disclaimer variant="card" />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setSwitchTarget(null)}>
                {t(lang, 'cancelBtn')}
              </Button>
              <Button
                variant="accent"
                disabled={submitting || !confirmed}
                onClick={() => void handleConfirmSwitch()}
              >
                {t(lang, 'confirmSwitchBtn')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {toast && (
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md xl:bottom-6 xl:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function CaregiverDashboard() {
  const { lang } = useApp();
  return (
    <AuthGate allowedRoles={['CAREGIVER']} title={t(lang, 'loginRequiredCg')}>
      <CaregiverDashboardInner />
    </AuthGate>
  );
}
