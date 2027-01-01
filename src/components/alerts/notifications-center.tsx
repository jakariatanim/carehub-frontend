'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Info,
  Phone,
  Pill,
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
import { Disclaimer } from '@/components/ui/disclaimer';
import { Toast } from '@/components/ui/toast';

interface AlertItem {
  id: string;
  patient_id: string;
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

interface LinkPhone {
  status: string;
  patient?: { id: string; phone: string; name: string };
}

type FilterMode = 'all' | 'unread' | 'RED' | 'YELLOW';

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

function NotificationsCenterInner() {
  const { user, lang, refreshUnreadCount } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [patientFilter, setPatientFilter] = useState<string>('all');
  const [items, setItems] = useState<AlertItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [phoneByPatient, setPhoneByPatient] = useState<
    Record<string, { phone: string; name: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  const [resolveTarget, setResolveTarget] = useState<AlertItem | null>(null);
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
      setUnreadCount(res.data.unread_count);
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

  const handleAcknowledge = async (id: string) => {
    setBusyId(id);
    try {
      await apiFetch(`/api/v1/alerts/${id}/acknowledge`, { method: 'PATCH' });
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
    const id = resolveTarget.id;
    const note = resolveNote.trim();
    setBusyId(id);
    try {
      await apiFetch(`/api/v1/alerts/${id}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify(note ? { note } : {}),
      });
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

  const patientOptions = Object.entries(phoneByPatient);
  const redCount = items.filter((a) => !a.resolved_at && a.severity === 'RED').length;
  const yellowCount = items.filter((a) => !a.resolved_at && a.severity === 'YELLOW').length;

  const visibleItems = items.filter((a) => {
    if (patientFilter !== 'all' && a.patient_id !== patientFilter) return false;
    if (filterMode === 'unread') return !a.is_read;
    if (filterMode === 'RED') return !a.resolved_at && a.severity === 'RED';
    if (filterMode === 'YELLOW') return !a.resolved_at && a.severity === 'YELLOW';
    return true;
  });

  const softCard = 'bg-[var(--card)] shadow-[0_8px_28px_rgba(15,23,42,0.05)]';

  return (
    <div className="space-y-6">
      {/* Airy CareHub homepage-matched hero header */}
      <section className="rounded-3xl bg-[var(--tint-indigo)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white shadow-sm">
                <Bell className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full bg-[var(--card)] px-3.5 py-1 text-xs font-semibold text-[var(--primary)] shadow-sm tabular-nums">
                {unreadCount > 0
                  ? bn
                    ? `${fmtNum(unreadCount, bn)}টি নতুন অ্যালার্ট`
                    : `${unreadCount} unread`
                  : bn
                    ? 'অ্যালার্ট ও নিরাপত্তা'
                    : 'Alerts & safety'}
              </span>
            </div>
            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
                {bn ? 'অ্যালার্ট সেন্টার' : 'Alerts center'}
              </h1>
              <p className="max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
                {bn
                  ? 'মিসড ডোজ, রিফিল ও নিরাপত্তা সতর্কতা—সব এক জায়গায় পরিষ্কারভাবে দেখুন ও ব্যবস্থা নিন।'
                  : 'Missed doses, refill reminders, and safety warnings organized in one calm view.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busyId === 'all' || unreadCount === 0}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors duration-150 hover:bg-[var(--navbar)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
            <span>{t(lang, 'markAllReadBtn')}</span>
          </button>
        </div>

        {/* Single unified jewel-toned filter & summary bar (no duplicate tabs below) */}
        {!loading && !error && (
          <div
            className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
            role="tablist"
            aria-label={bn ? 'অ্যালার্ট ফিল্টার' : 'Alert filters'}
          >
            {(
              [
                {
                  key: 'all' as const,
                  label: bn ? 'সব অ্যালার্ট' : 'All alerts',
                  count: items.length,
                  bg: 'bg-[var(--jewel-teal)]',
                  Icon: Info,
                },
                {
                  key: 'unread' as const,
                  label: bn ? 'অপঠিত' : 'Unread',
                  count: unreadCount,
                  bg: 'bg-[var(--jewel-indigo)]',
                  Icon: Bell,
                },
                {
                  key: 'RED' as const,
                  label:
                    userRole === 'PATIENT'
                      ? bn
                        ? 'জরুরি'
                        : 'Urgent'
                      : bn
                        ? 'জরুরি (মিসড ডোজ)'
                        : 'Critical',
                  count: redCount,
                  bg: 'bg-[var(--jewel-rose)]',
                  Icon: AlertTriangle,
                },
                {
                  key: 'YELLOW' as const,
                  label:
                    userRole === 'PATIENT'
                      ? bn
                        ? 'রিমাইন্ডার ও সতর্কতা'
                        : 'Reminders & warnings'
                      : bn
                        ? 'সতর্কতা (রিফিল)'
                        : 'Warnings',
                  count: yellowCount,
                  bg: 'bg-[var(--jewel-amber)]',
                  Icon: Bell,
                },
              ] as const
            ).map(({ key, label, count, bg, Icon }) => {
              const active = filterMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterMode(key)}
                  className={`flex cursor-pointer items-center gap-3.5 rounded-2xl px-5 py-4 text-left text-white shadow-sm transition-opacity duration-150 ${bg} ${
                    active
                      ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white/85">{label}</p>
                    <p className="text-2xl leading-tight font-bold tabular-nums">
                      {fmtNum(count, bn)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean white borderless-feel inbox card matching homepage white surfaces */}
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
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
            <h2 className="text-[15px] font-bold text-[var(--ink)] tabular-nums">
              {filterMode === 'all'
                ? bn
                  ? 'সব অ্যালার্ট'
                  : 'All alerts'
                : filterMode === 'unread'
                  ? bn
                    ? 'অপঠিত অ্যালার্ট'
                    : 'Unread alerts'
                  : filterMode === 'RED'
                    ? bn
                      ? 'জরুরি অ্যালার্ট'
                      : 'Critical alerts'
                    : bn
                      ? 'সতর্কতা অ্যালার্ট'
                      : 'Warning alerts'}{' '}
              <span className="font-medium text-[var(--muted)]">
                ({fmtNum(visibleItems.length, bn)})
              </span>
            </h2>

            {patientOptions.length >= 2 && (
              <select
                value={patientFilter}
                onChange={(e) => setPatientFilter(e.target.value)}
                aria-label={bn ? 'রোগী অনুযায়ী ফিল্টার' : 'Filter by patient'}
                className="min-h-[44px] rounded-full border border-[var(--border)] bg-[var(--navbar)] px-4 text-sm font-medium text-[var(--ink)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
              >
                <option value="all">{bn ? 'সব রোগী' : 'All patients'}</option>
                {patientOptions.map(([id, info]) => (
                  <option key={id} value={id}>
                    {info.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {visibleItems.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-[var(--muted)]">
              {t(lang, 'noAlertsMsg')}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {visibleItems.map((a) => {
                const isResolved = Boolean(a.resolved_at);
                const iconBg = isResolved
                  ? 'bg-[var(--jewel-emerald)]'
                  : a.severity === 'RED'
                    ? 'bg-[var(--jewel-rose)]'
                    : a.severity === 'YELLOW'
                      ? 'bg-[var(--jewel-amber)]'
                      : 'bg-[var(--jewel-teal)]';
                const statusText = isResolved
                  ? bn
                    ? 'সমাধান হয়েছে'
                    : 'Resolved'
                  : a.severity === 'RED'
                    ? bn
                      ? 'জরুরি'
                      : 'Critical'
                    : a.severity === 'YELLOW'
                      ? bn
                        ? 'সতর্কতা'
                        : 'Warning'
                      : bn
                        ? 'তথ্য'
                        : 'Info';
                const statusColor = isResolved
                  ? 'text-[var(--safe)]'
                  : a.severity === 'RED'
                    ? 'text-[var(--danger)]'
                    : a.severity === 'YELLOW'
                      ? 'text-[var(--warn)]'
                      : 'text-[var(--primary)]';
                const Icon = isResolved
                  ? Check
                  : a.severity === 'INFO'
                    ? Info
                    : AlertTriangle;
                const patientContact = phoneByPatient[a.patient_id];
                const unreadRowBg = !a.is_read && !isResolved ? 'bg-[var(--navbar)]/65' : '';

                return (
                  <article
                    key={a.id}
                    className={`flex flex-col gap-4 px-6 py-5 transition-colors duration-150 hover:bg-[var(--navbar)] lg:flex-row lg:items-center lg:justify-between ${unreadRowBg}`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      <span
                        className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${iconBg}`}
                        aria-hidden="true"
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <h2 className="text-[16px] font-bold text-[var(--ink)]">
                            {(bn ? a.title_bn : a.title_en).replace(/\s*\(L[12]\)/gi, '')}
                          </h2>
                          <span className={`text-xs font-semibold ${statusColor}`}>
                            {statusText}
                            {!a.is_read && !isResolved
                              ? bn
                                ? ' · নতুন'
                                : ' · New'
                              : ''}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed text-[var(--muted)]">
                          {bn ? a.message_bn : a.message_en}
                        </p>
                        <p className="text-xs font-medium text-[var(--muted)] tabular-nums">
                          {patientContact ? `${patientContact.name} · ` : ''}
                          {formatAlertDateTime(a.created_at, bn)}
                          {a.resolved_note && a.resolved_note !== 'resolved_by_user'
                            ? ` · ${bn ? 'নোট:' : 'Note:'} ${a.resolved_note}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {!isResolved &&
                      (userRole === 'PATIENT' ? (
                        <div className="flex shrink-0 flex-wrap items-center gap-2 pl-14 lg:pl-4">
                          {!a.acknowledged_at && (
                            <button
                              type="button"
                              disabled={busyId === a.id}
                              onClick={() => void handleAcknowledge(a.id)}
                              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--navbar)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)] disabled:opacity-50"
                            >
                              <Check className="h-4 w-4" strokeWidth={2} />
                              <span>{bn ? 'ঠিক আছে' : 'Got it'}</span>
                            </button>
                          )}
                          <Link
                            href="/patient/today"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
                          >
                            <Pill className="h-4 w-4" strokeWidth={1.75} />
                            <span>{bn ? 'আজকের ওষুধে যান' : "Go to Today's Doses"}</span>
                          </Link>
                        </div>
                      ) : (
                        <div className="flex shrink-0 flex-wrap items-center gap-2 pl-14 lg:pl-4">
                          {patientContact && (
                            <a
                              href={`tel:${patientContact.phone}`}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--tint-emerald)] px-4 text-sm font-semibold text-[var(--accent)] transition-colors duration-150 hover:bg-[var(--accent)] hover:text-white"
                            >
                              <Phone className="h-4 w-4" strokeWidth={1.75} />
                              <span>{bn ? 'কল' : 'Call'}</span>
                            </a>
                          )}
                          {!a.acknowledged_at && (
                            <button
                              type="button"
                              disabled={busyId === a.id}
                              onClick={() => void handleAcknowledge(a.id)}
                              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-[var(--navbar)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)] disabled:opacity-50"
                            >
                              {t(lang, 'ackBtn')}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => {
                              setResolveTarget(a);
                              setResolveNote('');
                            }}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-white shadow-sm transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
                          >
                            <Check className="h-4 w-4" strokeWidth={2} />
                            <span>{bn ? 'সমাধান' : 'Resolve'}</span>
                          </button>
                        </div>
                      ))}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      <Disclaimer variant="card" />

      <Modal
        open={Boolean(resolveTarget)}
        title={bn ? 'অ্যালার্ট সমাধান করুন' : 'Resolve alert'}
        onClose={() => setResolveTarget(null)}
      >
        <form onSubmit={handleResolveSubmit} className="space-y-4">
          <p className="text-sm text-[var(--muted)]">
            {resolveTarget ? (bn ? resolveTarget.title_bn : resolveTarget.title_en) : ''}
          </p>
          <Input
            id="resolve-note-input"
            label={bn ? 'সমাধানের নোট (ঐচ্ছিক)' : 'Resolution note (optional)'}
            placeholder={
              bn
                ? 'যেমন: রোগীকে ফোন করে নিশ্চিত হয়েছি, ওষুধ খেয়েছেন'
                : 'e.g. Called patient and confirmed dose was taken'
            }
            value={resolveNote}
            onChange={(e) => setResolveNote(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setResolveTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="accent" disabled={busyId === resolveTarget?.id}>
              <Check className="h-4 w-4" strokeWidth={1.75} />
              <span>{t(lang, 'resolveBtn')}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {toast && (
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md xl:bottom-6 xl:left-auto">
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
