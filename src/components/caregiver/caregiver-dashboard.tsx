'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Package,
  RefreshCw,
  Repeat2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { t, type Lang } from '@/i18n';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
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
  patient: { id: string; name: string; phone: string; timezone: string };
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

function readLang(): Lang {
  if (typeof window === 'undefined') return 'bn';
  return window.localStorage.getItem('carehub_lang') === 'en' ? 'en' : 'bn';
}

export function CaregiverDashboard() {
  const [lang, setLang] = useState<Lang>('bn');
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [savings, setSavings] = useState<SavingsSummary | null>(null);
  const [refills, setRefills] = useState<RefillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [unauth, setUnauth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  // Switch-brand modal
  const [switchTarget, setSwitchTarget] = useState<SavingsItem | null>(null);
  const [newStock, setNewStock] = useState('0');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Restock drafts
  const [restockDrafts, setRestockDrafts] = useState<Record<string, string>>({});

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
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadLinks = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnauth(false);
    try {
      const res = await apiFetch<{ success: true; data: { links: LinkItem[] } }>('/api/v1/links');
      const approved = res.data.links.filter((l) => l.status === 'approved' && l.patient);
      setLinks(approved);
      setSelectedPatientId((prev) =>
        prev && approved.some((l) => l.patient.id === prev) ? prev : approved[0]?.patient.id ?? null,
      );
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
  }, [lang]);

  const loadPatientData = useCallback(
    async (patientId: string) => {
      setDetailLoading(true);
      try {
        const [savRes, refRes] = await Promise.all([
          apiFetch<{ success: true; data: SavingsSummary }>(
            `/api/v1/patients/${patientId}/savings-summary`,
          ),
          apiFetch<{ success: true; data: { items: RefillItem[] } }>(
            `/api/v1/patients/${patientId}/refill-list?days=7`,
          ),
        ]);
        setSavings(savRes.data);
        setRefills(refRes.data.items);
      } catch (err) {
        setToast({
          message:
            err instanceof ApiError
              ? lang === 'bn'
                ? err.messageBn
                : err.messageEn
              : t(lang, 'errorGeneric'),
          tone: 'danger',
        });
      } finally {
        setDetailLoading(false);
      }
    },
    [lang],
  );

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  useEffect(() => {
    if (selectedPatientId) {
      void loadPatientData(selectedPatientId);
    }
  }, [selectedPatientId, loadPatientData]);

  useLiveEvents(Boolean(selectedPatientId) && !unauth, (ev) => {
    if (selectedPatientId && (ev.event === 'alerts_updated' || ev.event === 'dose_updated' || ev.event === 'poll_tick')) {
      void loadPatientData(selectedPatientId);
    }
  });

  const activeLink = links.find((l) => l.patient.id === selectedPatientId) ?? null;
  const canWriteSchedule = activeLink?.permission === 'PRIMARY';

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
            ? lang === 'bn'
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
            ? lang === 'bn'
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--ink)]">
          <UserCheck className="h-6 w-6 shrink-0 text-[var(--primary)]" />
          <span>{t(lang, 'cgDashTitle')}</span>
        </h1>
        <p className="text-base text-[var(--muted)]">{t(lang, 'cgDashSubtitle')}</p>
      </Card>

      {unauth ? (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <Lock className="mt-1 h-6 w-6 shrink-0 text-[var(--primary)]" />
            <div className="space-y-1">
              <h2 className="text-[20px] font-bold text-[var(--ink)]">
                {t(lang, 'loginRequiredCg')}
              </h2>
            </div>
          </div>
          <Link href="/login" className="inline-block">
            <Button variant="accent">{t(lang, 'goToLogin')}</Button>
          </Link>
        </Card>
      ) : loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadLinks()} />
      ) : links.length === 0 ? (
        <Card className="space-y-4">
          <EmptyState message={t(lang, 'noLinkedPatients')} />
          <Link href="/settings" className="inline-block">
            <Button variant="primary">{t(lang, 'goToSettings')}</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Patient Switcher */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {links.map((link) => {
              const isSelected = link.patient.id === selectedPatientId;
              return (
                <Card
                  key={link.id}
                  className={`space-y-3 ${isSelected ? 'border-[var(--primary)]' : ''}`}
                >
                  <div className="space-y-1">
                    <p className="break-words text-[20px] font-bold text-[var(--ink)]">
                      {link.patient.name}
                    </p>
                    <p className="text-sm text-[var(--muted)]">
                      {link.patient.phone} · {link.permission}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant={isSelected ? 'primary' : 'secondary'}
                      onClick={() => setSelectedPatientId(link.patient.id)}
                    >
                      {link.patient.name}
                    </Button>
                    <Link href={`/caregiver/patients/${link.patient.id}`}>
                      <Button variant="accent">
                        <span>{t(lang, 'viewPatientBtn')}</span>
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>

          {detailLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Savings Summary */}
              <Card className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-[20px] font-bold text-[var(--ink)]">
                      <Wallet className="h-5 w-5 text-[var(--safe)]" />
                      <span>{t(lang, 'savingsTitle')}</span>
                    </h2>
                    <p className="text-sm text-[var(--muted)]">{t(lang, 'totalSavingsLabel')}</p>
                  </div>
                  <p className="text-2xl font-bold text-[var(--safe)]">
                    ৳{(savings?.total_monthly_savings_bdt ?? 0).toFixed(2)}
                    <span className="text-sm font-medium text-[var(--muted)]">{t(lang, 'perMonth')}</span>
                  </p>
                </div>

                {savings?.excluded_nti.map((nti) => (
                  <div
                    key={nti.schedule_id}
                    className="flex items-start gap-2 rounded-lg border border-[var(--warn)] bg-[var(--navbar)] p-3 text-sm text-[var(--warn)]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong>{nti.name_en}:</strong> {lang === 'bn' ? nti.warning_bn : nti.warning_en}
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
                        className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3"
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

                <Disclaimer variant="price" />
              </Card>

              {/* Refill List (Next 7 days) */}
              <Card className="space-y-4">
                <h2 className="flex items-center gap-2 text-[20px] font-bold text-[var(--ink)]">
                  <Package className="h-5 w-5 text-[var(--primary)]" />
                  <span>{t(lang, 'refillTitle')}</span>
                </h2>

                {refills.length === 0 ? (
                  <EmptyState message={t(lang, 'noRefillNeeded')} />
                ) : (
                  <div className="space-y-3">
                    {refills.map((item) => (
                      <div
                        key={item.schedule_id}
                        className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-base font-bold text-[var(--ink)]">
                              {lang === 'bn' ? item.medicine_name_bn : item.medicine_name_en}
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
              </Card>
            </div>
          )}
        </div>
      )}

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
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md md:bottom-6 md:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}
