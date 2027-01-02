'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  KeyRound,
  Package,
  Phone,
  RefreshCw,
  Repeat2,
  Search,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum, fmtUnit, formatMedicineName, friendlyZone } from '@/lib/patient-format';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { Modal } from '@/components/ui/modal';
import { Disclaimer } from '@/components/ui/disclaimer';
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
  severity: 'RED' | 'YELLOW' | 'INFO';
  title_bn: string;
  title_en: string;
  message_bn: string;
  message_en: string;
  resolved_at?: string | null;
  created_at: string;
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
    const id = window.setInterval(() => setNowClock(new Date()), 30_000);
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
      setAllAlerts(alertsRes.data.items.filter((a) => !a.resolved_at));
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

  const query = patientSearch.trim().toLowerCase();
  const visibleLinks = links.filter((l) => {
    if (query) {
      const hit =
        l.patient.name.toLowerCase().includes(query) ||
        l.patient.phone.includes(query) ||
        (l.relation ?? '').toLowerCase().includes(query);
      if (!hit) return false;
    }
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

  const scrollToSection = (id: string) => {
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    if (busyAlertId) return;
    setBusyAlertId(alertId);
    try {
      await apiFetch(`/api/v1/alerts/${alertId}/acknowledge`, { method: 'PATCH' });
      setAllAlerts((prev) => prev.filter((a) => a.id !== alertId));
      void refreshUnreadCount();
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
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
    if (!Number.isFinite(addCount) || addCount <= 0) return;

    setBusyRestockId(item.schedule_id);
    try {
      await apiFetch(`/api/v1/schedules/${item.schedule_id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ add_count: addCount }),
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

  const handleCopyRefillList = () => {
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
    void navigator.clipboard?.writeText(lines.join('\n'));
    setToast({
      message: bn ? 'রিফিল তালিকা কপি হয়েছে' : 'Refill list copied',
      tone: 'safe',
    });
  };

  const handleCopyAllRefills = () => {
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
    void navigator.clipboard?.writeText(sections.join('\n'));
    setToast({
      message: bn ? 'সব রোগীর রিফিল তালিকা কপি হয়েছে' : 'Combined refill list copied',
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

  const softCard = 'bg-[var(--card)] shadow-[0_8px_28px_rgba(15,23,42,0.05)]';

  return (
    <div className="space-y-6">
      {/* Airy CareHub homepage-matched hero band */}
      <section className="rounded-3xl bg-[var(--tint-indigo)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white">
                <UserCheck className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full bg-[var(--card)] px-3.5 py-1 text-sm font-semibold text-[var(--primary)]">
                {bn ? 'কেয়ারগিভার' : 'Caregiver'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card)] px-3.5 py-1 text-sm font-medium text-[var(--muted)] tabular-nums">
                <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {friendlyZone(caregiverTz, bn)} · {formatZoneClock(caregiverTz, lang, nowClock)}
                </span>
                {showSecondClock && activeLink && (
                  <span className="border-l border-[var(--border)] pl-2">
                    {friendlyZone(activeLink.patient.timezone, bn)} ·{' '}
                    {formatZoneClock(activeLink.patient.timezone, lang, nowClock)}
                  </span>
                )}
              </span>
            </div>
            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
                {bn ? 'পরিবারের ওষুধ ও যত্ন' : 'Family care dashboard'}
              </h1>
              <p className="max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
                {bn
                  ? 'সংযুক্ত সবার আজকের ডোজ, জরুরি অ্যালার্ট, রিফিল ও সাশ্রয় এক নজরে।'
                  : "All linked patients' doses today, alerts, refills, and savings in one view."}
              </p>
            </div>
          </div>

          {!loading && links.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setInviteError(null);
                  setShowInviteModal(true);
                }}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--navbar)]"
              >
                <KeyRound className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
                <span>{bn ? 'ইনভাইট কোড' : 'Invite code'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setShowCreateModal(true);
                }}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-white transition-opacity duration-150 hover:opacity-90"
              >
                <UserPlus className="h-4 w-4" strokeWidth={1.75} />
                <span>{bn ? 'রোগী যোগ করুন' : 'Add patient'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Rich clickable jewel-toned KPI tiles — each filters and scrolls to the relevant section */}
        {!loading && !error && links.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setPatientFilter('all');
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'all'}
              className={`cursor-pointer rounded-2xl bg-[var(--jewel-indigo)] px-3.5 py-3.5 text-left text-white transition-opacity duration-150 sm:px-5 sm:py-4 ${
                patientFilter === 'all'
                  ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <p className="text-sm font-medium text-white/80">
                {bn ? 'সংযুক্ত রোগী' : 'Linked patients'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(links.length, bn)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setPatientFilter('taken');
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'taken'}
              className={`cursor-pointer rounded-2xl bg-[var(--jewel-emerald)] px-3.5 py-3.5 text-left text-white transition-opacity duration-150 sm:px-5 sm:py-4 ${
                patientFilter === 'taken'
                  ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <p className="text-sm font-medium text-white/80">
                {bn ? 'আজ নেওয়া ডোজ' : 'Taken today'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(totalTaken, bn)}
                <span className="text-base font-medium text-white/75">
                  /{fmtNum(totalToday, bn)}
                </span>
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setPatientFilter('attention');
                const firstNeeds = links.find((l) => {
                  const s = todayByPatient[l.patient.id]?.summary;
                  return s && s.missed > 0;
                });
                if (firstNeeds) {
                  setExpandedDosePatientId(firstNeeds.patient.id);
                  setSelectedPatientId(firstNeeds.patient.id);
                }
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'attention'}
              className={`cursor-pointer rounded-2xl px-3.5 py-3.5 text-left text-white transition-opacity duration-150 sm:px-5 sm:py-4 ${
                totalMissed > 0 ? 'bg-[var(--jewel-rose)]' : 'bg-[var(--jewel-amber)]'
              } ${
                patientFilter === 'attention'
                  ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <p className="text-sm font-medium text-white/80">
                {bn ? 'মিসড / বাকি' : 'Missed / due'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(totalMissed, bn)}
                <span className="text-base font-medium text-white/75">
                  {' '}
                  / {fmtNum(totalPending, bn)}
                </span>
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setPatientFilter('refills');
                scrollToSection('patients-section');
              }}
              aria-pressed={patientFilter === 'refills'}
              className={`cursor-pointer rounded-2xl bg-[var(--jewel-teal)] px-3.5 py-3.5 text-left text-white transition-opacity duration-150 sm:px-5 sm:py-4 ${
                patientFilter === 'refills'
                  ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <p className="text-sm font-medium text-white/80">
                {bn ? 'রিফিল / অ্যালার্ট' : 'Refills / alerts'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(totalRefillsAll, bn)}
                <span className="text-base font-medium text-white/75">
                  {' '}
                  / {fmtNum(allAlerts.length, bn)}
                </span>
              </p>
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
                title: bn ? 'রোগী যুক্ত করুন' : 'Connect patient',
                desc: bn
                  ? 'নতুন প্রোফাইল খুলুন অথবা ৬ সংখ্যার ইনভাইট কোড বসান'
                  : 'Create a profile or submit a 6-digit invite code',
              },
              {
                num: bn ? '০২' : '02',
                title: bn ? 'ওষুধ ও সময় সেট করুন' : 'Set schedules and stock',
                desc: bn
                  ? 'প্রেসক্রিপশন দেখে ডোজের সময় ও বর্তমান সংখ্যা রাখুন'
                  : 'Record dose times and current stock from the prescription',
              },
              {
                num: bn ? '০৩' : '03',
                title: bn ? 'প্রতিদিন নজর রাখুন' : 'Track daily care',
                desc: bn
                  ? 'সব রোগীর আজকের ডোজ, মিসড অ্যালার্ট ও রিফিল একসাথে দেখুন'
                  : 'Monitor missed doses, 7-day refills, and savings in one view',
              },
            ].map((step) => (
              <div key={step.num} className={`space-y-1.5 rounded-2xl p-5 ${softCard}`}>
                <p className="font-mono text-sm font-bold text-[var(--accent)] tabular-nums">
                  {step.num}
                </p>
                <p className="text-[15px] font-bold text-[var(--ink)]">{step.title}</p>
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

          {/* Cross-patient directory inside clean white rounded-3xl sheet */}
          <section id="patients-section" className={`scroll-mt-20 overflow-hidden rounded-3xl ${softCard}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[16px] font-semibold text-[var(--ink)] tabular-nums">
                    {patientFilter === 'taken'
                      ? bn
                        ? `আজ ওষুধ নিয়েছেন (${fmtNum(visibleLinks.length, bn)})`
                        : `Doses taken today (${visibleLinks.length})`
                      : patientFilter === 'attention'
                        ? totalMissed > 0
                          ? bn
                            ? `মিসড ডোজ থাকা রোগী (${fmtNum(visibleLinks.length, bn)})`
                            : `Patients with missed doses (${visibleLinks.length})`
                          : bn
                            ? `বাকি ডোজ থাকা রোগী (${fmtNum(visibleLinks.length, bn)})`
                            : `Patients with pending doses (${visibleLinks.length})`
                        : patientFilter === 'refills'
                          ? bn
                            ? `রিফিল বা অ্যালার্ট থাকা রোগী (${fmtNum(visibleLinks.length, bn)})`
                            : `Patients with refills or alerts (${visibleLinks.length})`
                          : bn
                            ? `সব রোগীর আজকের অবস্থা (${fmtNum(visibleLinks.length, bn)})`
                            : `All patients' status today (${visibleLinks.length})`}
                  </h2>
                  {patientFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setPatientFilter('all')}
                      className="cursor-pointer rounded-full bg-[var(--navbar)] px-2.5 py-0.5 text-sm font-medium text-[var(--primary)] hover:bg-[var(--tint-indigo)]"
                    >
                      {bn ? 'সব দেখুন' : 'Show all'}
                    </button>
                  )}
                </div>
                <p className="text-sm text-[var(--muted)]">
                  {bn
                    ? 'কোনো রোগীর নামে ক্লিক করলে নিচে তার রিফিল ও সাশ্রয় দেখাবে'
                    : 'Click a patient row to view their refills and savings below'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {totalRefillsAll > 0 && (
                  <Button
                    variant="secondary"
                    className="min-h-[48px] px-4 text-sm"
                    onClick={handleCopyAllRefills}
                  >
                    <Copy className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.5} />
                    <span>{bn ? 'সব রিফিল কপি' : 'Copy all refills'}</span>
                  </Button>
                )}
                {links.length >= 3 && (
                  <div className="relative w-full sm:w-56">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                      strokeWidth={1.5}
                    />
                    <input
                      type="search"
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(e.target.value)}
                      placeholder={bn ? 'রোগী খুঁজুন' : 'Search patient'}
                      aria-label={bn ? 'রোগী খুঁজুন' : 'Search patient'}
                      className="min-h-[48px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--navbar)] py-1.5 pr-3 pl-9 text-base text-[var(--ink)] placeholder:text-[var(--muted)] transition-colors duration-150 focus-visible:border-[var(--focus)] focus-visible:outline-2 focus-visible:outline-[var(--focus)] sm:text-sm"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {visibleLinks.length === 0 ? (
                <div className="space-y-3 px-6 py-10 text-center">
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
                    className="cursor-pointer rounded-full bg-[var(--navbar)] px-4 py-2 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--tint-indigo)]"
                  >
                    {bn ? 'সব রোগী দেখুন' : 'Show all patients'}
                  </button>
                </div>
              ) : (
                visibleLinks.map((link) => {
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
                const patientHasRed =
                  missed > 0 ||
                  allAlerts.some((a) => a.patient_id === link.patient.id && a.severity === 'RED');
                const dotColor = isFailed
                  ? 'bg-[var(--muted)]'
                  : patientHasRed
                    ? 'bg-[var(--danger)]'
                    : total > 0 && taken === total
                      ? 'bg-[var(--safe)]'
                      : 'bg-[var(--warn)]';
                const diffZone = link.patient.timezone !== caregiverTz;

                return (
                  <div
                    key={link.id}
                    className={`transition-colors duration-150 ${
                      isSelected ? 'bg-[var(--navbar)]' : 'hover:bg-[var(--navbar)]'
                    }`}
                  >
                    <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                      <button
                        type="button"
                        onClick={() => setSelectedPatientId(link.patient.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                      >
                        <span
                          className={`mt-2 h-2 w-2 shrink-0 rounded-full ${dotColor}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[16px] font-semibold text-[var(--ink)]">
                              {link.patient.name}
                            </span>
                            <span className="text-sm text-[var(--muted)]">
                              {permissionLabel(link.permission, bn)}
                            </span>
                            {isSelected && (
                              <span className="text-sm font-medium text-[var(--accent)]">
                                {bn ? '· দেখছেন' : '· Viewing'}
                              </span>
                            )}
                            {snap && snap.allergyCount > 0 && (
                              <span className="text-sm font-medium text-[var(--danger)]">
                                {bn
                                  ? `অ্যালার্জি ${fmtNum(snap.allergyCount, bn)}`
                                  : `${snap.allergyCount} allergy`}
                              </span>
                            )}
                            {refillCount > 0 && (
                              <span className="text-sm font-medium text-[var(--warn)]">
                                {bn
                                  ? `রিফিল ${fmtNum(refillCount, bn)}টি`
                                  : `${refillCount} refill${refillCount > 1 ? 's' : ''}`}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-[var(--muted)] tabular-nums">
                            {link.relation ? `${formatRelation(link.relation, bn)} · ` : ''}
                            {link.patient.phone}
                            {snap?.bloodGroup || link.patient.bloodGroup
                              ? ` · ${snap?.bloodGroup || link.patient.bloodGroup}`
                              : ''}
                            {diffZone
                              ? ` · ${friendlyZone(link.patient.timezone, bn)} ${formatZoneClock(link.patient.timezone, lang, nowClock)}`
                              : ''}
                          </p>
                        </div>
                      </button>

                      {/* Daily adherence bar with BOTH taken/total and missed */}
                      <div className="flex w-full min-w-0 items-center gap-3 pl-0 sm:pl-5 lg:w-auto lg:min-w-[210px] lg:pl-0">
                        {isFailed ? (
                          <button
                            type="button"
                            onClick={() => void loadAllOverview(links)}
                            className="cursor-pointer text-sm font-medium text-[var(--danger)] underline underline-offset-2"
                          >
                            {bn ? 'তথ্য লোড হয়নি · আবার চেষ্টা' : 'Failed to load · Retry'}
                          </button>
                        ) : (
                          <>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--canvas)]">
                              <div
                                className={`h-full rounded-full transition-[width] duration-300 ${
                                  missed > 0 ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="shrink-0 text-right text-sm text-[var(--ink)] tabular-nums">
                              {snap ? (
                                <>
                                  {fmtNum(taken, bn)}/{fmtNum(total, bn)}
                                  {missed > 0 && (
                                    <span className="font-medium text-[var(--danger)]">
                                      {' '}
                                      · {fmtNum(missed, bn)} {bn ? 'মিসড' : 'missed'}
                                    </span>
                                  )}
                                </>
                              ) : (
                                '—'
                              )}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Quiet row actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-5 lg:pl-0">
                        {canLogDose && actionableDoses.length > 0 && (
                          <Button
                            variant="secondary"
                            className="min-h-[48px] px-3.5 text-sm"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedDosePatientId(isExpanded ? null : link.patient.id)
                            }
                          >
                            <span>
                              {missed > 0
                                ? bn
                                  ? 'ডোজ আপডেট'
                                  : 'Update dose'
                                : bn
                                  ? 'আজকের ডোজ'
                                  : 'Today'}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
                            ) : (
                              <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
                            )}
                          </Button>
                        )}
                        <a
                          href={`tel:${link.patient.phone}`}
                          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-3.5 text-sm font-medium text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--canvas)]"
                        >
                          <Phone className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.5} />
                          <span>{bn ? 'কল' : 'Call'}</span>
                        </a>
                        <Link href={`/caregiver/patients/${link.patient.id}`}>
                          <Button
                            variant={isSelected ? 'accent' : 'secondary'}
                            className="min-h-[48px] px-3.5 text-sm"
                          >
                            <span>{bn ? 'বিস্তারিত' : 'Open'}</span>
                            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                          </Button>
                        </Link>
                      </div>
                    </div>

                    {/* Inline quick dose log panel (no navigating away just to log mom's missed dose!) */}
                    {isExpanded && canLogDose && actionableDoses.length > 0 && (
                      <div className="border-t border-[var(--border)] bg-[var(--card)] px-5 py-3">
                        <div className="divide-y divide-[var(--border)]">
                          {actionableDoses.map((d) => {
                            const isMissed = d.status === 'missed';
                            const busy = busyDoseId === d.id;
                            return (
                              <div
                                key={d.id}
                                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm first:pt-1 last:pb-1"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className={`h-2 w-2 shrink-0 rounded-full ${
                                      isMissed ? 'bg-[var(--danger)]' : 'bg-[var(--warn)]'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-[var(--ink)]">
                                      {brandLabel(d.schedule.nameBn, d.schedule.nameEn, bn)}
                                    </p>
                                    <p className="text-sm text-[var(--muted)] tabular-nums">
                                      {formatSlotTime(d.slotKey, d.scheduledAt, lang)} ·{' '}
                                      {fmtNum(d.schedule.dosageQty, bn)}{' '}
                                      {fmtUnit(d.schedule.dosageUnit, bn)} ·{' '}
                                      <span className={isMissed ? 'text-[var(--danger)]' : ''}>
                                        {doseStatusLabel(d.status, bn)}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                                <Button
                                  variant="secondary"
                                  className="min-h-[48px] px-4 text-sm"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleQuickDoseUpdate(
                                      d,
                                      isMissed ? 'taken_late' : 'taken',
                                    )
                                  }
                                >
                                  <Check className="h-3.5 w-3.5 text-[var(--safe)]" strokeWidth={1.75} />
                                  <span>
                                    {busy
                                      ? bn
                                        ? 'হচ্ছে...'
                                        : 'Saving...'
                                      : bn
                                        ? 'খেয়েছেন'
                                        : 'Mark taken'}
                                  </span>
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }))}
            </div>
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
                      ? `জরুরি ও অপঠিত অ্যালার্ট (${fmtNum(allAlerts.length, bn)})`
                      : `Unread alerts (${allAlerts.length})`}
                  </span>
                </h2>
                <Link
                  href="/notifications"
                  className="text-sm font-medium text-[var(--primary)] underline underline-offset-4 hover:text-[var(--accent)]"
                >
                  {bn ? 'সব অ্যালার্ট' : 'View all'}
                </Link>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {allAlerts.slice(0, 5).map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-col gap-3 px-4 py-3.5 text-sm sm:flex-row sm:items-start sm:justify-between sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          a.severity === 'RED' ? 'bg-[var(--danger)]' : 'bg-[var(--warn)]'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5 break-words">
                        <p className="text-base leading-snug font-medium text-[var(--ink)] sm:text-sm">
                          {patientNameMap.get(a.patient_id) ? (
                            <span className="text-[var(--muted)]">
                              {patientNameMap.get(a.patient_id)} ·{' '}
                            </span>
                          ) : null}
                          {bn ? a.title_bn : a.title_en}
                        </p>
                        <p className="text-sm leading-relaxed text-[var(--muted)]">
                          {bn ? a.message_bn : a.message_en}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-3 pl-4.5 sm:justify-end sm:pl-0">
                      <span className="text-sm text-[var(--muted)] tabular-nums">
                        {formatShortTime(a.created_at, lang)}
                      </span>
                      <Button
                        variant="secondary"
                        className="min-h-[48px] px-3.5 text-sm"
                        disabled={busyAlertId === a.id}
                        onClick={() => void handleAcknowledgeAlert(a.id)}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>{bn ? 'দেখেছি' : 'Mark read'}</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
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
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div className="space-y-0.5">
                    <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--ink)]">
                      <Package className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.5} />
                      <span>
                        {activeLink
                          ? `${activeLink.patient.name} — ${t(lang, 'refillTitle')}`
                          : t(lang, 'refillTitle')}
                      </span>
                    </h2>
                  </div>
                  {activeRefills.length > 0 && (
                    <Button
                      variant="secondary"
                      className="min-h-[48px] px-3.5 text-sm"
                      onClick={handleCopyRefillList}
                    >
                      <Copy className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.5} />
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
                    {activeRefills.map((item) => (
                      <div key={item.schedule_id} className="space-y-3 py-4 first:pt-1 last:pb-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-[15px] font-medium text-[var(--ink)]">
                              {brandLabel(item.medicine_name_bn, item.medicine_name_en, bn)}
                            </p>
                            <p className="text-sm text-[var(--muted)] tabular-nums">
                              {fmtNum(item.stock_count, bn)} {fmtUnit(item.dosage_unit, bn)} ·{' '}
                              {fmtDecimal(item.remaining_days, bn, 1)} {t(lang, 'daysLeftLabel')}
                            </p>
                          </div>
                          {item.estimated_cost_bdt !== null && (
                            <p className="text-[15px] font-medium text-[var(--ink)] tabular-nums">
                              {fmtBdt(item.estimated_cost_bdt, bn)}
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
                              variant="secondary"
                              className="min-h-[48px]"
                              disabled={busyRestockId === item.schedule_id}
                              onClick={() => void handleRestock(item)}
                            >
                              <RefreshCw className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.5} />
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

              {/* Savings Summary (5 cols) */}
              <section className={`space-y-4 rounded-3xl p-6 lg:col-span-5 ${softCard}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--ink)]">
                      {activeLink
                        ? `${activeLink.patient.name} — ${t(lang, 'savingsTitle')}`
                        : t(lang, 'savingsTitle')}
                    </h2>
                  </div>
                  <p className="text-xl font-medium text-[var(--safe)] tabular-nums">
                    {fmtBdt(savings?.total_monthly_savings_bdt ?? 0, bn)}
                    <span className="text-sm font-normal text-[var(--muted)]">
                      {t(lang, 'perMonth')}
                    </span>
                  </p>
                </div>

                {savings?.excluded_nti.map((nti) => (
                  <div
                    key={nti.schedule_id}
                    className="flex items-start gap-2 border-l-2 border-[var(--warn)] bg-[var(--navbar)] px-3 py-2 text-sm text-[var(--warn)]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span>
                      <strong className="font-semibold">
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
                        <p className="text-[15px] font-medium text-[var(--ink)]">
                          {brandLabel(item.current_brand.name_bn, item.current_brand.name_en, bn)} →{' '}
                          {brandLabel(
                            item.suggested_brand.name_bn,
                            item.suggested_brand.name_en,
                            bn,
                          )}
                        </p>
                        <p className="text-sm text-[var(--muted)] tabular-nums">
                          {fmtBdt(item.current_brand.unit_price, bn, 2)} →{' '}
                          {fmtBdt(item.suggested_brand.unit_price, bn, 2)} ·{' '}
                          <span className="font-medium text-[var(--safe)]">
                            {fmtBdt(item.monthly_savings_bdt, bn)}
                            {t(lang, 'perMonth')}
                          </span>
                        </p>
                        {canWriteSchedule && (
                          <Button
                            variant="secondary"
                            className="min-h-[48px] px-4 text-sm"
                            onClick={() => {
                              setSwitchTarget(item);
                              setNewStock('0');
                              setConfirmed(false);
                            }}
                          >
                            <Repeat2 className="h-3.5 w-3.5 text-[var(--muted)]" strokeWidth={1.5} />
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
            </div>
          )}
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
            <Button type="button" variant="secondary" onClick={() => setShowInviteModal(false)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="accent" disabled={submitting}>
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
              <label htmlFor="ac-tz" className="text-sm font-medium text-[var(--ink)]">
                {bn ? 'সময় অঞ্চল' : 'Timezone'}
              </label>
              <select
                id="ac-tz"
                value={pTimezone}
                onChange={(e) => setPTimezone(e.target.value)}
                className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {friendlyZone(tz, bn)}
                  </option>
                ))}
              </select>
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
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(createdPinInfo.pin);
                  setToast({
                    message: bn ? 'PIN কপি হয়েছে' : 'PIN copied',
                    tone: 'safe',
                  });
                }}
              >
                <Copy className="h-4 w-4" strokeWidth={1.5} />
                <span>{bn ? 'কপি' : 'Copy'}</span>
              </Button>
            </div>
            <p className="text-sm text-[var(--muted)]">
              {bn
                ? 'এই PIN দিয়ে প্রথমবার লগইন করার পর রোগীকে অবশ্যই নতুন পাসওয়ার্ড সেট করতে হবে।'
                : 'On first login with this PIN, the patient must set a new password.'}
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
            <Button variant="secondary" onClick={() => setConfirmDoseTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button
              variant="accent"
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
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto max-w-md lg:bottom-6 lg:left-auto">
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
