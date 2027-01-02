'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Inbox,
  Info,
  Package,
  Phone,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { Toast } from '@/components/ui/toast';

interface AlertItem {
  id: string;
  patient_id: string;
  dose_log_id: string | null;
  schedule_id: string | null;
  secondary_schedule_id: string | null;
  type: string;
  severity: 'RED' | 'YELLOW' | 'INFO';
  title_bn: string;
  title_en: string;
  message_bn: string;
  message_en: string;
  is_read: boolean;
  acknowledged_at: string | null;
  resolved_at: string | null;
  resolved_note: string | null;
  created_at: string;
}

interface MergedAlert extends AlertItem {
  supersededIds: string[];
  hasUnreadInDose: boolean;
}

interface FoldedAlertGroup {
  key: string;
  primary: MergedAlert;
  items: MergedAlert[];
  isUnread: boolean;
  allIdsToResolve: string[];
  latestCreatedAt: string;
}

interface DateSection {
  bucket: 'today' | 'yesterday' | 'earlier';
  labelBn: string;
  labelEn: string;
  groups: FoldedAlertGroup[];
  totalAlerts: number;
}

interface LinkPhone {
  status: string;
  patient?: { id: string; phone: string; name: string };
}

type FilterMode = 'all' | 'unread' | 'missed' | 'refill' | 'safety' | 'resolved';
type AlertCategory = 'missed' | 'refill' | 'safety' | 'system';

const MISSED_TYPES = new Set(['MISSED_L1', 'MISSED_L2', 'MISSED_INFO_PRIMARY', 'TAKEN_LATE']);
const REFILL_TYPES = new Set(['REFILL']);
const MEDICAL_SAFETY_TYPES = new Set(['INTERACTION', 'ALLERGY', 'DUPLICATE_GENERIC', 'VITAL_ALERT']);

function getAlertCategory(type: string): AlertCategory {
  if (MISSED_TYPES.has(type)) return 'missed';
  if (REFILL_TYPES.has(type)) return 'refill';
  if (MEDICAL_SAFETY_TYPES.has(type)) return 'safety';
  return 'system';
}

function getEscalationRank(type: string): number {
  if (type === 'MISSED_L2') return 3;
  if (type === 'MISSED_L1') return 2;
  if (type === 'MISSED_INFO_PRIMARY') return 1;
  return 0;
}

function fmtNum(val: number, bn: boolean): string {
  try {
    return new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US').format(val);
  } catch {
    return String(val);
  }
}

