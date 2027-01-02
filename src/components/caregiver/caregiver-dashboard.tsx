'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Info,
  KeyRound,
  Package,
  Phone,
  Pill,
  RefreshCw,
  Repeat2,
  Search,
  Settings,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { SmartSearchInput } from '@/components/ui/smart-search-input';
import {
  fmtNum,
  fmtUnit,
  formatDisplayDate,
  formatMedicineName,
  friendlyZone,
} from '@/lib/patient-format';
import { smartFilterAndRank } from '@/lib/smart-search';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { Modal } from '@/components/ui/modal';
import { CustomSelect } from '@/components/ui/select';
import { Toast } from '@/components/ui/toast';

interface LinkItem {
  id: string;
  patientId: string;
  permission: 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER';
  status: string;
  relation: string | null;
  patient: { id: string; name: string; phone: string; timezone: string; bloodGroup?: string | null };
}

interface PatientTodaySummary {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number;
  streakDays: number;
}

interface DoseItem {
  id: string;
  scheduleId: string;
  slotKey: string | null;
  scheduledAt: string;
  status: 'pending' | 'taken' | 'taken_late' | 'skipped' | 'missed' | 'cancelled';
  schedule: {
    nameEn: string;
    nameBn: string;
    dosageQty: number;
    dosageUnit: string;
  };
}

interface PatientTodaySnapshot {
  summary: PatientTodaySummary;
  doses: DoseItem[];
  allergyCount: number;
  bloodGroup: string | null;
  chronicConditions: string[];
  emergencyContactPhone: string | null;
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
  dose_log_id?: string | null;
  type?: string;
  severity: 'RED' | 'YELLOW' | 'INFO';
  title_bn: string;
  title_en: string;
  message_bn: string;
  message_en: string;
  resolved_at?: string | null;
  created_at: string;
  supersededIds?: string[];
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

function fmtDecimal(val: number, bn: boolean, maxFrac = 0): string {
  if (maxFrac === 0) return fmtNum(val, bn);
  try {
    return new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US', {
      maximumFractionDigits: maxFrac,
      minimumFractionDigits: maxFrac,
    }).format(val);
  } catch {
    return String(val);
  }
}

function fmtBdt(val: number, bn: boolean, maxFrac = 0): string {
  return `৳${fmtDecimal(val, bn, maxFrac)}`;
}

function formatZoneClock(tz: string, lang: 'bn' | 'en', now: Date, withSeconds = false): string {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
      hour12: true,
    }).format(now);
  } catch {
    return tz;
  }
}

