'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, Info, Lock } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { t, type Lang } from '@/i18n';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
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
  created_at: string;
}

function readLang(): Lang {
  if (typeof window === 'undefined') return 'bn';
  return window.localStorage.getItem('carehub_lang') === 'en' ? 'en' : 'bn';
}

export function NotificationsCenter() {
  const [lang, setLang] = useState<Lang>('bn');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<AlertItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  useEffect(() => {
    setLang(readLang());
    const sync = () => setLang(readLang());
    window.addEventListener('storage', sync);
    window.addEventListener('click', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('click', sync);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAlerts = useCallback(
    async (filterUnread: boolean) => {
      setLoading(true);
      setError(null);
      setUnauth(false);
      try {
        const res = await apiFetch<{
          success: true;
          data: { items: AlertItem[]; unread_count: number };
        }>(`/api/v1/alerts?unreadOnly=${filterUnread}`);
        setItems(res.data.items);
        setUnreadCount(res.data.unread_count);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setUnauth(true);
        } else {
          setError(
            err instanceof ApiError
              ? lang === 'bn'
                ? err.messageBn
                : err.messageEn
              : t(lang, 'errorGeneric'),
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [lang],
  );

  useEffect(() => {
    void loadAlerts(unreadOnly);
  }, [unreadOnly, loadAlerts]);

  // Live SSE refresh (with 30s polling fallback built into useLiveEvents)
  useLiveEvents(!unauth, (ev) => {
    if (ev.event === 'alerts_updated' || ev.event === 'poll_tick') {
      void loadAlerts(unreadOnly);
    }
  });

  const handleMarkAllRead = async () => {
    setBusyId('all');
    try {
      await apiFetch('/api/v1/alerts/read-all', { method: 'PATCH' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAlerts(unreadOnly);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAction = async (id: string, action: 'acknowledge' | 'resolve') => {
    setBusyId(id);
    try {
      await apiFetch(`/api/v1/alerts/${id}/${action}`, { method: 'PATCH' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAlerts(unreadOnly);
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--ink)]">
              <Bell className="h-6 w-6 shrink-0 text-[var(--primary)]" />
              <span>
                {t(lang, 'alertsTitle')}
                {unreadCount > 0 ? ` (${unreadCount})` : ''}
              </span>
            </h1>
            <p className="text-base text-[var(--muted)]">{t(lang, 'alertsSubtitle')}</p>
          </div>

          {!unauth && (
            <Button
              variant="secondary"
              disabled={busyId === 'all' || unreadCount === 0}
              onClick={() => void handleMarkAllRead()}
            >
              <CheckCheck className="h-4 w-4" />
              <span>{t(lang, 'markAllReadBtn')}</span>
            </Button>
          )}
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
      </Card>

      {unauth ? (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <Lock className="mt-1 h-6 w-6 shrink-0 text-[var(--primary)]" />
            <div className="space-y-1">
              <h2 className="text-[20px] font-bold text-[var(--ink)]">
                {t(lang, 'loginRequiredAlerts')}
              </h2>
              <p className="text-base text-[var(--muted)]">{t(lang, 'alertsSubtitle')}</p>
            </div>
          </div>
          <Link href="/login" className="inline-block">
            <Button variant="accent">{t(lang, 'goToLogin')}</Button>
          </Link>
        </Card>
      ) : loading ? (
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
        <div className="space-y-3">
          {items.map((a) => {
            const severityStyle =
              a.severity === 'RED'
                ? 'border-[var(--danger)] text-[var(--danger)]'
                : a.severity === 'YELLOW'
                  ? 'border-[var(--warn)] text-[var(--warn)]'
                  : 'border-[var(--primary)] text-[var(--primary)]';
            const severityLabel =
              a.severity === 'RED'
                ? t(lang, 'severityRed')
                : a.severity === 'YELLOW'
                  ? t(lang, 'severityYellow')
                  : t(lang, 'alertInfoBadge');
            const SeverityIcon = a.severity === 'INFO' ? Info : AlertTriangle;

            return (
              <Card
                key={a.id}
                className={`space-y-3 ${!a.is_read ? 'border-[var(--primary)]' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h2 className="break-words text-[20px] font-bold text-[var(--ink)]">
                      {lang === 'bn' ? a.title_bn : a.title_en}
                    </h2>
                    <p className="text-sm text-[var(--muted)]">
                      {new Date(a.created_at).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold ${severityStyle}`}
                    >
                      <SeverityIcon className="h-4 w-4 shrink-0" />
                      <span>{severityLabel}</span>
                    </span>
                    {a.resolved_at ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--safe)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--safe)]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{t(lang, 'resolvedBadge')}</span>
                      </span>
                    ) : !a.is_read ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--primary)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--primary)]">
                        {t(lang, 'newBadge')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--navbar)] px-2.5 py-1 text-sm text-[var(--muted)]">
                        {t(lang, 'readBadge')}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-base text-[var(--ink)]">
                  {lang === 'bn' ? a.message_bn : a.message_en}
                </p>

                {!a.resolved_at && (
                  <div className="flex flex-wrap gap-2">
                    {!a.acknowledged_at && (
                      <Button
                        variant="secondary"
                        disabled={busyId === a.id}
                        onClick={() => void handleAction(a.id, 'acknowledge')}
                      >
                        {t(lang, 'ackBtn')}
                      </Button>
                    )}
                    <Button
                      variant="accent"
                      disabled={busyId === a.id}
                      onClick={() => void handleAction(a.id, 'resolve')}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{t(lang, 'resolveBtn')}</span>
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Disclaimer variant="card" />

      {toast && (
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md md:bottom-6 md:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}
