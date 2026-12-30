'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { VitalsPanel } from '@/components/vitals';
import { PrescriptionWizard } from '@/components/prescription';
import { t, type Lang } from '@/i18n';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Disclaimer } from '@/components/ui/disclaimer';

interface LinkItem {
  id: string;
  permission: 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER';
  status: string;
  patient: { id: string; name: string; phone: string; timezone: string };
}

interface DoseItem {
  id: string;
  status: 'pending' | 'taken' | 'taken_late' | 'skipped' | 'missed' | 'cancelled';
  scheduledAt: string;
  schedule?: {
    brand?: { nameEn: string; nameBn: string } | null;
    customName?: string | null;
    dosageQty?: number;
    dosageUnit?: string;
  };
}

function readLang(): Lang {
  if (typeof window === 'undefined') return 'bn';
  return window.localStorage.getItem('carehub_lang') === 'en' ? 'en' : 'bn';
}

export function CaregiverPatientDetail({ patientId }: { patientId: string }) {
  const [lang, setLang] = useState<Lang>('bn');
  const [link, setLink] = useState<LinkItem | null>(null);
  const [doses, setDoses] = useState<DoseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);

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

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnauth(false);
    try {
      const [linksRes, dosesRes] = await Promise.all([
        apiFetch<{ success: true; data: { links: LinkItem[] } }>('/api/v1/links'),
        apiFetch<{ success: true; data: { doses: DoseItem[] } }>(
          `/api/v1/patients/${patientId}/doses/today`,
        ),
      ]);
      const matched =
        linksRes.data.links.find((l) => l.status === 'approved' && l.patient?.id === patientId) ??
        null;
      setLink(matched);
      setDoses(dosesRes.data.doses ?? []);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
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
  }, [patientId, lang]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useLiveEvents(!unauth, (ev) => {
    if (ev.event === 'dose_updated' || ev.event === 'alerts_updated' || ev.event === 'poll_tick') {
      void loadAll();
    }
  });

  const isPrimary = link?.permission === 'PRIMARY';
  const isViewer = link?.permission === 'FAMILY_VIEWER';

  const renderDoseBadge = (status: DoseItem['status']) => {
    if (status === 'taken') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--safe)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--safe)]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{t(lang, 'doseTaken')}</span>
        </span>
      );
    }
    if (status === 'taken_late') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--warn)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--warn)]">
          <Clock className="h-4 w-4" />
          <span>{t(lang, 'doseTakenLate')}</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" />
          <span>{t(lang, 'doseMissed')}</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--muted)]">
          <XCircle className="h-4 w-4" />
          <span>{t(lang, 'doseSkipped')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--primary)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--primary)]">
        <Clock className="h-4 w-4" />
        <span>{t(lang, 'dosePending')}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <Link href="/caregiver/dashboard" className="inline-block">
          <Button variant="secondary">
            <ArrowLeft className="h-4 w-4" />
            <span>{t(lang, 'backToDashboard')}</span>
          </Button>
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-[var(--ink)]">
              {link ? link.patient.name : t(lang, 'patientDetailTitle')}
            </h1>
            {link && (
              <p className="text-sm text-[var(--muted)]">
                {link.patient.phone} · {link.permission} · {link.patient.timezone}
              </p>
            )}
          </div>
          {isPrimary && (
            <Button variant="accent" onClick={() => setShowWizard((v) => !v)}>
              <Plus className="h-4 w-4" />
              <span>
                {showWizard ? t(lang, 'hidePrescriptionBtn') : t(lang, 'addPrescriptionBtn')}
              </span>
            </Button>
          )}
        </div>
      </Card>

      {unauth ? (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <Lock className="mt-1 h-6 w-6 shrink-0 text-[var(--primary)]" />
            <h2 className="text-[20px] font-bold text-[var(--ink)]">
              {t(lang, 'loginRequiredCg')}
            </h2>
          </div>
          <Link href="/login" className="inline-block">
            <Button variant="accent">{t(lang, 'goToLogin')}</Button>
          </Link>
        </Card>
      ) : loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadAll()} />
      ) : (
        <div className="space-y-6">
          {/* Zakaria's reusable PrescriptionWizard */}
          {showWizard && isPrimary && (
            <PrescriptionWizard
              patientId={patientId}
              onComplete={() => {
                setShowWizard(false);
                void loadAll();
              }}
              onCancel={() => setShowWizard(false)}
            />
          )}

          {/* Today's Doses */}
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 text-[20px] font-bold text-[var(--ink)]">
              <CalendarClock className="h-5 w-5 text-[var(--primary)]" />
              <span>{t(lang, 'todayDosesTitle')}</span>
            </h2>

            {doses.length === 0 ? (
              <EmptyState message={t(lang, 'noDosesToday')} />
            ) : (
              <div className="space-y-2">
                {doses.map((d) => {
                  const name =
                    lang === 'bn'
                      ? d.schedule?.brand?.nameBn || d.schedule?.customName || 'ওষুধ'
                      : d.schedule?.brand?.nameEn || d.schedule?.customName || 'Medicine';
                  return (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-base font-bold text-[var(--ink)]">{name}</p>
                        <p className="text-sm text-[var(--muted)]">
                          {new Date(d.scheduledAt).toLocaleTimeString(
                            lang === 'bn' ? 'bn-BD' : 'en-US',
                            { hour: '2-digit', minute: '2-digit' },
                          )}
                        </p>
                      </div>
                      {renderDoseBadge(d.status)}
                    </div>
                  );
                })}
              </div>
            )}
            <Disclaimer variant="card" />
          </Card>

          {/* Zakaria's reusable VitalsPanel */}
          <VitalsPanel patientId={patientId} readOnly={isViewer} />
        </div>
      )}
    </div>
  );
}