function getLocalDateString(now: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

const AVATAR_BG_CLASSES = [
  'bg-[var(--jewel-indigo)]',
  'bg-[var(--jewel-emerald)]',
  'bg-[var(--jewel-teal)]',
  'bg-[var(--jewel-amber)]',
  'bg-[var(--jewel-rose)]',
];

function formatShortTime(iso: string, lang: 'bn' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatSlotTime(slotKey: string | null, iso: string, lang: 'bn' | 'en'): string {
  if (slotKey && /^\d{2}:\d{2}$/.test(slotKey)) {
    const [h, m] = slotKey.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  }
  return formatShortTime(iso, lang);
}

function permissionLabel(permission: LinkItem['permission'], bn: boolean): string {
  if (permission === 'PRIMARY') return bn ? 'প্রধান' : 'Primary';
  if (permission === 'ATTENDANT') return bn ? 'সহযোগী' : 'Attendant';
  return bn ? 'দর্শক' : 'Viewer';
}

const RELATION_EN_MAP: Record<string, string> = {
  সন্তান: 'Child',
  ছেলে: 'Son',
  মেয়ে: 'Daughter',
  মেয়ে: 'Daughter',
  বাবা: 'Father',
  মা: 'Mother',
  স্বামী: 'Husband',
  স্ত্রী: 'Wife',
  ভাই: 'Brother',
  বোন: 'Sister',
  দাদা: 'Grandfather',
  দাদি: 'Grandmother',
  নানা: 'Grandfather',
  নানি: 'Grandmother',
  আত্মীয়: 'Relative',
  আত্মীয়: 'Relative',
  পরিবার: 'Family',
};

function formatRelation(relation: string | null, bn: boolean): string {
  if (!relation) return '';
  if (bn) return relation;
  return RELATION_EN_MAP[relation.trim()] ?? relation;
}

function doseStatusLabel(status: DoseItem['status'], bn: boolean): string {
  switch (status) {
    case 'taken':
    case 'taken_late':
      return bn ? 'নেওয়া' : 'Taken';
    case 'missed':
      return bn ? 'মিসড' : 'Missed';
    case 'skipped':
      return bn ? 'বাদ' : 'Skipped';
    default:
      return bn ? 'বাকি' : 'Due';
  }
}

function cleanAlertTitle(raw: string): string {
  return raw.replace(/\s*\(L[12]\)/gi, '').trim();
}

function getEscalationRank(type?: string): number {
  if (type === 'MISSED_L2') return 3;
  if (type === 'MISSED_L1') return 2;
  if (type === 'MISSED_INFO_PRIMARY') return 1;
  return 0;
}

function deduplicatePreviewAlerts(raw: AlertPreviewItem[]): AlertPreviewItem[] {
  const doseBuckets = new Map<string, AlertPreviewItem[]>();
  const standalone: AlertPreviewItem[] = [];

  for (const item of raw) {
    const isEscalation =
      Boolean(item.dose_log_id) &&
      (item.type === 'MISSED_L1' || item.type === 'MISSED_L2' || item.type === 'MISSED_INFO_PRIMARY');
    if (isEscalation && item.dose_log_id) {
      const key = `${item.patient_id}:${item.dose_log_id}`;
      const existing = doseBuckets.get(key);
      if (existing) existing.push(item);
      else doseBuckets.set(key, [item]);
    } else {
      standalone.push({ ...item, supersededIds: [] });
    }
  }

  const merged = [...standalone];
  for (const group of doseBuckets.values()) {
    group.sort((a, b) => {
      const rankDiff = getEscalationRank(b.type) - getEscalationRank(a.type);
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    const winner = group[0];
    merged.push({ ...winner, supersededIds: group.slice(1).map((x) => x.id) });
  }

  merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return merged;
}

function formatAlertWhen(iso: string, lang: 'bn' | 'en'): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
    const targetStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const timeStr = new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
    if (targetStart >= todayStart) {
      return lang === 'bn' ? `আজ, ${timeStr}` : `Today, ${timeStr}`;
    }
    if (targetStart >= yesterdayStart) {
      return lang === 'bn' ? `গতকাল, ${timeStr}` : `Yesterday, ${timeStr}`;
    }
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return '';
  }
}

function getNextDose(doses: DoseItem[] | undefined): DoseItem | null {
  if (!doses || doses.length === 0) return null;
  const missed = doses
    .filter((d) => d.status === 'missed')
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  if (missed.length > 0) return missed[0];
  const pending = doses
    .filter((d) => d.status === 'pending')
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  return pending[0] ?? null;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function brandLabel(nameBn: string | null | undefined, nameEn: string, _bn: boolean): string {
  return formatMedicineName(nameEn, nameBn);
}

function CaregiverDashboardInner() {
  const { user, lang, refreshUnreadCount } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [links, setLinks] = useState<LinkItem[]>([]);
  const [pendingLinks, setPendingLinks] = useState<LinkItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [expandedDosePatientId, setExpandedDosePatientId] = useState<string | null>(null);
  const [patientFilter, setPatientFilter] = useState<'all' | 'taken' | 'attention' | 'refills'>(
    'all',
  );
  const [patientSearch, setPatientSearch] = useState('');
  const [todayByPatient, setTodayByPatient] = useState<Record<string, PatientTodaySnapshot>>({});
  const [refillsByPatient, setRefillsByPatient] = useState<Record<string, RefillItem[]>>({});
  const [failedPatientIds, setFailedPatientIds] = useState<string[]>([]);
  const [allAlerts, setAllAlerts] = useState<AlertPreviewItem[]>([]);
  const [savings, setSavings] = useState<SavingsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  // Switch-brand modal
  const [switchTarget, setSwitchTarget] = useState<SavingsItem | null>(null);
  const [newStock, setNewStock] = useState('0');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyDoseId, setBusyDoseId] = useState<string | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [busyRestockId, setBusyRestockId] = useState<string | null>(null);
  const [confirmDoseTarget, setConfirmDoseTarget] = useState<{
    dose: DoseItem;
    nextStatus: 'taken' | 'taken_late';
  } | null>(null);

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

  // Inline Invite Code redeem modal
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invPhone, setInvPhone] = useState('');
  const [invCode, setInvCode] = useState('');
  const [invRelation, setInvRelation] = useState('বাবা/মা');
  const [inviteError, setInviteError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAllOverview = useCallback(async (approvedLinks: LinkItem[]) => {
    const [alertsRes, todayResults, refillResults] = await Promise.all([
      apiFetch<{ success: true; data: { items: AlertPreviewItem[] } }>(
        '/api/v1/alerts?unreadOnly=true',
      ).catch(() => null),
      Promise.all(
        approvedLinks.map((l) =>
          apiFetch<{
            success: true;
            data: {
              doses: DoseItem[];
              summary: PatientTodaySummary;
              patientCard: {
                bloodGroup: string | null;
                emergencyContactPhone: string | null;
                chronicConditions: string[];
                allergyCount: number;
              };
            };
          }>(`/api/v1/patients/${l.patient.id}/doses/today`)
            .then((res) => ({
              ok: true as const,
              patientId: l.patient.id,
              snapshot: {
                summary: res.data.summary,
                doses: res.data.doses,
                allergyCount: res.data.patientCard.allergyCount,
                bloodGroup: res.data.patientCard.bloodGroup,
                chronicConditions: res.data.patientCard.chronicConditions,
                emergencyContactPhone: res.data.patientCard.emergencyContactPhone,
              } satisfies PatientTodaySnapshot,
            }))
            .catch(() => ({ ok: false as const, patientId: l.patient.id })),
        ),
      ),
      Promise.all(
        approvedLinks.map((l) =>
          apiFetch<{ success: true; data: { items: RefillItem[] } }>(
            `/api/v1/patients/${l.patient.id}/refill-list?days=7`,
          )
            .then((res) => ({ ok: true as const, patientId: l.patient.id, items: res.data.items }))
            .catch(() => ({ ok: false as const, patientId: l.patient.id, items: [] as RefillItem[] })),
        ),
      ),
    ]);

    if (alertsRes) {
      const activeOnly = alertsRes.data.items.filter((a) => !a.resolved_at);
      setAllAlerts(deduplicatePreviewAlerts(activeOnly));
    }

    const nextToday: Record<string, PatientTodaySnapshot> = {};
    const failed = new Set<string>();
    for (const item of todayResults) {
      if (item.ok) {
        nextToday[item.patientId] = item.snapshot;
      } else {
        failed.add(item.patientId);
      }
    }
    setTodayByPatient(nextToday);

    const nextRefills: Record<string, RefillItem[]> = {};
    for (const item of refillResults) {
      if (item.ok) {
        nextRefills[item.patientId] = item.items;
      } else {
        failed.add(item.patientId);
      }
    }
    setRefillsByPatient(nextRefills);
    setFailedPatientIds(Array.from(failed));
  }, []);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userMustChangePw = Boolean(user?.mustChangePassword);

  const loadLinks = useCallback(async () => {
    if (!userId || userRole !== 'CAREGIVER' || userMustChangePw) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await apiFetch<{ success: true; data: { links: LinkItem[] } }>('/api/v1/links', {
        signal: controller.signal,
      });
      const approved = res.data.links.filter((l) => l.status === 'approved' && l.patient);
      const pending = res.data.links.filter((l) => l.status === 'pending' && l.patient);
      setLinks(approved);
      setPendingLinks(pending);
      setSelectedPatientId((prev) =>
        prev && approved.some((l) => l.patient.id === prev) ? prev : approved[0]?.patient.id ?? null,
      );
      if (approved.length > 0) {
        void loadAllOverview(approved);
      } else {
        setTodayByPatient({});
        setRefillsByPatient({});
        setFailedPatientIds([]);
        setAllAlerts([]);
      }
    } catch (err) {
      const l = langRef.current;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError(
          l === 'bn'
            ? 'সার্ভার থেকে সাড়া পেতে বেশি সময় লাগছে। আবার চেষ্টা করুন।'
            : 'Request timed out. Please try again.',
        );
      } else {
        setError(
          err instanceof ApiError
            ? l === 'bn'
              ? err.messageBn
              : err.messageEn
            : t(l, 'errorGeneric'),
        );
      }
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }, [userId, userRole, userMustChangePw, loadAllOverview]);

  const loadSavings = useCallback(async (patientId: string, silent = false) => {
    if (!silent) {
      setDetailLoading(true);
      setSavings(null);
    }
    try {
      const savRes = await apiFetch<{ success: true; data: SavingsSummary }>(
        `/api/v1/patients/${patientId}/savings-summary`,
      );
      setSavings(savRes.data);
    } catch (err) {
      if (silent) return;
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
      if (!silent) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  useEffect(() => {
    if (selectedPatientId) {
      void loadSavings(selectedPatientId, false);
    }
  }, [selectedPatientId, loadSavings]);

  // Honor hash links (e.g. footer /caregiver/dashboard#refill-section) after async data renders
  useEffect(() => {
    if (loading || links.length === 0) return;
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const timer = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loading, links.length]);

  useLiveEvents(Boolean(links.length > 0 && user && !user.mustChangePassword), (ev) => {
    if (ev.event === 'alerts_updated' || ev.event === 'dose_updated' || ev.event === 'poll_tick') {
      void loadAllOverview(links);
      if (selectedPatientId) void loadSavings(selectedPatientId, true);
      void refreshUnreadCount();
    }
  });

  const activeLink = links.find((l) => l.patient.id === selectedPatientId) ?? null;
  const canWriteSchedule = activeLink?.permission === 'PRIMARY';
  const caregiverTz = user?.timezone || 'Asia/Dhaka';
  const showSecondClock = Boolean(activeLink && activeLink.patient.timezone !== caregiverTz);

  const patientNameMap = new Map(links.map((l) => [l.patient.id, l.patient.name]));
  const totalToday = Object.values(todayByPatient).reduce((acc, s) => acc + s.summary.total, 0);
  const totalTaken = Object.values(todayByPatient).reduce((acc, s) => acc + s.summary.taken, 0);
  const totalMissed = Object.values(todayByPatient).reduce((acc, s) => acc + s.summary.missed, 0);
  const totalPending = Object.values(todayByPatient).reduce((acc, s) => acc + s.summary.pending, 0);
  const totalRefillsAll = Object.values(refillsByPatient).reduce((acc, arr) => acc + arr.length, 0);
  const activeRefills = selectedPatientId ? refillsByPatient[selectedPatientId] ?? [] : [];
  const hasRedAlert = allAlerts.some((a) => a.severity === 'RED');

  const statusFilteredLinks = links.filter((l) => {
    if (patientFilter === 'taken') {
      return (todayByPatient[l.patient.id]?.summary.taken ?? 0) > 0;
    }
    if (patientFilter === 'attention') {
      const s = todayByPatient[l.patient.id]?.summary;
      if (!s) return false;
      return s.missed > 0 || s.pending > 0;
    }
    if (patientFilter === 'refills') {
      const hasRefill = (refillsByPatient[l.patient.id]?.length ?? 0) > 0;
      const hasAlert = allAlerts.some((a) => a.patient_id === l.patient.id);
      return hasRefill || hasAlert;
    }
    return true;
  });

  const visibleLinks = smartFilterAndRank(statusFilteredLinks, patientSearch, (l) => [
    l.patient.name,
    l.patient.phone,
    l.relation,
    formatRelation(l.relation, bn),
    todayByPatient[l.patient.id]?.bloodGroup ?? l.patient.bloodGroup,
  ]);

  const scrollToSection = (id: string) => {
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await loadLinks();
      if (selectedPatientId) {
        await loadSavings(selectedPatientId, true);
      }
      void refreshUnreadCount();
      setToast({
        message: bn ? 'ড্যাশবোর্ড আপডেট হয়েছে' : 'Dashboard refreshed',
        tone: 'safe',
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleAcknowledgeAlert = async (alert: AlertPreviewItem) => {
    if (busyAlertId) return;
    setBusyAlertId(alert.id);
    const ids = [alert.id, ...(alert.supersededIds ?? [])];
    try {
      await Promise.all(
        ids.map((id) => apiFetch(`/api/v1/alerts/${id}/acknowledge`, { method: 'PATCH' })),
      );
      setAllAlerts((prev) => prev.filter((a) => a.id !== alert.id));
      void refreshUnreadCount();
      setToast({
        message: bn ? 'অ্যালার্ট পড়া হয়েছে' : 'Marked as read',
        tone: 'safe',
      });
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
      setBusyAlertId(null);
    }
  };

  const handleQuickDoseUpdate = async (
    dose: DoseItem,
    nextStatus: 'taken' | 'taken_late',
    confirm = false,
  ) => {
    if (busyDoseId) return;
    setBusyDoseId(dose.id);
    try {
      await apiFetch(`/api/v1/doses/${dose.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(confirm ? { status: nextStatus, confirm: true } : { status: nextStatus }),
      });
      setToast({
        message: bn ? 'ডোজ আপডেট হয়েছে' : 'Dose updated',
        tone: 'safe',
      });
      await loadAllOverview(links);
      if (selectedPatientId) void loadSavings(selectedPatientId, true);
      void refreshUnreadCount();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DOUBLE_TAP_GUARD' && !confirm) {
        setConfirmDoseTarget({ dose, nextStatus });
      } else {
        setToast({
          message:
            err instanceof ApiError
              ? bn
                ? err.messageBn
                : err.messageEn
              : t(lang, 'errorGeneric'),
          tone: 'danger',
        });
      }
    } finally {
      setBusyDoseId(null);
    }
  };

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
      void loadAllOverview(links);
      void loadSavings(selectedPatientId, true);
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
    if (!selectedPatientId || busyRestockId) return;
    const raw = restockDrafts[item.schedule_id] ?? String(Math.max(1, item.suggested_buy_qty));
    const addCount = Number(raw);
    if (!Number.isFinite(addCount) || addCount <= 0) {
      setToast({
        message: bn ? 'অনুগ্রহ করে ১ বা তার বেশি সংখ্যা দিন।' : 'Please enter 1 or more units.',
        tone: 'danger',
      });
      return;
    }

    setBusyRestockId(item.schedule_id);
    try {
      await apiFetch(`/api/v1/schedules/${item.schedule_id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ add_count: addCount }),
      });
      setRestockDrafts((prev) => {
        const next = { ...prev };
        delete next[item.schedule_id];
        return next;
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      await loadAllOverview(links);
      void loadSavings(selectedPatientId, true);
      void refreshUnreadCount();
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
      setBusyRestockId(null);
    }
  };

  const handleCopyRefillList = async () => {
    if (!activeRefills.length || !activeLink) return;
    const lines = [
      bn
        ? `CareHub রিফিল তালিকা (৭ দিন) — ${activeLink.patient.name}`
        : `CareHub Refill List (7 days) — ${activeLink.patient.name}`,
      ...activeRefills.map((r) => {
        const med = brandLabel(r.medicine_name_bn, r.medicine_name_en, bn);
        const cost = r.estimated_cost_bdt !== null ? ` (~${fmtBdt(r.estimated_cost_bdt, bn)})` : '';
        return `- ${med}: ${bn ? 'কিনতে হবে' : 'Buy'} ${fmtNum(r.suggested_buy_qty, bn)} ${fmtUnit(r.dosage_unit, bn)}${cost}`;
      }),
    ];
    const ok = await copyTextSafe(lines.join('\n'));
    setToast({
      message: ok
        ? bn
          ? 'রিফিল তালিকা কপি হয়েছে'
          : 'Refill list copied'
        : bn
          ? 'কপি করা যায়নি, আবার চেষ্টা করুন'
          : 'Could not copy to clipboard',
      tone: ok ? 'safe' : 'danger',
    });
  };

  const handleCopyAllRefills = async () => {
    const sections: string[] = [
      bn ? 'CareHub — সব রোগীর রিফিল তালিকা (৭ দিন)' : 'CareHub — Combined Refill List (7 days)',
    ];
    for (const link of links) {
      const items = refillsByPatient[link.patient.id] ?? [];
      if (!items.length) continue;
      sections.push(`\n${link.patient.name}:`);
      for (const r of items) {
        const med = brandLabel(r.medicine_name_bn, r.medicine_name_en, bn);
        const cost = r.estimated_cost_bdt !== null ? ` (~${fmtBdt(r.estimated_cost_bdt, bn)})` : '';
        sections.push(
          `- ${med}: ${bn ? 'কিনতে হবে' : 'Buy'} ${fmtNum(r.suggested_buy_qty, bn)} ${fmtUnit(r.dosage_unit, bn)}${cost}`,
        );
      }
    }
    const ok = await copyTextSafe(sections.join('\n'));
    setToast({
      message: ok
        ? bn
          ? 'সব রোগীর রিফিল তালিকা কপি হয়েছে'
          : 'Combined refill list copied'
        : bn
          ? 'কপি করা যায়নি, আবার চেষ্টা করুন'
          : 'Could not copy to clipboard',
      tone: ok ? 'safe' : 'danger',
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
            ? 'রোগীর অ্যাকাউন্ট তৈরি করা যায়নি'
            : 'Could not create patient account',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeemInvite = async (e: FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    if (!/^\d{6}$/.test(invCode.trim())) {
      setInviteError(bn ? '৬ সংখ্যার সঠিক ইনভাইট কোড দিন' : 'Enter a valid 6-digit invite code');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/invites/redeem', {
        method: 'POST',
        body: JSON.stringify({
          patientPhone: invPhone.trim(),
          code: invCode.trim(),
          relation: invRelation.trim() || 'Family',
        }),
      });
      setShowInviteModal(false);
      setInvPhone('');
      setInvCode('');
      setToast({
        message: bn
          ? 'অনুরোধ পাঠানো হয়েছে। রোগী অনুমোদন করলেই এখানে দেখাবে।'
          : 'Request sent. The patient will appear once approved.',
        tone: 'safe',
      });
      void loadLinks();
    } catch (err) {
      setInviteError(
        err instanceof ApiError
          ? bn
            ? err.messageBn
            : err.messageEn
          : bn
            ? 'ইনভাইট কোড যুক্ত করা যায়নি'
            : 'Could not redeem invite code',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const softCard = 'border border-[var(--border)] bg-[var(--card)]';

  return (
    <div className="space-y-6">
      {/* Calm, airy hero header with inline live clock & balanced action bar */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-5 py-6 sm:px-8 sm:py-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
              {bn ? 'পরিবারের ওষুধ ও যত্ন' : 'Family Care Dashboard'}
            </h1>
            <p className="max-w-xl text-sm font-medium text-[var(--muted)] sm:text-[15px]">
              {bn
                ? 'সংযুক্ত সবার আজকের অবস্থা, রিফিল ও সাশ্রয় এক নজরে।'
                : "Today's status, refills, and savings for everyone in one calm view."}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-sm font-semibold text-[var(--primary)] tabular-nums">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card)] px-3 py-1">
                <Clock className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
                <span>
                  {formatDisplayDate(getLocalDateString(nowClock, caregiverTz), bn)} ·{' '}
                  {formatZoneClock(caregiverTz, lang, nowClock, false)}
                </span>
              </span>
              {showSecondClock && activeLink && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card)] px-3 py-1 text-[var(--muted)]">
                  <span>
                    {bn ? activeLink.patient.name.replace(/\s*\(ডেমো\)/g, '') : activeLink.patient.name} ({friendlyZone(activeLink.patient.timezone, bn)}):{' '}
                    {formatZoneClock(activeLink.patient.timezone, lang, nowClock)}
                  </span>
                </span>
              )}
            </div>
          </div>

          {!loading && links.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void handleManualRefresh()}
                aria-label={bn ? 'ড্যাশবোর্ড রিফ্রেশ' : 'Refresh dashboard'}
                title={bn ? 'রিফ্রেশ' : 'Refresh'}
                className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] transition-colors duration-150 hover:border-[var(--accent)] hover:text-[var(--safe)] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setInviteError(null);
                  setShowInviteModal(true);
                }}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
              >
                <KeyRound className="h-4 w-4" strokeWidth={2} />
                <span>{bn ? 'ইনভাইট কোড' : 'Invite code'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setShowCreateModal(true);
                }}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-bold text-white transition-colors duration-150 hover:bg-[var(--primary)]"
              >
                <UserPlus className="h-4 w-4" strokeWidth={2} />
                <span>{bn ? 'রোগী যোগ করুন' : 'Add patient'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Clean white KPI cards with soft icon chips & single clear numbers */}
        {!loading && !error && links.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setPatientFilter('all');
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'all'}
              className={`flex min-h-[82px] cursor-pointer items-center gap-3.5 rounded-2xl border bg-[var(--card)] px-4 py-3.5 text-left transition-colors duration-150 ${
                patientFilter === 'all'
                  ? 'border-2 border-[var(--primary)]'
                  : 'border-[var(--border)] hover:border-[var(--primary)]/50'
              }`}
            >
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--tint-indigo)] text-[var(--primary)]">
                <Users className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--muted)]">
                  {bn ? 'সংযুক্ত রোগী' : 'Patients'}
                </p>
                <p className="text-2xl leading-tight font-bold text-[var(--ink)] tabular-nums">
                  {fmtNum(links.length, bn)}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setPatientFilter('taken');
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'taken'}
              className={`flex min-h-[82px] cursor-pointer items-center gap-3.5 rounded-2xl border bg-[var(--card)] px-4 py-3.5 text-left transition-colors duration-150 ${
                patientFilter === 'taken'
                  ? 'border-2 border-[var(--accent)]'
                  : 'border-[var(--border)] hover:border-[var(--accent)]/50'
              }`}
            >
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--tint-emerald)] text-[var(--safe)]">
                <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--muted)]">
                  {bn ? 'আজ নেওয়া ডোজ' : 'Taken today'}
                </p>
                <p className="text-2xl leading-tight font-bold text-[var(--ink)] tabular-nums">
                  {fmtNum(totalTaken, bn)}
                  <span className="text-sm font-semibold text-[var(--muted)]">
                    {' '}
                    / {fmtNum(totalToday, bn)}
                  </span>
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setPatientFilter('attention');
                const firstNeeds =
                  links.find((l) => (todayByPatient[l.patient.id]?.summary.missed ?? 0) > 0) ??
                  links.find((l) => (todayByPatient[l.patient.id]?.summary.pending ?? 0) > 0);
                if (firstNeeds) {
                  setExpandedDosePatientId(firstNeeds.patient.id);
                  setSelectedPatientId(firstNeeds.patient.id);
                }
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'attention'}
              className={`flex min-h-[82px] cursor-pointer items-center gap-3.5 rounded-2xl border bg-[var(--card)] px-4 py-3.5 text-left transition-colors duration-150 ${
                patientFilter === 'attention'
                  ? totalMissed > 0
                    ? 'border-2 border-[var(--danger)]'
                    : 'border-2 border-[var(--warn)]'
                  : 'border-[var(--border)] hover:border-[var(--danger)]/40'
              }`}
            >
              <span
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  totalMissed > 0
                    ? 'bg-[var(--tint-rose)] text-[var(--danger)]'
                    : 'bg-[var(--tint-amber)] text-[var(--warn)]'
                }`}
              >
                <AlertTriangle className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--muted)]">
                  {totalMissed > 0
                    ? bn
                      ? 'মিসড ডোজ'
                      : 'Missed'
                    : bn
                      ? 'বাকি ডোজ'
                      : 'Due today'}
                </p>
                <p
                  className={`text-2xl leading-tight font-bold tabular-nums ${
                    totalMissed > 0 ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {fmtNum(totalMissed > 0 ? totalMissed : totalPending, bn)}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setPatientFilter('refills');
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'refills'}
              className={`flex min-h-[82px] cursor-pointer items-center gap-3.5 rounded-2xl border bg-[var(--card)] px-4 py-3.5 text-left transition-colors duration-150 ${
                patientFilter === 'refills'
                  ? 'border-2 border-[var(--jewel-teal)]'
                  : 'border-[var(--border)] hover:border-[var(--jewel-teal)]/50'
              }`}
            >
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--tint-teal)] text-[var(--jewel-teal)]">
                <Package className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--muted)]">
                  {bn ? 'রিফিল বাকি' : 'Refills due'}
                </p>
                <p className="text-2xl leading-tight font-bold text-[var(--ink)] tabular-nums">
                  {fmtNum(totalRefillsAll, bn)}
                </p>
              </div>
            </button>
          </div>
        )}
      </section>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-3xl" />
          <Skeleton className="h-24 w-full rounded-3xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadLinks()} />
      ) : links.length === 0 ? (
        <div className="space-y-8">
          <section className={`overflow-hidden rounded-3xl ${softCard}`}>
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="flex flex-col justify-between gap-6 p-7 sm:p-8 md:col-span-7">
                <div className="space-y-3">
                  <span className="inline-flex rounded-full bg-[var(--tint-emerald)] px-3 py-1 text-sm font-semibold text-[var(--accent)]">
                    {bn ? 'নতুন রোগী' : 'New patient'}
                  </span>
                  <h2 className="text-[22px] leading-snug font-bold text-[var(--ink)] sm:text-[26px]">
                    {bn ? 'পরিবারের সদস্যের অ্যাকাউন্ট তৈরি করুন' : 'Create a family member profile'}
                  </h2>
                  <p className="max-w-lg text-[15px] leading-relaxed text-[var(--muted)]">
                    {bn
                      ? 'বাবা-মায়ের আলাদা ফোন বা অ্যাকাউন্ট না থাকলে আপনিই তাদের প্রোফাইল খুলে ওষুধের সময়, ডোজ ও স্টক পরিচালনা করতে পারবেন।'
                      : 'If a parent does not have an account yet, set up their profile yourself to manage schedules, doses, and stock.'}
                  </p>
                </div>

                <div>
                  <Button
                    variant="accent"
                    className="min-h-[48px] rounded-full px-6 text-[15px]"
                    onClick={() => {
                      setCreateError(null);
                      setShowCreateModal(true);
                    }}
                  >
                    <UserPlus className="h-4 w-4" strokeWidth={1.75} />
                    <span>{bn ? 'নতুন রোগী যোগ করুন' : 'Add new patient'}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-6 bg-[var(--tint-emerald)]/55 p-7 sm:p-8 md:col-span-5">
                <div className="space-y-3">
                  <span className="inline-flex rounded-full bg-[var(--card)] px-3 py-1 text-sm font-semibold text-[var(--primary)]">
                    {bn ? 'বিদ্যমান অ্যাকাউন্ট' : 'Existing account'}
                  </span>
                  <h3 className="text-[19px] leading-snug font-bold text-[var(--ink)]">
                    {bn ? 'ইনভাইট কোড দিয়ে যুক্ত হোন' : 'Link with an invite code'}
                  </h3>
                  <p className="text-[15px] leading-relaxed text-[var(--muted)]">
                    {bn
                      ? 'রোগীর সেটিংস পেজ থেকে নেওয়া ৬ সংখ্যার কোড ও মোবাইল নম্বর দিয়ে যুক্ত হওয়ার অনুরোধ পাঠান।'
                      : 'Enter the 6-digit code from the patient Settings page and their phone number to send a request.'}
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setInviteError(null);
                      setShowInviteModal(true);
                    }}
                    className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-[var(--card)] px-6 text-[15px] font-semibold text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--primary)] hover:text-white"
                  >
                    <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                    <span>{bn ? 'ইনভাইট কোড বসান' : 'Enter invite code'}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {pendingLinks.length > 0 && (
            <section className={`rounded-3xl p-6 ${softCard}`}>
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--warn)]">
                <span className="h-2 w-2 rounded-full bg-[var(--warn)]" aria-hidden="true" />
                <span>
                  {bn
                    ? `অনুমোদনের অপেক্ষায় (${fmtNum(pendingLinks.length, bn)})`
                    : `Pending approval (${pendingLinks.length})`}
                </span>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {pendingLinks.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm first:pt-1 last:pb-0"
                  >
                    <span className="font-semibold text-[var(--ink)]">
                      {pl.patient.name}{' '}
                      <span className="text-[var(--muted)] tabular-nums">({pl.patient.phone})</span>
                    </span>
                    <span className="text-[var(--muted)]">
                      {bn
                        ? 'রোগী অনুমোদন করলে ড্যাশবোর্ডে দেখাবে'
                        : 'Appears once approved by the patient'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                num: bn ? '০১' : '01',
                bg: 'bg-[var(--jewel-indigo)]',
                title: bn ? 'রোগী যুক্ত করুন' : 'Connect patient',
                desc: bn
                  ? 'নতুন প্রোফাইল খুলুন অথবা ৬ সংখ্যার ইনভাইট কোড বসান'
                  : 'Create a profile or submit a 6-digit invite code',
              },
              {
                num: bn ? '০২' : '02',
                bg: 'bg-[var(--jewel-teal)]',
                title: bn ? 'ওষুধ ও সময় সেট করুন' : 'Set schedules and stock',
                desc: bn
                  ? 'প্রেসক্রিপশন দেখে ডোজের সময় ও বর্তমান সংখ্যা রাখুন'
                  : 'Record dose times and current stock from the prescription',
              },
              {
                num: bn ? '০৩' : '03',
                bg: 'bg-[var(--jewel-emerald)]',
                title: bn ? 'প্রতিদিন নজর রাখুন' : 'Track daily care',
                desc: bn
                  ? 'সব রোগীর আজকের ডোজ, মিসড অ্যালার্ট ও রিফিল একসাথে দেখুন'
                  : 'Monitor missed doses, 7-day refills, and savings in one view',
              },
            ].map((step) => (
              <div key={step.num} className={`space-y-2.5 rounded-2xl p-5 ${softCard}`}>
                <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl font-mono text-sm font-bold text-white tabular-nums ${step.bg}`}>
                  {step.num}
                </span>
                <p className="text-base font-bold text-[var(--ink)]">{step.title}</p>
                <p className="text-sm leading-relaxed text-[var(--muted)]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {pendingLinks.length > 0 && (
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--tint-amber)] px-5 py-3 text-sm font-medium text-[var(--warn)]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--warn)]" aria-hidden="true" />
              <span>
                {bn
                  ? `${fmtNum(pendingLinks.length, bn)}টি ইনভাইট অনুরোধ রোগীর অনুমোদনের অপেক্ষায় আছে`
                  : `${pendingLinks.length} invite request(s) awaiting patient approval`}
              </span>
            </div>
          )}

          {/* Slim urgent missed-dose notice ONLY when missed > 0 */}
          {totalMissed > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-5 py-3 text-sm text-[var(--danger)]">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>
                  {bn
                    ? `আজ ${fmtNum(totalMissed, true)}টি মিসড ডোজ বাকি আছে।`
                    : `${totalMissed} missed dose(s) need attention today.`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPatientFilter('attention');
                  const target = links.find(
                    (l) => (todayByPatient[l.patient.id]?.summary.missed ?? 0) > 0,
                  );
                  if (target) {
                    setSelectedPatientId(target.patient.id);
                    setExpandedDosePatientId(target.patient.id);
                  }
                  scrollToSection('patients-section');
                }}
                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--card)] px-4 text-sm font-bold text-[var(--danger)] transition-colors hover:bg-[var(--danger)] hover:text-white"
              >
                <span>{bn ? 'এখনই দেখুন' : 'Review'}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          )}

          {/* Clean 2-column family patient cards */}
          <section id="patients-section" className="scroll-mt-20 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[19px] font-bold text-[var(--ink)] tabular-nums">
                  {patientFilter === 'taken'
                    ? bn
                      ? `আজ ওষুধ নিয়েছেন (${fmtNum(visibleLinks.length, bn)})`
                      : `Taken today (${visibleLinks.length})`
                    : patientFilter === 'attention'
                      ? bn
                        ? `মনোযোগ প্রয়োজন (${fmtNum(visibleLinks.length, bn)})`
                        : `Needs attention (${visibleLinks.length})`
                      : patientFilter === 'refills'
                        ? bn
                          ? `রিফিল বাকি (${fmtNum(visibleLinks.length, bn)})`
                          : `Refills due (${visibleLinks.length})`
                        : bn
                          ? `পরিবারের সদস্য (${fmtNum(visibleLinks.length, bn)})`
                          : `Family members (${visibleLinks.length})`}
                </h2>
                {patientFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setPatientFilter('all')}
                    className="cursor-pointer rounded-full bg-[var(--tint-indigo)] px-3 py-1 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
                  >
                    {bn ? 'সব দেখুন' : 'Show all'}
                  </button>
                )}
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {totalRefillsAll > 0 && (
                  <Button
                    variant="secondary"
                    className="min-h-[48px] rounded-full px-4 text-sm"
                    onClick={handleCopyAllRefills}
                  >
                    <Copy className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                    <span>{bn ? 'রিফিল তালিকা কপি' : 'Copy refills'}</span>
                  </Button>
                )}
                {links.length >= 2 && (
                  <SmartSearchInput
                    value={patientSearch}
                    onChange={setPatientSearch}
                    suggestions={links.map((l) => ({
                      id: l.id,
                      label: bn ? l.patient.name.replace(/\s*\(ডেমো\)/g, '') : l.patient.name,
                      sublabel: l.patient.phone,
                      value: bn ? l.patient.name.replace(/\s*\(ডেমো\)/g, '') : l.patient.name,
                      searchFields: [l.patient.name, l.patient.phone],
                    }))}
                    placeholder={bn ? 'রোগী খুঁজুন' : 'Search patient'}
                    ariaLabel={bn ? 'রোগী খুঁজুন' : 'Search patient'}
                    bn={bn}
                    className="w-full sm:w-56"
                  />
                )}
              </div>
            </div>

            {visibleLinks.length === 0 ? (
              <div className={`space-y-3 rounded-3xl px-6 py-10 text-center ${softCard}`}>
                <p className="text-sm text-[var(--muted)]">
                  {bn
                    ? 'এই ফিল্টারে কোনো রোগী পাওয়া যায়নি।'
                    : 'No patients match this filter.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPatientFilter('all');
                    setPatientSearch('');
                  }}
                  className="min-h-[48px] cursor-pointer rounded-full bg-[var(--tint-indigo)] px-5 py-2 text-sm font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-white"
                >
                  {bn ? 'সব রোগী দেখুন' : 'Show all patients'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {visibleLinks.map((link, idx) => {
                  const isSelected = link.patient.id === selectedPatientId;
                  const isFailed = failedPatientIds.includes(link.patient.id);
                  const snap = todayByPatient[link.patient.id];
                  const refillCount = refillsByPatient[link.patient.id]?.length ?? 0;
                  const total = snap?.summary.total ?? 0;
                  const taken = snap?.summary.taken ?? 0;
                  const missed = snap?.summary.missed ?? 0;
                  const pct = total > 0 ? Math.min(100, Math.round((taken / total) * 100)) : 0;
                  const actionableDoses = (snap?.doses ?? []).filter(
                    (d) => d.status === 'missed' || d.status === 'pending',
                  );
                  const canLogDose = link.permission === 'PRIMARY' || link.permission === 'ATTENDANT';
                  const isExpanded = expandedDosePatientId === link.patient.id;
                  const hasNonDoseRedAlert =
                    missed === 0 &&
                    allAlerts.some(
                      (a) =>
                        a.patient_id === link.patient.id &&
                        a.severity === 'RED' &&
                        !(a.type ?? '').startsWith('MISSED'),
                    );
                  const avatarBg =
                    missed > 0
                      ? 'bg-[var(--jewel-rose)]'
                      : AVATAR_BG_CLASSES[idx % AVATAR_BG_CLASSES.length];
                  const cleanName = bn
                    ? link.patient.name.replace(/\s*\(ডেমো\)/g, '')
                    : link.patient.name;
                  const initial = (cleanName?.trim()?.[0] ?? '?').toUpperCase();
                  const diffZone = link.patient.timezone !== caregiverTz;
                  const nextDose = getNextDose(snap?.doses);

                  const statusPill = isFailed
                    ? null
                    : missed > 0
                      ? {
                          label: bn ? `${fmtNum(missed, true)} মিসড` : `${missed} missed`,
                          cls: 'bg-[var(--tint-rose)] text-[var(--danger)]',
                        }
                      : hasNonDoseRedAlert
                        ? {
                            label: bn ? 'সতর্কতা' : 'Alert',
                            cls: 'bg-[var(--tint-amber)] text-[var(--warn)]',
                          }
                        : total > 0 && taken === total
                          ? {
                              label: bn ? 'সম্পন্ন' : 'Done',
                              cls: 'bg-[var(--tint-emerald)] text-[var(--safe)]',
                            }
                          : refillCount > 0
                            ? {
                                label: bn ? `রিফিল ${fmtNum(refillCount, true)}` : `${refillCount} refill`,
                                cls: 'bg-[var(--tint-amber)] text-[var(--warn)]',
                              }
                            : null;

                  return (
                    <article
                      key={link.id}
                      className={`flex flex-col justify-between gap-4 rounded-3xl bg-[var(--card)] p-5 transition-colors duration-150 ${
                        isSelected
                          ? 'border-2 border-[var(--accent)]'
                          : 'border border-[var(--border)] hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedPatientId(link.patient.id)}
                        className="flex w-full cursor-pointer items-start justify-between gap-3 text-left"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span
                            className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white ${avatarBg}`}
                            aria-hidden="true"
                          >
                            {initial}
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-[18px] font-bold text-[var(--ink)]">
                              {cleanName}
                            </h3>
                            <p className="truncate text-sm font-medium text-[var(--muted)] tabular-nums">
                              {link.relation ? `${formatRelation(link.relation, bn)} · ` : ''}
                              {link.patient.phone}
                              {diffZone
                                ? ` · ${formatZoneClock(link.patient.timezone, lang, nowClock)}`
                                : ''}
                            </p>
                          </div>
                        </div>
                        {statusPill && (
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${statusPill.cls}`}
                          >
                            {statusPill.label}
                          </span>
                        )}
                      </button>

                      {/* Honest daily progress (quiet text when no doses today) */}
                      <div className="space-y-1.5">
                        {isFailed ? (
                          <button
                            type="button"
                            onClick={() => void loadAllOverview(links)}
                            className="cursor-pointer text-sm font-semibold text-[var(--danger)] underline underline-offset-2"
                          >
                            {bn ? 'তথ্য লোড হয়নি · আবার চেষ্টা' : 'Failed to load · Retry'}
                          </button>
                        ) : total === 0 ? (
                          <p className="text-sm font-medium text-[var(--muted)]">
                            {bn ? 'আজ কোনো নির্ধারিত ডোজ নেই' : 'No doses scheduled today'}
                          </p>
                        ) : (
                          <>
                            <div className="flex items-center gap-3">
                              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--canvas)]">
                                <div
                                  className={`h-full rounded-full transition-[width] duration-300 ${
                                    missed > 0 ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="shrink-0 text-sm font-bold text-[var(--ink)] tabular-nums">
                                {fmtNum(taken, bn)} / {fmtNum(total, bn)}{' '}
                                <span className="font-medium text-[var(--muted)]">
                                  {bn ? 'ডোজ' : 'doses'}
                                </span>
                              </span>
                            </div>
                            {nextDose && (
                              <p
                                className={`text-sm font-medium tabular-nums ${
                                  nextDose.status === 'missed'
                                    ? 'text-[var(--danger)]'
                                    : 'text-[var(--muted)]'
                                }`}
                              >
                                {nextDose.status === 'missed'
                                  ? bn
                                    ? 'মিসড: '
                                    : 'Missed: '
                                  : bn
                                    ? 'পরবর্তী: '
                                    : 'Next: '}
                                {brandLabel(nextDose.schedule.nameBn, nextDose.schedule.nameEn, bn)} ·{' '}
                                {formatSlotTime(nextDose.slotKey, nextDose.scheduledAt, lang)}
                              </p>
                            )}
                          </>
                        )}
                      </div>

                      {/* Clean card footer actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={`tel:${link.patient.phone}`}
                          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-[var(--tint-emerald)] px-4 text-sm font-semibold text-[var(--safe)] transition-colors duration-150 hover:bg-[var(--accent)] hover:text-white"
                        >
                          <Phone className="h-4 w-4" strokeWidth={2} />
                          <span>{bn ? 'কল' : 'Call'}</span>
                        </a>
                        {canLogDose && actionableDoses.length > 0 && (
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedDosePatientId(isExpanded ? null : link.patient.id)
                            }
                            className={`inline-flex min-h-[48px] cursor-pointer items-center gap-1 rounded-full px-4 text-sm font-semibold transition-colors ${
                              missed > 0
                                ? 'bg-[var(--tint-rose)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white'
                                : 'bg-[var(--tint-indigo)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white'
                            }`}
                          >
                            <span>
                              {missed > 0
                                ? bn
                                  ? 'ডোজ আপডেট'
                                  : 'Update'
                                : bn
                                  ? 'ডোজ তালিকা'
                                  : 'Doses'}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" strokeWidth={2} />
                            ) : (
                              <ChevronDown className="h-4 w-4" strokeWidth={2} />
                            )}
                          </button>
                        )}
                        <Link
                          href={`/caregiver/patients/${link.patient.id}`}
                          className={`ml-auto inline-flex min-h-[48px] items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors duration-150 ${
                            isSelected
                              ? 'bg-[var(--accent)] text-white hover:bg-[var(--primary)]'
                              : 'border border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white'
                          }`}
                        >
                          <span>{bn ? 'বিস্তারিত' : 'Open'}</span>
                          <ArrowRight className="h-4 w-4" strokeWidth={2} />
                        </Link>
                      </div>

                      {/* Inline quick dose log panel inside card */}
                      {isExpanded && canLogDose && actionableDoses.length > 0 && (
                        <div className="space-y-2 border-t border-[var(--border)] pt-3">
                          {actionableDoses.map((d) => {
                            const isMissed = d.status === 'missed';
                            const busy = busyDoseId === d.id;
                            return (
                              <div
                                key={d.id}
                                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-[var(--navbar)] px-3.5 py-2.5 text-sm"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-[var(--ink)]">
                                    {brandLabel(d.schedule.nameBn, d.schedule.nameEn, bn)}
                                  </p>
                                  <p className="text-xs font-medium text-[var(--muted)] tabular-nums">
                                    {formatSlotTime(d.slotKey, d.scheduledAt, lang)} ·{' '}
                                    {fmtNum(d.schedule.dosageQty, bn)}{' '}
                                    {fmtUnit(d.schedule.dosageUnit, bn)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleQuickDoseUpdate(
                                      d,
                                      isMissed ? 'taken_late' : 'taken',
                                    )
                                  }
                                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-full bg-[var(--accent)] px-4 text-xs font-bold text-white transition-colors hover:bg-[var(--primary)] disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
                                  <span>
                                    {busy
                                      ? bn
                                        ? 'হচ্ছে...'
                                        : 'Saving...'
                                      : bn
                                        ? 'খেয়েছেন'
                                        : 'Taken'}
                                  </span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* All-patient alerts inbox preview */}
          {allAlerts.length > 0 && (
            <section id="alerts-section" className={`scroll-mt-20 overflow-hidden rounded-3xl ${softCard}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-6 py-4">
                <h2 className="flex items-center gap-2.5 text-[17px] font-bold text-[var(--ink)]">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-white ${
                      hasRedAlert ? 'bg-[var(--jewel-rose)]' : 'bg-[var(--jewel-amber)]'
                    }`}
                  >
                    <Bell className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span>
                    {bn
                      ? `জরুরি ও সক্রিয় অ্যালার্ট (${fmtNum(allAlerts.length, bn)})`
                      : `Active alerts (${allAlerts.length})`}
                  </span>
                </h2>
                <Link
                  href="/notifications"
                  className="inline-flex min-h-[48px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--primary)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white"
                >
                  {bn ? 'সব অ্যালার্ট' : 'View all'}
                </Link>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {allAlerts.slice(0, 5).map((a) => {
                  const patientLink = links.find((l) => l.patient.id === a.patient_id);
                  const isRed = a.severity === 'RED';
                  const isInfo = a.severity === 'INFO';
                  const alertIconBg = isRed
                    ? 'bg-[var(--jewel-rose)]'
                    : isInfo
                      ? 'bg-[var(--jewel-teal)]'
                      : 'bg-[var(--jewel-amber)]';
                  const alertPillClass = isRed
                    ? 'bg-[var(--tint-rose)] text-[var(--danger)]'
                    : isInfo
                      ? 'bg-[var(--tint-indigo)] text-[var(--primary)]'
                      : 'bg-[var(--tint-amber)] text-[var(--warn)]';
                  const alertPillLabel = isRed
                    ? bn
                      ? 'জরুরি'
                      : 'Urgent'
                    : isInfo
                      ? bn
                        ? 'তথ্য'
                        : 'Info'
                      : bn
                        ? 'সতর্কতা'
                        : 'Warning';

                  return (
                    <div
                      key={a.id}
                      className="flex flex-col gap-3 px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3 sm:flex-1">
                        <span
                          className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${alertIconBg}`}
                          aria-hidden="true"
                        >
                          {isInfo ? (
                            <Info className="h-4 w-4" strokeWidth={2} />
                          ) : (
                            <AlertTriangle className="h-4 w-4" strokeWidth={2} />
                          )}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-[var(--ink)]">
                              {patientNameMap.get(a.patient_id) ? (
                                <span className="font-medium text-[var(--muted)]">
                                  {patientNameMap.get(a.patient_id)} ·{' '}
                                </span>
                              ) : null}
                              {cleanAlertTitle(bn ? a.title_bn : a.title_en)}
                            </p>
                            <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${alertPillClass}`}>
                              {alertPillLabel}
                            </span>
                          </div>
                          <p className="leading-relaxed text-[var(--muted)]">
                            {bn ? a.message_bn : a.message_en}
                          </p>
                          <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                            {formatAlertWhen(a.created_at, lang)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-12 sm:pl-0">
                        {isRed && patientLink?.patient.phone && (
                          <a
                            href={`tel:${patientLink.patient.phone}`}
                            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-[var(--tint-emerald)] px-4 text-sm font-semibold text-[var(--safe)] transition-colors hover:bg-[var(--accent)] hover:text-white"
                          >
                            <Phone className="h-4 w-4" strokeWidth={2} />
                            <span>{bn ? 'কল' : 'Call'}</span>
                          </a>
                        )}
                        <Button
                          variant="secondary"
                          className="min-h-[48px] rounded-full px-4 text-sm"
                          disabled={busyAlertId === a.id}
                          onClick={() => void handleAcknowledgeAlert(a)}
                        >
                          <Check className="h-4 w-4 text-[var(--safe)]" strokeWidth={2} />
                          <span>{bn ? 'দেখেছি' : 'Mark read'}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Quick patient switcher bar right above focused Refill & Savings sections */}
          {links.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2 px-1">
              <span className="text-sm font-semibold text-[var(--muted)]">
                {bn ? 'রিফিল ও সাশ্রয় দেখছেন:' : 'Viewing refills & savings for:'}
              </span>
              {links.map((l) => {
                const isActive = l.patient.id === selectedPatientId;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSelectedPatientId(l.patient.id)}
                    aria-pressed={isActive}
                    className={`min-h-[48px] cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                    }`}
                  >
                    {l.patient.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Asymmetric 12-col ledger for the focused patient */}
          {detailLoading ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Skeleton className="h-52 w-full rounded-xl lg:col-span-7" />
              <Skeleton className="h-52 w-full rounded-xl lg:col-span-5" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Refill List (7 cols) */}
              <section id="refill-section" className={`scroll-mt-20 space-y-4 rounded-3xl p-6 lg:col-span-7 ${softCard}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--jewel-amber)] text-white">
                      <Package className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div>
                      <h2 className="text-[17px] font-bold text-[var(--ink)]">
                        {activeLink
                          ? `${activeLink.patient.name} — ${t(lang, 'refillTitle')}`
                          : t(lang, 'refillTitle')}
                      </h2>
                      {activeRefills.some((r) => r.estimated_cost_bdt !== null) && (
                        <p className="text-sm font-semibold text-[var(--warn)] tabular-nums">
                          {bn ? 'আনুমানিক মোট খরচ:' : 'Est. total:'}{' '}
                          {fmtBdt(
                            activeRefills.reduce((sum, r) => sum + (r.estimated_cost_bdt ?? 0), 0),
                            bn,
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                  {activeRefills.length > 0 && (
                    <Button
                      variant="secondary"
                      className="min-h-[48px] rounded-full px-4 text-sm"
                      onClick={() => void handleCopyRefillList()}
                    >
                      <Copy className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                      <span>{bn ? 'তালিকা কপি' : 'Copy list'}</span>
                    </Button>
                  )}
                </div>

                {activeRefills.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[var(--muted)]">
                    {t(lang, 'noRefillNeeded')}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {activeRefills.map((item) => {
                      const suggested = Math.max(1, item.suggested_buy_qty);
                      const chipValues = Array.from(new Set([suggested, 10, 20, 30])).sort(
                        (a, b) => a - b,
                      );
                      const currentDraft = restockDrafts[item.schedule_id] ?? String(suggested);
                      return (
                        <div key={item.schedule_id} className="space-y-3 py-4 first:pt-1 last:pb-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="break-words text-base font-bold text-[var(--ink)]">
                                {brandLabel(item.medicine_name_bn, item.medicine_name_en, bn)}
                              </p>
                              <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                                {fmtNum(item.stock_count, bn)} {fmtUnit(item.dosage_unit, bn)} ·{' '}
                                {fmtDecimal(item.remaining_days, bn, 1)} {t(lang, 'daysLeftLabel')}
                              </p>
                            </div>
                            {item.estimated_cost_bdt !== null && (
                              <span className="rounded-full bg-[var(--tint-amber)] px-3 py-1 text-sm font-bold text-[var(--warn)] tabular-nums">
                                ~{fmtBdt(item.estimated_cost_bdt, bn)}
                              </span>
                            )}
                          </div>

                          {canWriteSchedule && (
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                {chipValues.map((qty) => {
                                  const isActiveChip = currentDraft === String(qty);
                                  const isSuggested = qty === suggested;
                                  return (
                                    <button
                                      key={qty}
                                      type="button"
                                      aria-pressed={isActiveChip}
                                      onClick={() =>
                                        setRestockDrafts((prev) => ({
                                          ...prev,
                                          [item.schedule_id]: String(qty),
                                        }))
                                      }
                                      className={`min-h-[48px] cursor-pointer rounded-full border px-4 text-sm font-bold transition-colors ${
                                        isActiveChip
                                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                          : 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)] hover:bg-[var(--accent)] hover:text-white'
                                      }`}
                                    >
                                      +{fmtNum(qty, bn)}
                                      {isSuggested ? (bn ? ' (প্রস্তাবিত)' : ' (rec.)') : ''}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                                <div className="min-w-0 flex-1">
                                  <Input
                                    id={`restock-${item.schedule_id}`}
                                    type="number"
                                    min={1}
                                    label={t(lang, 'addStockPrompt')}
                                    value={currentDraft}
                                    onChange={(e) =>
                                      setRestockDrafts((prev) => ({
                                        ...prev,
                                        [item.schedule_id]: e.target.value,
                                      }))
                                    }
                                  />
                                </div>
                                <Button
                                  variant="accent"
                                  className="min-h-[48px] rounded-full px-5"
                                  disabled={busyRestockId === item.schedule_id}
                                  onClick={() => void handleRestock(item)}
                                >
                                  <RefreshCw className="h-4 w-4" strokeWidth={2} />
                                  <span>{t(lang, 'restockBtn')}</span>
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {activeRefills.some((r) => r.estimated_cost_bdt !== null) && (
                      <p className="pt-3 text-sm text-[var(--muted)]">
                        {t(lang, 'disclaimerPriceDemo')}
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Savings Summary (5 cols) */}
              <section className={`space-y-4 rounded-3xl p-6 lg:col-span-5 ${softCard}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--jewel-emerald)] text-white">
                      <Pill className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <h2 className="text-[17px] font-bold text-[var(--ink)]">
                      {activeLink
                        ? `${activeLink.patient.name} — ${t(lang, 'savingsTitle')}`
                        : t(lang, 'savingsTitle')}
                    </h2>
                  </div>
                  <p className="text-xl font-bold text-[var(--safe)] tabular-nums">
                    {fmtBdt(savings?.total_monthly_savings_bdt ?? 0, bn)}
                    <span className="text-sm font-medium text-[var(--muted)]">
                      {t(lang, 'perMonth')}
                    </span>
                  </p>
                </div>

                {savings?.excluded_nti.map((nti) => (
                  <div
                    key={nti.schedule_id}
                    className="flex items-start gap-2 rounded-2xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] px-4 py-3 text-sm text-[var(--warn)]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                    <span>
                      <strong className="font-bold">
                        {brandLabel(nti.name_bn, nti.name_en, bn)}:
                      </strong>{' '}
                      {bn ? nti.warning_bn : nti.warning_en}
                    </span>
                  </div>
                ))}

                {!savings || savings.items.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[var(--muted)]">
                    {t(lang, 'noSavingsMsg')}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {savings.items.map((item) => (
                      <div key={item.schedule_id} className="space-y-2 py-4 first:pt-1 last:pb-1">
                        <p className="text-base font-bold text-[var(--ink)]">
                          {brandLabel(item.current_brand.name_bn, item.current_brand.name_en, bn)} →{' '}
                          {brandLabel(
                            item.suggested_brand.name_bn,
                            item.suggested_brand.name_en,
                            bn,
                          )}
                        </p>
                        <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                          {fmtBdt(item.current_brand.unit_price, bn, 2)} →{' '}
                          {fmtBdt(item.suggested_brand.unit_price, bn, 2)} ·{' '}
                          <span className="font-bold text-[var(--safe)]">
                            {fmtBdt(item.monthly_savings_bdt, bn)}
                            {t(lang, 'perMonth')}
                          </span>
                        </p>
                          {canWriteSchedule && (
                            <Button
                              variant="secondary"
                              className="min-h-[48px] rounded-full px-4 text-sm"
                              onClick={() => {
                                setSwitchTarget(item);
                                setNewStock('0');
                                setConfirmed(false);
                              }}
                            >
                              <Repeat2 className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                              <span>{t(lang, 'switchBrandBtn')}</span>
                            </Button>
                          )}
                        </div>
                      ))}
                      <p className="pt-3 text-sm text-[var(--muted)]">
                        {t(lang, 'disclaimerPriceDemo')}
                      </p>
                    </div>
                  )}
                </section>
            </div>
          )}

          {/* Colorful quick-action buttons matching Patient Today */}
          <section className="space-y-4 pt-2">
            <h2 className="px-1 text-base font-bold text-[var(--muted)]">
              {bn ? 'অন্যান্য দরকারি কাজ' : 'More options'}
            </h2>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {activeLink ? (
                <Link
                  href={`/caregiver/patients/${activeLink.patient.id}`}
                  className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-indigo)] px-4 py-3 text-center text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5"
                >
                  <UserCheck className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                  <span>{bn ? 'রোগীর বিস্তারিত' : 'Patient Details'}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCreateError(null);
                    setShowCreateModal(true);
                  }}
                  className="flex min-h-[68px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-indigo)] px-4 py-3 text-center text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5"
                >
                  <UserPlus className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                  <span>{bn ? 'নতুন রোগী যোগ' : 'Add Patient'}</span>
                </button>
              )}
              <Link
                href="/notifications"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-rose)] px-4 py-3 text-center text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5"
              >
                <Bell className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                <span>{bn ? 'অ্যালার্ট সেন্টার' : 'Alerts Center'}</span>
              </Link>
              <Link
                href="/medicines"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-emerald)] px-4 py-3 text-center text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5"
              >
                <Pill className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                <span>{bn ? 'কম দামের ওষুধ' : 'Savings'}</span>
              </Link>
              <Link
                href="/settings"
                className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-[var(--jewel-teal)] px-4 py-3 text-center text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:flex-row sm:gap-2.5"
              >
                <Settings className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                <span>{bn ? 'প্রোফাইল ও সেটিংস' : 'Settings'}</span>
              </Link>
            </div>
          </section>
        </div>
      )}

      {/* Inline Invite Code Redeem Modal */}
      <Modal
        open={showInviteModal}
        title={bn ? 'ইনভাইট কোড দিয়ে যুক্ত হোন' : 'Link with invite code'}
        onClose={() => setShowInviteModal(false)}
      >
        <form onSubmit={handleRedeemInvite} className="space-y-4">
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            {bn
              ? 'রোগীর নিজের অ্যাকাউন্ট (Settings) থেকে তৈরি করা ৬ সংখ্যার ইনভাইট কোড ও মোবাইল নম্বর দিন।'
              : 'Enter the patient phone number and 6-digit invite code from their Settings page.'}
          </p>
          {inviteError && (
            <Toast tone="danger" message={inviteError} onClose={() => setInviteError(null)} />
          )}
          <Input
            id="inv-phone"
            label={bn ? 'রোগীর মোবাইল নম্বর' : 'Patient mobile number'}
            placeholder="01712345678"
            value={invPhone}
            onChange={(e) => setInvPhone(e.target.value)}
            required
          />
          <Input
            id="inv-code"
            label={bn ? '৬ সংখ্যার ইনভাইট কোড' : '6-digit invite code'}
            inputMode="numeric"
            maxLength={6}
            placeholder="123456"
            value={invCode}
            onChange={(e) => setInvCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
          <Input
            id="inv-relation"
            label={bn ? 'সম্পর্ক' : 'Relation'}
            value={invRelation}
            onChange={(e) => setInvRelation(e.target.value)}
            required
          />
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" className="rounded-full px-5" onClick={() => setShowInviteModal(false)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="accent" className="rounded-full px-5" disabled={submitting}>
              {submitting
                ? bn
                  ? 'যাচাই হচ্ছে...'
                  : 'Submitting...'
                : bn
                  ? 'অনুরোধ পাঠান'
                  : 'Send request'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assisted-create patient modal */}
      <Modal
        open={showCreateModal}
        title={bn ? 'রোগীর অ্যাকাউন্ট তৈরি করুন' : 'Create patient account'}
        onClose={() => setShowCreateModal(false)}
      >
        <form onSubmit={handleAssistedCreate} className="space-y-4">
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            {bn
              ? 'রোগী নিজে সাইনআপ করতে না পারলে এখানে তাঁর অ্যাকাউন্ট তৈরি করুন। আপনি স্বয়ংক্রিয়ভাবে প্রধান দায়িত্বপ্রাপ্ত (PRIMARY) কেয়ারগিভার হবেন।'
              : 'Create a patient account on their behalf. You will automatically be linked as their PRIMARY caregiver.'}
          </p>
          {createError && (
            <Toast tone="danger" message={createError} onClose={() => setCreateError(null)} />
          )}
          <Input
            id="ac-name"
            label={bn ? 'রোগীর পূর্ণ নাম' : 'Patient full name'}
            placeholder={bn ? 'যেমন: আমেনা বেগম' : 'e.g. Amena Begum'}
            value={pName}
            onChange={(e) => setPName(e.target.value)}
            required
          />
          <Input
            id="ac-phone"
            label={bn ? 'মোবাইল নম্বর' : 'Mobile number'}
            placeholder="01712345678"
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
              <span className="text-sm font-medium text-[var(--ink)]">
                {bn ? 'সময় অঞ্চল' : 'Timezone'}
              </span>
              <CustomSelect
                fullWidth
                ariaLabel={bn ? 'সময় অঞ্চল' : 'Timezone'}
                value={pTimezone}
                onChange={setPTimezone}
                options={TIMEZONES.map((tz) => ({
                  value: tz,
                  label: friendlyZone(tz, bn),
                }))}
              />
            </div>
            <Input
              id="ac-blood"
              label={bn ? 'রক্তের গ্রুপ (ঐচ্ছিক)' : 'Blood group (optional)'}
              placeholder="B+"
              value={pBloodGroup}
              onChange={(e) => setPBloodGroup(e.target.value)}
            />
            <Input
              id="ac-year"
              type="number"
              min={1900}
              max={new Date().getFullYear()}
              label={bn ? 'জন্ম সাল (ঐচ্ছিক)' : 'Birth year (optional)'}
              placeholder="1960"
              value={pBirthYear}
              onChange={(e) => setPBirthYear(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" className="rounded-full px-5" onClick={() => setShowCreateModal(false)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="accent" className="rounded-full px-5" disabled={submitting}>
              {submitting
                ? bn
                  ? 'তৈরি হচ্ছে...'
                  : 'Creating...'
                : bn
                  ? 'অ্যাকাউন্ট ও PIN তৈরি করুন'
                  : 'Create & generate PIN'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* One-time temporary PIN modal */}
      <Modal
        open={Boolean(createdPinInfo)}
        title={bn ? 'রোগীর অস্থায়ী PIN (একবারই দেখাবে)' : 'Temporary PIN (shown once)'}
        onClose={() => setCreatedPinInfo(null)}
      >
        {createdPinInfo && (
          <div className="space-y-4">
            <p className="text-base text-[var(--ink)]">
              <strong className="font-semibold">{createdPinInfo.patientName}</strong>{' '}
              <span className="text-[var(--muted)] tabular-nums">({createdPinInfo.patientPhone})</span>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--navbar)] p-4">
              <span className="font-mono text-3xl font-medium tracking-widest text-[var(--primary)] tabular-nums">
                {createdPinInfo.pin}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  className="rounded-full px-5"
                  onClick={() => {
                    void copyTextSafe(createdPinInfo.pin).then((ok) => {
                      setToast({
                        message: ok
                          ? bn
                            ? 'PIN কপি হয়েছে'
                            : 'PIN copied'
                          : bn
                            ? 'কপি করা যায়নি, লিখে রাখুন'
                            : 'Could not copy, please note it down',
                        tone: ok ? 'safe' : 'danger',
                      });
                    });
                  }}
                >
                  <Copy className="h-4 w-4" strokeWidth={1.75} />
                  <span>{bn ? 'কপি' : 'Copy'}</span>
                </Button>
              </div>
            </div>
            <p className="text-sm text-[var(--muted)]">
              {bn
                ? 'এই PIN দিয়ে প্রথমবার লগইন করার পর রোগীকে অবশ্যই নতুন পাসওয়ার্ড সেট করতে হবে।'
                : 'On first login with this PIN, the patient must set a new password.'}
            </p>
            <div className="flex justify-end">
              <Button variant="primary" className="rounded-full px-6" onClick={() => setCreatedPinInfo(null)}>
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
            <div className="space-y-1 rounded-2xl bg-[var(--tint-emerald)] p-4">
              <p className="text-base text-[var(--ink)]">
                <strong className="font-semibold">
                  {brandLabel(switchTarget.current_brand.name_bn, switchTarget.current_brand.name_en, bn)}
                </strong>{' '}
                →{' '}
                <strong className="font-semibold">
                  {brandLabel(
                    switchTarget.suggested_brand.name_bn,
                    switchTarget.suggested_brand.name_en,
                    bn,
                  )}
                </strong>
              </p>
              <p className="text-sm font-semibold text-[var(--safe)] tabular-nums">
                {bn ? 'সম্ভাব্য মাসিক সাশ্রয়:' : 'Estimated monthly savings:'}{' '}
                {fmtBdt(switchTarget.monthly_savings_bdt, bn)}
                {t(lang, 'perMonth')}
              </p>
            </div>
            <Input
              id="switch-stock-count"
              type="number"
              min={0}
              label={t(lang, 'newStockLabel')}
              value={newStock}
              onChange={(e) => setNewStock(e.target.value)}
            />
            {(!Number.isFinite(Number(newStock)) || Number(newStock) < 0) && (
              <p className="text-sm font-medium text-[var(--danger)]">
                {bn ? 'স্টক সংখ্যা ০ বা তার বেশি হতে হবে।' : 'Stock count must be 0 or more.'}
              </p>
            )}
            <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0"
              />
              <span>{t(lang, 'confirmSwitchLabel')}</span>
            </label>
            <p className="text-sm text-[var(--muted)]">{t(lang, 'disclaimerCard')}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" className="rounded-full px-5" onClick={() => setSwitchTarget(null)}>
                {t(lang, 'cancelBtn')}
              </Button>
              <Button
                variant="accent"
                className="rounded-full px-5"
                disabled={
                  submitting ||
                  !confirmed ||
                  !Number.isFinite(Number(newStock)) ||
                  Number(newStock) < 0
                }
                onClick={() => void handleConfirmSwitch()}
              >
                {t(lang, 'confirmSwitchBtn')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <Modal
        open={Boolean(confirmDoseTarget)}
        title={bn ? 'ভুল করে দুইবার চাপা রোধ' : 'Double-Tap Safety Guard'}
        onClose={() => setConfirmDoseTarget(null)}
      >
        <div className="space-y-4">
          <p className="rounded-xl bg-[var(--tint-amber)] p-3.5 text-sm text-[var(--ink)]">
            {bn
              ? 'গত ২০ মিনিটের মধ্যে এই ওষুধটি ইতিমধ্যে নেওয়া হয়েছে। নিশ্চিতভাবে আবার লগ করবেন?'
              : 'This medicine was logged within the last 20 minutes. Log it anyway?'}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" className="rounded-full px-5" onClick={() => setConfirmDoseTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button
              variant="accent"
              className="rounded-full px-5"
              onClick={() => {
                if (!confirmDoseTarget) return;
                const tgt = confirmDoseTarget;
                setConfirmDoseTarget(null);
                void handleQuickDoseUpdate(tgt.dose, tgt.nextStatus, true);
              }}
            >
              {bn ? 'হ্যাঁ, নিশ্চিত' : 'Yes, confirm'}
            </Button>
          </div>
        </div>
      </Modal>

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
