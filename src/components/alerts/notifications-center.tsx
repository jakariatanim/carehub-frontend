'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  Phone,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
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

function NotificationsCenterInner() {
  const { user, lang, refreshUnreadCount } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<AlertItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [phoneByPatient, setPhoneByPatient] = useState<Record<string, { phone: string; name: string }>>({});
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

  const loadAlerts = useCallback(
    async (filterUnread: boolean) => {
      if (!user || user.mustChangePassword) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<{
          success: true;
          data: { items: AlertItem[]; unread_count: number };
        }>(`/api/v1/alerts?unreadOnly=${filterUnread}`);
        setItems(res.data.items);
        setUnreadCount(res.data.unread_count);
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
    },
    [user],
  );

  useEffect(() => {
    void loadAlerts(unreadOnly);
  }, [unreadOnly, loadAlerts]);

  // Fetch linked patient phones so caregivers get 1-tap tel: call buttons on alerts
  useEffect(() => {
    if (!user || user.role !== 'CAREGIVER' || user.mustChangePassword) return;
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
        // ignore optional phone enrichment errors
      });
  }, [user]);

  useLiveEvents(Boolean(user && !user.mustChangePassword), (ev) => {
    if (
      ev.event === 'alerts_updated' ||
      ev.event === 'dose_updated' ||
      ev.event === 'poll_tick'
    ) {
      void loadAlerts(unreadOnly);
      void refreshUnreadCount();
    }
  });

  const handleMarkAllRead = async () => {
    setBusyId('all');
    try {
      await apiFetch('/api/v1/alerts/read-all', { method: 'PATCH' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      await Promise.all([loadAlerts(unreadOnly), refreshUnreadCount()]);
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
      await Promise.all([loadAlerts(unreadOnly), refreshUnreadCount()]);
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
      await Promise.all([loadAlerts(unreadOnly), refreshUnreadCount()]);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <ScrollReveal direction="up">
        <section className="space-y-4 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-5 transition-colors duration-200 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <h1 className="flex items-center gap-2.5 text-2xl font-bold text-[var(--ink)] sm:text-[26px]">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--card)] text-[var(--primary)]">
                  <Bell className="h-5 w-5" />
                </span>
                <span>
                  {t(lang, 'alertsTitle')}
                  {unreadCount > 0 ? ` (${unreadCount})` : ''}
                </span>
              </h1>
              <p className="text-base text-[var(--muted)]">{t(lang, 'alertsSubtitle')}</p>
            </div>

            <Button
              variant="secondary"
              disabled={busyId === 'all' || unreadCount === 0}
              onClick={() => void handleMarkAllRead()}
            >
              <CheckCheck className="h-4 w-4" />
              <span>{t(lang, 'markAllReadBtn')}</span>
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant={!unreadOnly ? 'primary' : 'secondary'}
              onClick={() => setUnreadOnly(false)}
            >
              {t(lang, 'allAlertsLabel')}
            </Button>
            <Button
              variant={unreadOnly ? 'primary' : 'secondary'}
              onClick={() => setUnreadOnly(true)}
            >
              {t(lang, 'unreadOnlyLabel')}
            </Button>
          </div>
        </section>
      </ScrollReveal>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="space-y-2">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-10 w-40" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={error}
          retryLabel={t(lang, 'retry')}
          onRetry={() => void loadAlerts(unreadOnly)}
        />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState message={t(lang, 'noAlertsMsg')} />
        </Card>
      ) : (
        <ScrollReveal direction="up" delay={60}>
          <div className="space-y-3">
            {items.map((a) => {
              const severityStyle =
                a.severity === 'RED'
                  ? 'border-[var(--tint-rose-border)] text-[var(--danger)] bg-[var(--tint-rose)]'
                  : a.severity === 'YELLOW'
                    ? 'border-[var(--tint-amber-border)] text-[var(--warn)] bg-[var(--tint-amber)]'
                    : 'border-[var(--tint-teal-border)] text-[var(--primary)] bg-[var(--tint-teal)]';
              const cardTint = a.resolved_at
                ? 'border-[var(--tint-emerald-border)] border-l-[var(--safe)] bg-[var(--card)]'
                : a.severity === 'RED'
                  ? 'border-[var(--tint-rose-border)] border-l-[var(--danger)] bg-[var(--tint-rose)]'
                  : a.severity === 'YELLOW'
                    ? 'border-[var(--tint-amber-border)] border-l-[var(--warn)] bg-[var(--tint-amber)]'
                    : 'border-[var(--tint-teal-border)] border-l-[var(--primary)] bg-[var(--tint-teal)]';
              const severityLabel =
                a.severity === 'RED'
                  ? t(lang, 'severityRed')
                  : a.severity === 'YELLOW'
                    ? t(lang, 'severityYellow')
                    : t(lang, 'alertInfoBadge');
              const SeverityIcon = a.severity === 'INFO' ? Info : AlertTriangle;
              const patientContact = phoneByPatient[a.patient_id];

              return (
                <section
                  key={a.id}
                  className={`space-y-3 rounded-2xl border border-l-4 p-5 transition-all duration-200 hover:-translate-y-0.5 ${cardTint}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <h2 className="break-words text-[20px] font-bold text-[var(--ink)]">
                        {bn ? a.title_bn : a.title_en}
                      </h2>
                      <p className="text-sm text-[var(--muted)]">
                        {patientContact ? `${patientContact.name} · ` : ''}
                        {new Date(a.created_at).toLocaleString(bn ? 'bn-BD' : 'en-US')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-sm font-semibold ${severityStyle}`}
                      >
                        <SeverityIcon className="h-4 w-4 shrink-0" />
                        <span>{severityLabel}</span>
                      </span>
                      {a.resolved_at ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-2.5 py-1 text-sm font-semibold text-[var(--safe)]">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>{t(lang, 'resolvedBadge')}</span>
                        </span>
                      ) : !a.is_read ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--tint-indigo-border)] bg-[var(--card)] px-2.5 py-1 text-sm font-semibold text-[var(--primary)]">
                          {t(lang, 'newBadge')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-sm text-[var(--muted)]">
                          {t(lang, 'readBadge')}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-base text-[var(--ink)]">
                    {bn ? a.message_bn : a.message_en}
                  </p>

                  {a.resolved_note && a.resolved_note !== 'resolved_by_user' && (
                    <p className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-sm text-[var(--muted)]">
                      {bn ? 'সমাধানের নোট:' : 'Resolution note:'} {a.resolved_note}
                    </p>
                  )}

                  {!a.resolved_at && (
                    <div className="flex flex-wrap gap-2">
                      {patientContact && (
                        <a
                          href={`tel:${patientContact.phone}`}
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-4 py-2 text-base font-semibold text-[var(--safe)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--safe)]"
                        >
                          <Phone className="h-4 w-4 shrink-0" />
                          <span>{bn ? 'কল করুন' : 'Call'}</span>
                        </a>
                      )}
                      {!a.acknowledged_at && (
                        <Button
                          variant="secondary"
                          disabled={busyId === a.id}
                          onClick={() => void handleAcknowledge(a.id)}
                        >
                          {t(lang, 'ackBtn')}
                        </Button>
                      )}
                      <Button
                        variant="accent"
                        disabled={busyId === a.id}
                        onClick={() => {
                          setResolveTarget(a);
                          setResolveNote('');
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t(lang, 'resolveBtn')}</span>
                      </Button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </ScrollReveal>
      )}

      <Disclaimer variant="card" />

      <Modal
        open={Boolean(resolveTarget)}
        title={bn ? 'অ্যালার্ট সমাধান করুন' : 'Resolve Alert'}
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
                ? 'যেমন: রোগীকে ফোন করে নিশ্চিত হয়েছি, ওষুধ খেয়েছেন।'
                : 'e.g. Called patient and confirmed dose was taken.'
            }
            value={resolveNote}
            onChange={(e) => setResolveNote(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setResolveTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="accent" disabled={busyId === resolveTarget?.id}>
              <CheckCircle2 className="h-4 w-4" />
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
    <AuthGate
      title={t(lang, 'loginRequiredAlerts')}
      description={t(lang, 'alertsSubtitle')}
    >
      <NotificationsCenterInner />
    </AuthGate>
  );
}