function formatAlertDateTime(iso: string, bn: boolean): string {
  try {
    return new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-US', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatAlertTime(iso: string, bn: boolean): string {
  try {
    return new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function getLocalDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDateBucket(iso: string): 'today' | 'yesterday' | 'earlier' {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const target = new Date(iso);
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  if (targetStart >= todayStart) return 'today';
  if (targetStart >= yesterdayStart) return 'yesterday';
  return 'earlier';
}

function cleanAlertTitle(raw: string): string {
  return raw.replace(/\s*\(L[12]\)/gi, '').trim();
}

function extractMedicineLabel(title: string): string {
  const cleaned = cleanAlertTitle(title);
  const idx = cleaned.indexOf(':');
  return idx >= 0 ? cleaned.slice(idx + 1).trim() : cleaned;
}

function localizeResolvedNote(note: string, bn: boolean): string {
  if (!bn) return note;
  const trimmed = note.trim();
  if (trimmed.toLowerCase() === 'schedule stopped') return 'শিডিউল বন্ধ করা হয়েছে';
  return trimmed;
}

/**
 * Deduplicate escalating missed-dose alerts (L1 + L2 + INFO) that point to the
 * exact same dose_log_id so caregivers never see duplicate cards for one dose.
 * Keeps the highest-priority alert and records superseded unresolved IDs so
 * resolving clears the whole dose cleanly in one click.
 */
function deduplicateAlerts(raw: AlertItem[]): MergedAlert[] {
  const doseBuckets = new Map<string, AlertItem[]>();
  const nonGrouped: AlertItem[] = [];

  for (const item of raw) {
    const isUnresolvedEscalation =
      !item.resolved_at &&
      Boolean(item.dose_log_id) &&
      (item.type === 'MISSED_L1' || item.type === 'MISSED_L2' || item.type === 'MISSED_INFO_PRIMARY');

    if (isUnresolvedEscalation && item.dose_log_id) {
      const bucketKey = `${item.patient_id}:${item.dose_log_id}`;
      const list = doseBuckets.get(bucketKey);
      if (list) list.push(item);
      else doseBuckets.set(bucketKey, [item]);
    } else {
      nonGrouped.push(item);
    }
  }

  const merged: MergedAlert[] = nonGrouped.map((a) => ({
    ...a,
    supersededIds: [],
    hasUnreadInDose: !a.is_read,
  }));

  for (const group of doseBuckets.values()) {
    group.sort((a, b) => {
      const rankDiff = getEscalationRank(b.type) - getEscalationRank(a.type);
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    const winner = group[0];
    const supersededIds = group.slice(1).map((x) => x.id);
    const hasUnreadInDose = group.some((x) => !x.is_read);
    merged.push({
      ...winner,
      supersededIds,
      hasUnreadInDose,
    });
  }

  merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return merged;
}

/**
 * Group alerts by local date bucket (Today / Yesterday / Earlier) and fold
 * repeated active alerts for the same patient + medicine + category on the same
 * day into one expandable row.
 */
function buildDateSections(items: MergedAlert[], bn: boolean, foldEnabled: boolean): DateSection[] {
  const bucketOrder: Array<'today' | 'yesterday' | 'earlier'> = ['today', 'yesterday', 'earlier'];
  const bucketMap = new Map<'today' | 'yesterday' | 'earlier', MergedAlert[]>();

  for (const item of items) {
    const bucket = getDateBucket(item.created_at);
    const list = bucketMap.get(bucket);
    if (list) list.push(item);
    else bucketMap.set(bucket, [item]);
  }

  const sections: DateSection[] = [];

  for (const bucket of bucketOrder) {
    const list = bucketMap.get(bucket);
    if (!list || list.length === 0) continue;

    const groups: FoldedAlertGroup[] = [];
    if (!foldEnabled) {
      for (const item of list) {
        groups.push({
          key: item.id,
          primary: item,
          items: [item],
          isUnread: !item.resolved_at && item.hasUnreadInDose,
          allIdsToResolve: item.resolved_at ? [] : [item.id, ...item.supersededIds],
          latestCreatedAt: item.created_at,
        });
      }
    } else {
      const foldMap = new Map<string, MergedAlert[]>();
      const orderKeys: string[] = [];

      for (const item of list) {
        const cat = getAlertCategory(item.type);
        const canFold = !item.resolved_at && (cat === 'missed' || cat === 'refill');
        const medKey = item.schedule_id ?? extractMedicineLabel(bn ? item.title_bn : item.title_en);
        const groupKey = canFold
          ? `${getLocalDayKey(item.created_at)}:${item.patient_id}:${cat}:${medKey}`
          : `single:${item.id}`;

        const existing = foldMap.get(groupKey);
        if (existing) {
          existing.push(item);
        } else {
          foldMap.set(groupKey, [item]);
          orderKeys.push(groupKey);
        }
      }

      for (const key of orderKeys) {
        const groupItems = foldMap.get(key) ?? [];
        if (groupItems.length === 0) continue;

        // Pick highest severity / newest item as primary display row
        const sorted = [...groupItems].sort((a, b) => {
          const sevScore = (s: AlertItem['severity']) => (s === 'RED' ? 3 : s === 'YELLOW' ? 2 : 1);
          const sevDiff = sevScore(b.severity) - sevScore(a.severity);
          if (sevDiff !== 0) return sevDiff;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
        const primary = sorted[0];
        const allIds = Array.from(
          new Set(
            groupItems
              .filter((x) => !x.resolved_at)
              .flatMap((x) => [x.id, ...x.supersededIds]),
          ),
        );
        const latestCreatedAt = groupItems.reduce(
          (latest, x) =>
            new Date(x.created_at).getTime() > new Date(latest).getTime() ? x.created_at : latest,
          groupItems[0].created_at,
        );

        groups.push({
          key,
          primary,
          items: groupItems.sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
          ),
          isUnread: groupItems.some((x) => !x.resolved_at && x.hasUnreadInDose),
          allIdsToResolve: allIds,
          latestCreatedAt,
        });
      }
    }

    sections.push({
      bucket,
      labelBn: bucket === 'today' ? 'আজ' : bucket === 'yesterday' ? 'গতকাল' : 'পুরনো',
      labelEn: bucket === 'today' ? 'Today' : bucket === 'yesterday' ? 'Yesterday' : 'Earlier',
      groups,
      totalAlerts: list.length,
    });
  }

  return sections;
}

function getBadgeMeta(a: AlertItem, bn: boolean) {
  if (a.resolved_at) {
    return {
      label: bn ? 'ব্যবস্থা নেওয়া হয়েছে' : 'Handled',
      iconBg: 'bg-[var(--jewel-emerald)]',
      pillClass: 'bg-[var(--tint-emerald)] text-[var(--safe)]',
      Icon: Check,
    };
  }

  const cat = getAlertCategory(a.type);
  if (cat === 'safety') {
    const isRed = a.severity === 'RED';
    return {
      label: isRed ? (bn ? 'জরুরি স্বাস্থ্য' : 'Urgent safety') : bn ? 'স্বাস্থ্য সতর্কতা' : 'Safety',
      iconBg: isRed ? 'bg-[var(--jewel-rose)]' : 'bg-[var(--jewel-amber)]',
      pillClass: isRed
        ? 'bg-[var(--tint-rose)] text-[var(--danger)]'
        : 'bg-[var(--tint-amber)] text-[var(--warn)]',
      Icon: ShieldAlert,
    };
  }

  if (cat === 'refill') {
    return {
      label: bn ? 'রিফিল' : 'Refill',
      iconBg: 'bg-[var(--jewel-amber)]',
      pillClass: 'bg-[var(--tint-amber)] text-[var(--warn)]',
      Icon: Package,
    };
  }

  if (cat === 'missed') {
    if (a.type === 'TAKEN_LATE' || a.type === 'MISSED_INFO_PRIMARY') {
      return {
        label: bn ? 'তথ্য' : 'Info',
        iconBg: 'bg-[var(--jewel-teal)]',
        pillClass: 'bg-[var(--tint-indigo)] text-[var(--primary)]',
        Icon: Info,
      };
    }
    if (a.severity === 'RED') {
      return {
        label: bn ? 'জরুরি' : 'Urgent',
        iconBg: 'bg-[var(--jewel-rose)]',
        pillClass: 'bg-[var(--tint-rose)] text-[var(--danger)]',
        Icon: AlertTriangle,
      };
    }
    return {
      label: bn ? 'মিসড ডোজ' : 'Missed',
      iconBg: 'bg-[var(--jewel-amber)]',
      pillClass: 'bg-[var(--tint-amber)] text-[var(--warn)]',
      Icon: Clock,
    };
  }

  return {
    label: bn ? 'তথ্য' : 'Info',
    iconBg: 'bg-[var(--jewel-teal)]',
    pillClass: 'bg-[var(--tint-indigo)] text-[var(--primary)]',
    Icon: Info,
  };
}

function NotificationsCenterInner() {
  const { user, lang, refreshUnreadCount } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [patientFilter, setPatientFilter] = useState<string>('all');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [items, setItems] = useState<AlertItem[]>([]);
  const [serverUnreadCount, setServerUnreadCount] = useState(0);
  const [phoneByPatient, setPhoneByPatient] = useState<
    Record<string, { phone: string; name: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  const [resolveTarget, setResolveTarget] = useState<{
    key: string;
    title: string;
    ids: string[];
    count: number;
  } | null>(null);
  const [resolveNote, setResolveNote] = useState('');

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const userMustChangePw = Boolean(user?.mustChangePassword);

  const loadAlerts = useCallback(async (silent = false) => {
    if (!userId || userMustChangePw) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        success: true;
        data: { items: AlertItem[]; unread_count: number };
      }>('/api/v1/alerts?unreadOnly=false');
      setItems(res.data.items);
      setServerUnreadCount(res.data.unread_count);
    } catch (err) {
      const l = langRef.current;
      const msg =
        err instanceof ApiError
          ? l === 'bn'
            ? err.messageBn
            : err.messageEn
          : t(l, 'errorGeneric');
      if (silent) setToast({ message: msg, tone: 'danger' });
      else setError(msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [userId, userMustChangePw]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  useEffect(() => {
    if (!userId || userRole !== 'CAREGIVER' || userMustChangePw) return;
    apiFetch<{ success: true; data: { links: LinkPhone[] } }>('/api/v1/links')
      .then((res) => {
        const map: Record<string, { phone: string; name: string }> = {};
        for (const l of res.data.links) {
          if (l.status === 'approved' && l.patient?.id && l.patient.phone) {
            map[l.patient.id] = { phone: l.patient.phone, name: l.patient.name };
          }
        }
        setPhoneByPatient(map);
      })
      .catch(() => {
        // optional enrichment
      });
  }, [userId, userRole, userMustChangePw]);

  useLiveEvents(Boolean(userId && !userMustChangePw), (ev) => {
    if (
      ev.event === 'alerts_updated' ||
      ev.event === 'dose_updated' ||
      ev.event === 'poll_tick'
    ) {
      void loadAlerts(true);
      void refreshUnreadCount();
    }
  });

  const handleMarkAllRead = async () => {
    setBusyId('all');
    try {
      await apiFetch('/api/v1/alerts/read-all', { method: 'PATCH' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      await Promise.all([loadAlerts(), refreshUnreadCount()]);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAcknowledge = async (ids: string[], busyKey: string) => {
    setBusyId(busyKey);
    try {
      await Promise.all(
        ids.map((id) => apiFetch(`/api/v1/alerts/${id}/acknowledge`, { method: 'PATCH' })),
      );
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      await Promise.all([loadAlerts(), refreshUnreadCount()]);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    const { key, ids } = resolveTarget;
    const note = resolveNote.trim();
    setBusyId(key);
    try {
      await Promise.all(
        ids.map((id) =>
          apiFetch(`/api/v1/alerts/${id}/resolve`, {
            method: 'PATCH',
            body: JSON.stringify(note ? { note } : {}),
          }),
        ),
      );
      setResolveTarget(null);
      setResolveNote('');
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      await Promise.all([loadAlerts(), refreshUnreadCount()]);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  const toggleGroupExpand = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const patientOptions = Object.entries(phoneByPatient);

  const mergedItems = useMemo(() => deduplicateAlerts(items), [items]);

  const patientScopedItems = useMemo(
    () =>
      patientFilter === 'all'
        ? mergedItems
        : mergedItems.filter((a) => a.patient_id === patientFilter),
    [mergedItems, patientFilter],
  );

  const counts = useMemo(() => {
    const active = patientScopedItems.filter((a) => !a.resolved_at);
    return {
      all: active.length,
      unread: active.filter((a) => a.hasUnreadInDose).length,
      missed: active.filter((a) => getAlertCategory(a.type) === 'missed').length,
      refill: active.filter((a) => getAlertCategory(a.type) === 'refill').length,
      safety: active.filter((a) => {
        const cat = getAlertCategory(a.type);
        return cat === 'safety' || cat === 'system';
      }).length,
      resolved: patientScopedItems.filter((a) => Boolean(a.resolved_at)).length,
    };
  }, [patientScopedItems]);

  const visibleItems = useMemo(() => {
    return patientScopedItems.filter((a) => {
      const isResolved = Boolean(a.resolved_at);
      if (filterMode === 'resolved') {
        if (!isResolved) return false;
      } else {
        if (isResolved) return false;
        if (filterMode === 'unread' && !a.hasUnreadInDose) return false;
        if (filterMode === 'missed' && getAlertCategory(a.type) !== 'missed') return false;
        if (filterMode === 'refill' && getAlertCategory(a.type) !== 'refill') return false;
        if (filterMode === 'safety') {
          const cat = getAlertCategory(a.type);
          if (cat !== 'safety' && cat !== 'system') return false;
        }
      }
      return true;
    });
  }, [patientScopedItems, filterMode]);

  const sections = useMemo(
    () => buildDateSections(visibleItems, bn, filterMode !== 'resolved'),
    [visibleItems, bn, filterMode],
  );

  const patientActiveCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of mergedItems) {
      if (!a.resolved_at) {
        map[a.patient_id] = (map[a.patient_id] ?? 0) + 1;
      }
    }
    return map;
  }, [mergedItems]);

  const totalActiveAllPatients = useMemo(
    () => mergedItems.filter((a) => !a.resolved_at).length,
    [mergedItems],
  );

  const filterTabs = useMemo(
    () =>
      [
        {
          key: 'all' as const,
          label: bn ? 'সব' : 'All',
          count: counts.all,
          bg: 'bg-[var(--jewel-teal)]',
          Icon: Inbox,
        },
        {
          key: 'unread' as const,
          label: bn ? 'অপঠিত' : 'Unread',
          count: counts.unread,
          bg: 'bg-[var(--jewel-indigo)]',
          Icon: Bell,
        },
        {
          key: 'missed' as const,
          label: bn ? 'মিসড ডোজ' : 'Missed',
          count: counts.missed,
          bg: 'bg-[var(--jewel-rose)]',
          Icon: AlertTriangle,
        },
        {
          key: 'refill' as const,
          label: bn ? 'রিফিল' : 'Refill',
          count: counts.refill,
          bg: 'bg-[var(--jewel-amber)]',
          Icon: Package,
        },
        {
          key: 'safety' as const,
          label: bn ? 'নিরাপত্তা ও তথ্য' : 'Safety & info',
          count: counts.safety,
          bg: 'bg-[var(--tile-slate-dark)]',
          Icon: ShieldAlert,
        },
        {
          key: 'resolved' as const,
          label: bn ? 'ব্যবস্থা নেওয়া' : 'Handled',
          count: counts.resolved,
          bg: 'bg-[var(--jewel-emerald)]',
          Icon: CheckCircle2,
        },
      ] as const,
    [bn, counts],
  );

  const emptyMessage = (() => {
    switch (filterMode) {
      case 'unread':
        return bn ? 'সব অ্যালার্ট পড়া হয়ে গেছে!' : 'All caught up! No unread alerts.';
      case 'missed':
        return bn ? 'দারুণ! কোনো মিসড ডোজ সতর্কতা নেই।' : 'Great! No missed dose alerts.';
      case 'refill':
        return bn ? 'এই মুহূর্তে কোনো ওষুধ রিফিলের সতর্কতা নেই।' : 'No refill alerts right now.';
      case 'safety':
        return bn ? 'কোনো নিরাপত্তা বা স্বাস্থ্য সতর্কতা নেই।' : 'No safety or health alerts.';
      case 'resolved':
        return bn ? 'এখনো কোনো অ্যালার্টে ব্যবস্থা নেওয়া হয়নি।' : 'No handled alerts yet.';
      default:
        return t(lang, 'noAlertsMsg');
    }
  })();

  const softCard = 'border border-[var(--border)] bg-[var(--card)]';

  return (
    <div className="space-y-6">
      {/* Centered hero header */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-5 py-6 sm:px-8 sm:py-7">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="space-y-1.5">
            <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
              {bn ? 'অ্যালার্ট সেন্টার' : 'Alerts center'}
            </h1>
            <p className="mx-auto max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
              {bn
                ? 'মিসড ডোজ, রিফিল ও নিরাপত্তা সতর্কতা—একই ডোজের ডুপ্লিকেট বাদ দিয়ে পরিষ্কারভাবে দেখুন।'
                : 'Missed doses, refills, and safety alerts—deduplicated and grouped for calm review.'}
            </p>
          </div>

          {userRole === 'CAREGIVER' && (
            <div
              className="flex flex-wrap items-center justify-center gap-2 pt-1"
              role="group"
              aria-label={bn ? 'রোগী নির্বাচন' : 'Select patient'}
            >
              <button
                type="button"
                aria-pressed={patientFilter === 'all'}
                onClick={() => setPatientFilter('all')}
                className={`inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors duration-150 ${
                  patientFilter === 'all'
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-accent)]'
                    : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                }`}
              >
                <span>{bn ? 'সব রোগী' : 'All patients'}</span>
                <span
                  className={`inline-flex min-w-[24px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                    patientFilter === 'all'
                      ? 'bg-[var(--card)]/20 text-[var(--on-accent)]'
                      : 'bg-[var(--tint-indigo)] text-[var(--primary)]'
                  }`}
                >
                  {fmtNum(totalActiveAllPatients, bn)}
                </span>
              </button>

              {patientOptions.map(([id, info]) => {
                const active = patientFilter === id;
                const displayName = bn ? info.name.replace(/\s*\(ডেমো\)/g, '') : info.name;
                const count = patientActiveCounts[id] ?? 0;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPatientFilter(id)}
                    className={`inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors duration-150 ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                        : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                    }`}
                  >
                    <span>{displayName}</span>
                    <span
                      className={`inline-flex min-w-[24px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                        active
                          ? 'bg-[var(--card)]/20 text-[var(--on-accent)]'
                          : 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                      }`}
                    >
                      {fmtNum(count, bn)}
                    </span>
                  </button>
                );
              })}

              <Link
                href="/settings"
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-[var(--primary)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--primary)] transition-colors duration-150 hover:bg-[var(--primary)] hover:text-[var(--on-accent)]"
              >
                <UserPlus className="h-4 w-4 shrink-0" strokeWidth={2} />
                <span>{bn ? 'রোগী যুক্ত করুন' : 'Add patient'}</span>
              </Link>
            </div>
          )}

          <button
            type="button"
            disabled={busyId === 'all' || serverUnreadCount === 0}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[var(--border-strong)] disabled:hover:bg-[var(--card)] disabled:hover:text-[var(--ink)]"
          >
            <CheckCheck className="h-4 w-4" strokeWidth={1.75} />
            <span>{t(lang, 'markAllReadBtn')}</span>
          </button>
        </div>

        {/* Category-based filter cards (by real alert type, no overlap) */}
        {!loading && !error && (
          <div
            className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
            role="tablist"
            aria-label={bn ? 'অ্যালার্ট ফিল্টার' : 'Alert filters'}
          >
            {filterTabs.map(({ key, label, count, bg, Icon }) => {
              const active = filterMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterMode(key)}
                  className={`flex min-h-[76px] cursor-pointer flex-col items-start justify-between gap-2 rounded-2xl p-3.5 text-left text-[var(--on-accent)] transition-opacity duration-150 ${bg} ${
                    active ? 'ring-4 ring-[var(--primary)]/40' : 'opacity-92 hover:opacity-100'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--card)]/20">
                      <Icon className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <span className="text-xl leading-none font-bold tabular-nums">
                      {fmtNum(count, bn)}
                    </span>
                  </div>
                  <p className="text-sm leading-snug font-semibold text-[var(--on-accent)]">
                    {label}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Main alerts list */}
      {loading ? (
        <div className={`overflow-hidden rounded-3xl ${softCard}`}>
          <div className="divide-y divide-[var(--border)]">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2 p-6">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadAlerts()} />
      ) : (
        <section className={`overflow-hidden rounded-3xl ${softCard}`}>
          {sections.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-[16px] text-[var(--muted)]">{emptyMessage}</p>
            </div>
          ) : (
            <div>
              {sections.map((section, sectionIdx) => (
                <div key={section.bucket}>
                  {/* Date group header */}
                  <div
                    className={`flex items-center justify-between border-b border-[var(--border)] bg-[var(--navbar)] px-5 py-2.5 sm:px-6 ${
                      sectionIdx > 0 ? 'border-t' : ''
                    }`}
                  >
                    <h3 className="text-sm font-bold text-[var(--ink)]">
                      {bn ? section.labelBn : section.labelEn}
                    </h3>
                    <span className="text-sm font-medium text-[var(--muted)] tabular-nums">
                      {bn
                        ? `${fmtNum(section.totalAlerts, true)}টি`
                        : `${fmtNum(section.totalAlerts, false)}`}
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {section.groups.map((group) => {
                      const a = group.primary;
                      const isResolved = Boolean(a.resolved_at);
                      const isFolded = group.items.length > 1;
                      const isExpanded = Boolean(expandedGroups[group.key]);
                      const { label: statusText, iconBg, pillClass, Icon } = getBadgeMeta(a, bn);
                      const patientContact = phoneByPatient[a.patient_id];
                      const unreadAccent = group.isUnread
                        ? 'border-l-4 border-l-[var(--primary)] bg-[var(--navbar)]/65'
                        : 'border-l-4 border-l-transparent';

                      const displayTitle = cleanAlertTitle(bn ? a.title_bn : a.title_en);
                      const resolveLabel = isFolded
                        ? bn
                          ? 'সবগুলোর ব্যবস্থা নিয়েছি'
                          : 'Mark all handled'
                        : bn
                          ? 'ব্যবস্থা নিয়েছি'
                          : 'Handled';

                      return (
                        <article
                          key={group.key}
                          className={`px-5 py-4 transition-colors duration-150 sm:px-6 sm:py-5 ${unreadAccent}`}
                        >
                          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                            <div className="flex min-w-0 flex-1 items-start gap-3.5">
                              <div className="relative mt-0.5 shrink-0">
                                <span
                                  className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl text-[var(--on-accent)] ${iconBg}`}
                                  aria-hidden="true"
                                >
                                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                                </span>
                                {group.isUnread && (
                                  <span
                                    className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--card)] bg-[var(--primary)]"
                                    aria-label={bn ? 'অপঠিত' : 'Unread'}
                                  />
                                )}
                              </div>

                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-[17px] leading-snug font-bold text-[var(--ink)]">
                                    {displayTitle}
                                  </h4>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-bold ${pillClass}`}
                                  >
                                    {statusText}
                                  </span>
                                  {isFolded && (
                                    <span className="inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-2.5 py-0.5 text-sm font-bold text-[var(--ink)] tabular-nums">
                                      {bn
                                        ? `${fmtNum(group.items.length, true)} বার`
                                        : `${fmtNum(group.items.length, false)}x`}
                                    </span>
                                  )}
                                </div>

                                <p className="text-[15px] leading-relaxed text-[var(--muted)]">
                                  {bn ? a.message_bn : a.message_en}
                                </p>

                                <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                                  {patientContact ? `${patientContact.name} · ` : ''}
                                  {formatAlertDateTime(group.latestCreatedAt, bn)}
                                  {a.resolved_note && a.resolved_note !== 'resolved_by_user'
                                    ? ` · ${bn ? 'নোট:' : 'Note:'} ${localizeResolvedNote(a.resolved_note, bn)}`
                                    : ''}
                                </p>

                                {isFolded && (
                                  <button
                                    type="button"
                                    onClick={() => toggleGroupExpand(group.key)}
                                    className="mt-1 inline-flex min-h-[48px] cursor-pointer items-center gap-1 rounded-full px-2 text-sm font-semibold text-[var(--primary)] hover:underline"
                                  >
                                    {isExpanded ? (
                                      <>
                                        <ChevronUp className="h-4 w-4" strokeWidth={2} />
                                        <span>{bn ? 'সময়গুলো লুকান' : 'Hide times'}</span>
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="h-4 w-4" strokeWidth={2} />
                                        <span>
                                          {bn
                                            ? `সব ${fmtNum(group.items.length, true)}টি সময় দেখুন`
                                            : `Show all ${fmtNum(group.items.length, false)} times`}
                                        </span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>

                            {!isResolved &&
                              (userRole === 'PATIENT' ? (
                                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-13 lg:pl-4">
                                  {!a.acknowledged_at ? (
                                    <button
                                      type="button"
                                      disabled={busyId === group.key}
                                      onClick={() =>
                                        void handleAcknowledge(group.allIdsToResolve, group.key)
                                      }
                                      className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      <Check className="h-4 w-4" strokeWidth={2} />
                                      <span>{bn ? 'ঠিক আছে, বুঝেছি' : 'Got it'}</span>
                                    </button>
                                  ) : (
                                    <span className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-[var(--tint-emerald)] px-4 text-sm font-semibold text-[var(--safe)]">
                                      <CheckCheck className="h-4 w-4" strokeWidth={2} />
                                      <span>{bn ? 'পড়া হয়েছে' : 'Read'}</span>
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-13 lg:pl-4">
                                  {patientContact && (
                                    <a
                                      href={`tel:${patientContact.phone}`}
                                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-4 text-sm font-semibold text-[var(--safe)] transition-colors duration-150 hover:bg-[var(--accent)] hover:text-[var(--on-accent)]"
                                    >
                                      <Phone className="h-4 w-4" strokeWidth={1.75} />
                                      <span>{bn ? 'কল' : 'Call'}</span>
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busyId === group.key}
                                    onClick={() => {
                                      setResolveTarget({
                                        key: group.key,
                                        title: displayTitle,
                                        ids: group.allIdsToResolve,
                                        count: group.items.length,
                                      });
                                      setResolveNote('');
                                    }}
                                    className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
                                  >
                                    <Check className="h-4 w-4" strokeWidth={2} />
                                    <span>{resolveLabel}</span>
                                  </button>
                                </div>
                              ))}
                          </div>

                          {/* Expanded individual occurrences inside a folded group */}
                          {isFolded && isExpanded && (
                            <div className="mt-3 ml-0 space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 sm:ml-13">
                              {group.items.map((sub, idx) => {
                                const subIds = [sub.id, ...sub.supersededIds];
                                return (
                                  <div
                                    key={sub.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--navbar)] px-3.5 py-2.5"
                                  >
                                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                                      <span className="inline-flex min-w-[28px] items-center justify-center rounded-full bg-[var(--card)] px-2 py-0.5 text-xs font-bold text-[var(--muted)] tabular-nums">
                                        #{fmtNum(idx + 1, bn)}
                                      </span>
                                      <span className="text-sm font-semibold text-[var(--ink)] tabular-nums">
                                        {formatAlertTime(sub.created_at, bn)}
                                      </span>
                                    </div>
                                    {userRole !== 'PATIENT' && !sub.resolved_at && (
                                      <button
                                        type="button"
                                        disabled={busyId === sub.id}
                                        onClick={() => {
                                          setResolveTarget({
                                            key: sub.id,
                                            title: `${displayTitle} (#${fmtNum(idx + 1, bn)} · ${formatAlertTime(sub.created_at, bn)})`,
                                            ids: subIds,
                                            count: 1,
                                          });
                                          setResolveNote('');
                                        }}
                                        className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--safe)] disabled:opacity-50"
                                      >
                                        <Check className="h-4 w-4" strokeWidth={2} />
                                        <span>{bn ? 'ব্যবস্থা নিয়েছি' : 'Handled'}</span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <Modal
        open={Boolean(resolveTarget)}
        title={
          resolveTarget && resolveTarget.count > 1
            ? bn
              ? `সব ${fmtNum(resolveTarget.count, true)}টি অ্যালার্টের ব্যবস্থা নিশ্চিত করুন`
              : `Confirm handling all ${fmtNum(resolveTarget.count, false)} alerts`
            : bn
              ? 'ব্যবস্থা নেওয়া নিশ্চিত করুন'
              : 'Confirm action taken'
        }
        onClose={() => setResolveTarget(null)}
      >
        <form onSubmit={handleResolveSubmit} className="space-y-4">
          <p className="text-sm text-[var(--muted)]">{resolveTarget?.title ?? ''}</p>
          <Input
            id="resolve-note-input"
            label={bn ? 'কী ব্যবস্থা নিয়েছেন (ঐচ্ছিক)' : 'Note on action taken (optional)'}
            placeholder={
              bn
                ? 'যেমন: রোগীকে ফোন করে নিশ্চিত হয়েছি, ওষুধ খেয়েছেন'
                : 'e.g. Called patient and confirmed dose was taken'
            }
            value={resolveNote}
            onChange={(e) => setResolveNote(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full px-5"
              onClick={() => setResolveTarget(null)}
            >
              {t(lang, 'cancelBtn')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className="rounded-full px-5"
              disabled={busyId === resolveTarget?.key}
            >
              <Check className="h-4 w-4" strokeWidth={1.75} />
              <span>
                {resolveTarget && resolveTarget.count > 1
                  ? bn
                    ? 'সবগুলোর ব্যবস্থা নিয়েছি'
                    : 'Mark all handled'
                  : bn
                    ? 'ব্যবস্থা নিয়েছি'
                    : 'Mark handled'}
              </span>
            </Button>
          </div>
        </form>
      </Modal>

      {toast && (
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto max-w-md lg:bottom-6 lg:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function NotificationsCenter() {
  const { lang } = useApp();
  return (
    <AuthGate title={t(lang, 'loginRequiredAlerts')} description={t(lang, 'alertsSubtitle')}>
      <NotificationsCenterInner />
    </AuthGate>
  );
}
