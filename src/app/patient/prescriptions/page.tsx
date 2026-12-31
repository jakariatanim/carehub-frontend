'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  FileText,
  PackagePlus,
  PauseCircle,
  Pill,
  PlayCircle,
  Plus,
  Search,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { AuthGate } from '@/components/ui/auth-gate';
import { AuthImage } from '@/components/ui/auth-image';
import { Button } from '@/components/ui/button';
import { Disclaimer } from '@/components/ui/disclaimer';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast } from '@/components/ui/toast';
import { PrescriptionWizard, type MedicineSearchItem } from '@/components/prescription';

interface PrescriptionItem {
  id: string;
  doctorName: string;
  diagnosis: string | null;
  prescribedDate: string;
  notes: string | null;
  hasFile: boolean;
  scheduleCount: number;
  status: string;
}

interface ScheduleItem {
  id: string;
  prescriptionId: string | null;
  brandId: string | null;
  customName: string | null;
  dosageQty: number;
  dosageUnit: string;
  scheduleType: 'fixed_time' | 'meal_relative' | 'prn';
  timeSlots: Array<{ key: string; time: string; label?: string }>;
  startDate: string;
  endDate: string | null;
  version: number;
  stockCount: number | null;
  refillThresholdDays: number | null;
  refillCycle: number;
  status: 'active' | 'completed' | 'stopped';
  brand: {
    id: string;
    nameEn: string;
    nameBn: string;
    company: string;
    unitPrice: number;
    priceUnit: string;
    lastVerifiedAt: string | null;
  } | null;
}

function fmtNum(val: number, bn: boolean): string {
  try {
    return new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US').format(val);
  } catch {
    return String(val);
  }
}

function PatientPrescriptionsInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const mustChangePw = Boolean(user?.mustChangePassword);

  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(
    null,
  );
  const [wizardMode, setWizardMode] = useState<'closed' | 'prescription' | 'direct'>('closed');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Restock modal state
  const [restockTarget, setRestockTarget] = useState<ScheduleItem | null>(null);
  const [restockAdd, setRestockAdd] = useState('30');
  const [restockBusy, setRestockBusy] = useState(false);

  // Switch brand modal state
  const [switchTarget, setSwitchTarget] = useState<ScheduleItem | null>(null);
  const [switchQuery, setSwitchQuery] = useState('');
  const [switchResults, setSwitchResults] = useState<MedicineSearchItem[]>([]);
  const [switchBrand, setSwitchBrand] = useState<MedicineSearchItem | null>(null);
  const [switchStock, setSwitchStock] = useState('');
  const [switchConfirmed, setSwitchConfirmed] = useState(false);
  const [switchBusy, setSwitchBusy] = useState(false);

  // Image preview modal
  const [imageRx, setImageRx] = useState<PrescriptionItem | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAll = useCallback(async () => {
    if (!userId || userRole !== 'PATIENT' || mustChangePw) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const [rxRes, schRes] = await Promise.all([
        apiFetch<{ success: true; data: { prescriptions: PrescriptionItem[] } }>(
          `/api/v1/prescriptions?patientId=${userId}`,
          { signal: controller.signal },
        ),
        apiFetch<{ success: true; data: { schedules: ScheduleItem[] } }>(
          `/api/v1/patients/${userId}/schedules`,
          { signal: controller.signal },
        ),
      ]);
      setPrescriptions(rxRes.data.prescriptions);
      setSchedules(schRes.data.schedules);
    } catch (err) {
      const isBn = bnRef.current;
      setError(
        err instanceof DOMException && err.name === 'AbortError'
          ? isBn
            ? 'সার্ভার থেকে সাড়া পেতে বেশি সময় লাগছে। আবার চেষ্টা করুন।'
            : 'Request timed out. Please try again.'
          : err instanceof ApiError
            ? isBn
              ? err.messageBn
              : err.messageEn
            : isBn
              ? 'তথ্য লোড করতে সমস্যা হয়েছে।'
              : 'Failed to load prescriptions.',
      );
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
    }
  }, [userId, userRole, mustChangePw]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleLiveEvent = useCallback(
    (payload: LiveEventPayload) => {
      if (payload.event === 'dose_updated') {
        void loadAll();
      }
    },
    [loadAll],
  );
  useLiveEvents(Boolean(userId && userRole === 'PATIENT' && !mustChangePw), handleLiveEvent);

  async function handleToggleStatus(sch: ScheduleItem) {
    if (busyId) return;
    setBusyId(sch.id);
    const nextStatus = sch.status === 'active' ? 'stopped' : 'active';
    try {
      await apiFetch(`/api/v1/schedules/${sch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: sch.version, status: nextStatus }),
      });
      setToast({
        tone: 'safe',
        message:
          nextStatus === 'stopped'
            ? bn
              ? 'শিডিউল বন্ধ করা হয়েছে।'
              : 'Schedule stopped.'
            : bn
              ? 'শিডিউল পুনরায় চালু হয়েছে।'
              : 'Schedule reactivated.',
      });
      await loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'শিডিউল পরিবর্তন করা যায়নি।'
              : 'Failed to update schedule.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!restockTarget) return;
    setRestockBusy(true);
    try {
      await apiFetch(`/api/v1/schedules/${restockTarget.id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ addCount: Number(restockAdd) }),
      });
      setToast({
        tone: 'safe',
        message: bn ? 'স্টক সফলভাবে আপডেট হয়েছে।' : 'Stock updated.',
      });
      setRestockTarget(null);
      await loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'স্টক আপডেট করা যায়নি।'
              : 'Stock update failed.',
      });
    } finally {
      setRestockBusy(false);
    }
  }

  async function handleSwitchSearch() {
    try {
      const q = encodeURIComponent(switchQuery.trim());
      const res = await apiFetch<{
        success: true;
        data: { items?: MedicineSearchItem[]; brands?: MedicineSearchItem[] };
      }>(`/api/v1/medicines/search?q=${q}&limit=8`);
      setSwitchResults(res.data.items ?? res.data.brands ?? []);
    } catch {
      setToast({
        tone: 'danger',
        message: bn ? 'ওষুধ খুঁজতে সমস্যা হয়েছে।' : 'Failed to search medicines.',
      });
    }
  }

  async function handleSwitchSubmit(e: FormEvent) {
    e.preventDefault();
    if (!switchTarget || !switchBrand || !switchConfirmed || switchStock.trim() === '') return;
    setSwitchBusy(true);
    try {
      await apiFetch(`/api/v1/schedules/${switchTarget.id}/switch-brand`, {
        method: 'POST',
        body: JSON.stringify({
          new_brand_id: switchBrand.id,
          stock_count: Number(switchStock),
          confirmed: true,
        }),
      });
      setToast({
        tone: 'safe',
        message: bn
          ? 'নিরাপদে ব্র্যান্ড পরিবর্তন হয়েছে। ডাবল ডোজ হবে না।'
          : 'Brand switched safely with zero double-dosing.',
      });
      setSwitchTarget(null);
      setSwitchBrand(null);
      setSwitchStock('');
      setSwitchConfirmed(false);
      await loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'ব্র্যান্ড পরিবর্তন করা যায়নি।'
              : 'Brand switch failed.',
      });
    } finally {
      setSwitchBusy(false);
    }
  }

  const activeCount = schedules.filter((s) => s.status === 'active').length;
  const softCard =
    'overflow-hidden rounded-3xl bg-[var(--card)] shadow-[0_8px_28px_rgba(15,23,42,0.05)]';

  return (
    <div className="space-y-6">
      {/* Airy CareHub-matched hero band */}
      <section className="rounded-3xl bg-[var(--tint-indigo)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white shadow-sm">
                <FileText className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full bg-[var(--card)] px-3.5 py-1 text-xs font-semibold text-[var(--primary)] shadow-sm">
                {bn ? 'রোগী' : 'Patient'}
              </span>
            </div>
            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[30px]">
                {bn ? 'প্রেসক্রিপশন ও শিডিউল' : 'Prescriptions & Schedules'}
              </h1>
              <p className="max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
                {bn
                  ? 'আপনার প্রেসক্রিপশন, ওষুধের সময়সূচি ও স্টক এক জায়গায় পরিচালনা করুন।'
                  : 'Manage prescriptions, medicine schedules, and stock levels.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/patient/today"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] shadow-sm transition-colors hover:bg-[var(--navbar)]"
            >
              <ArrowLeft className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
              <span>{bn ? 'আজকের ওষুধ' : 'Today'}</span>
            </Link>
            <Button
              type="button"
              variant="secondary"
              className="min-h-[44px] rounded-full px-5 shadow-sm"
              onClick={() => setWizardMode((prev) => (prev === 'direct' ? 'closed' : 'direct'))}
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>{bn ? 'সরাসরি ওষুধ যোগ' : 'Add Medicine'}</span>
            </Button>
            <Button
              type="button"
              variant="accent"
              className="min-h-[44px] rounded-full px-5 shadow-sm"
              onClick={() =>
                setWizardMode((prev) => (prev === 'prescription' ? 'closed' : 'prescription'))
              }
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>
                {wizardMode === 'prescription'
                  ? bn
                    ? 'ফর্ম বন্ধ করুন'
                    : 'Close Form'
                  : bn
                    ? 'নতুন প্রেসক্রিপশন'
                    : 'New Prescription'}
              </span>
            </Button>
          </div>
        </div>

        {/* Summary jewel tiles */}
        {!loading && !error && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="rounded-2xl bg-[var(--jewel-emerald)] px-5 py-4 text-white shadow-sm">
              <p className="text-xs font-medium text-white/80">
                {bn ? 'সক্রিয় শিডিউল' : 'Active schedules'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(activeCount, bn)}
                <span className="text-base font-medium text-white/75">
                  {' '}
                  / {fmtNum(schedules.length, bn)}
                </span>
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--jewel-indigo)] px-5 py-4 text-white shadow-sm">
              <p className="text-xs font-medium text-white/80">
                {bn ? 'সংরক্ষিত প্রেসক্রিপশন' : 'Prescriptions'}
              </p>
              <p className="mt-1.5 text-[28px] leading-none font-bold tabular-nums">
                {fmtNum(prescriptions.length, bn)}
              </p>
            </div>
          </div>
        )}
      </section>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      {wizardMode !== 'closed' && userId && (
        <PrescriptionWizard
          patientId={userId}
          directScheduleMode={wizardMode === 'direct'}
          onCancel={() => setWizardMode('closed')}
          onSavedItem={() => void loadAll()}
          onComplete={() => {
            setWizardMode('closed');
            void loadAll();
          }}
        />
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-32 w-full rounded-3xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : (
        <>
          <section className={softCard}>
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-6 py-4">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-emerald)] text-white shadow-sm">
                <Pill className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <h2 className="text-[17px] font-bold text-[var(--ink)] tabular-nums">
                {bn
                  ? `ওষুধের শিডিউল (${fmtNum(schedules.length, bn)})`
                  : `Medicine Schedules (${fmtNum(schedules.length, bn)})`}
              </h2>
            </div>

            {schedules.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  message={
                    bn
                      ? "এখনো কোনো ওষুধের শিডিউল যোগ করা হয়নি। উপরে 'নতুন প্রেসক্রিপশন' বা 'সরাসরি ওষুধ যোগ' বাটনে চাপ দিন।"
                      : "No medicine schedules yet. Click 'New Prescription' or 'Add Medicine' above."
                  }
                />
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {schedules.map((sch) => {
                  const name = sch.brand
                    ? bn
                      ? sch.brand.nameBn || sch.brand.nameEn
                      : sch.brand.nameEn
                    : sch.customName || (bn ? 'ওষুধ' : 'Medicine');
                  const isActive = sch.status === 'active';
                  return (
                    <div
                      key={sch.id}
                      className="space-y-3 px-6 py-5 transition-colors hover:bg-[var(--navbar)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="break-words text-lg font-bold text-[var(--ink)]">
                              {name}
                            </h3>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                                isActive
                                  ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                                  : 'bg-[var(--canvas)] text-[var(--muted)]'
                              }`}
                            >
                              {isActive ? (
                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              ) : (
                                <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                              )}
                              <span>
                                {isActive ? (bn ? 'সক্রিয়' : 'Active') : bn ? 'বন্ধ' : 'Stopped'}
                              </span>
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-[var(--muted)]">
                            {sch.brand
                              ? sch.brand.company
                              : bn
                                ? 'কাস্টম ওষুধ (স্বয়ংক্রিয় যাচাই হয়নি)'
                                : 'Custom medicine (not auto-checked)'}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-[38px] rounded-full px-4 text-xs"
                            onClick={() => {
                              setRestockTarget(sch);
                              setRestockAdd('30');
                            }}
                          >
                            <PackagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>{bn ? 'রিস্টক' : 'Restock'}</span>
                          </Button>
                          {isActive && sch.brand && (
                            <Button
                              type="button"
                              variant="secondary"
                              className="min-h-[38px] rounded-full px-4 text-xs"
                              onClick={() => {
                                setSwitchTarget(sch);
                                setSwitchQuery('');
                                setSwitchResults([]);
                                setSwitchBrand(null);
                                setSwitchStock('');
                                setSwitchConfirmed(false);
                              }}
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>{bn ? 'ব্র্যান্ড বদলান' : 'Switch Brand'}</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-[38px] rounded-full px-4 text-xs"
                            disabled={busyId !== null}
                            onClick={() => void handleToggleStatus(sch)}
                          >
                            {isActive ? (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                                <span>{bn ? 'বন্ধ করুন' : 'Stop'}</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                                <span>{bn ? 'চালু করুন' : 'Reactivate'}</span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--muted)] tabular-nums">
                        <span>
                          {bn ? 'পরিমাণ:' : 'Dosage:'}{' '}
                          <strong className="text-[var(--ink)]">
                            {fmtNum(sch.dosageQty, bn)} {sch.dosageUnit}
                          </strong>
                        </span>
                        {sch.stockCount !== null && (
                          <span>
                            {bn ? 'স্টক:' : 'Stock:'}{' '}
                            <strong className="text-[var(--ink)]">
                              {fmtNum(sch.stockCount, bn)}
                            </strong>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-[var(--primary)]" strokeWidth={1.75} />
                          {sch.scheduleType === 'prn' ? (
                            <span>{bn ? 'প্রয়োজন হলে (PRN)' : 'As needed (PRN)'}</span>
                          ) : (
                            <span>
                              {bn ? 'সময়:' : 'Times:'}{' '}
                              {sch.timeSlots.map((slot) => slot.time).join(', ')}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {schedules.some((s) => s.brand) && <Disclaimer variant="price" />}

          <section className={softCard}>
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-6 py-4">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white shadow-sm">
                <FileText className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <h2 className="text-[17px] font-bold text-[var(--ink)] tabular-nums">
                {bn
                  ? `প্রেসক্রিপশন তালিকা (${fmtNum(prescriptions.length, bn)})`
                  : `Prescriptions (${fmtNum(prescriptions.length, bn)})`}
              </h2>
            </div>

            {prescriptions.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  message={bn ? 'কোনো প্রেসক্রিপশন সংরক্ষিত নেই।' : 'No prescriptions saved yet.'}
                />
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 transition-colors hover:bg-[var(--navbar)]"
                  >
                    <div className="min-w-0">
                      <h3 className="break-words text-base font-bold text-[var(--ink)]">
                        {rx.doctorName}
                      </h3>
                      <p className="text-xs font-medium text-[var(--muted)] tabular-nums">
                        {rx.prescribedDate} ·{' '}
                        {bn
                          ? `যুক্ত ওষুধ: ${fmtNum(rx.scheduleCount, bn)}টি`
                          : `Schedules: ${fmtNum(rx.scheduleCount, bn)}`}
                      </p>
                      {rx.diagnosis && (
                        <p className="mt-1 text-sm text-[var(--ink)]">{rx.diagnosis}</p>
                      )}
                    </div>
                    {rx.hasFile && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-[38px] rounded-full px-4 text-xs"
                        onClick={() => setImageRx(rx)}
                      >
                        {bn ? 'ছবি দেখুন' : 'View Photo'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <Disclaimer variant="card" />
        </>
      )}

      {/* Restock Modal */}
      <Modal
        open={!!restockTarget}
        title={bn ? 'স্টক যোগ করুন (Restock)' : 'Restock Medicine'}
        onClose={() => setRestockTarget(null)}
      >
        <form onSubmit={handleRestockSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            {bn ? 'ওষুধ:' : 'Medicine:'}{' '}
            <strong>{restockTarget?.brand?.nameEn || restockTarget?.customName}</strong>
          </p>
          <Input
            id="restock-add"
            label={bn ? 'কতগুলো যোগ করবেন?' : 'Units to add'}
            type="number"
            min="1"
            value={restockAdd}
            onChange={(e) => setRestockAdd(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full"
              onClick={() => setRestockTarget(null)}
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="accent" className="rounded-full" disabled={restockBusy}>
              {restockBusy
                ? bn
                  ? 'আপডেট হচ্ছে...'
                  : 'Updating...'
                : bn
                  ? 'স্টক যোগ করুন'
                  : 'Add Stock'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Safe Brand Switch Modal */}
      <Modal
        open={!!switchTarget}
        title={bn ? 'নিরাপদ ব্র্যান্ড পরিবর্তন' : 'Safe Brand Switch'}
        onClose={() => setSwitchTarget(null)}
      >
        <form onSubmit={handleSwitchSubmit} className="space-y-4">
          <p className="flex items-start gap-2 rounded-2xl bg-[var(--tint-amber)] p-4 text-sm text-[var(--ink)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)]" strokeWidth={1.75} />
            <span>
              {bn
                ? 'পুরনো ব্র্যান্ড বন্ধ করে কেবল পরবর্তী সময়ের জন্য নতুন ব্র্যান্ডের ডোজ তৈরি হবে, যাতে ডাবল ডোজ না হয়।'
                : 'The old brand is stopped and only future doses are created for the new brand to prevent double-dosing.'}
            </span>
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={switchQuery}
              onChange={(e) => setSwitchQuery(e.target.value)}
              placeholder={bn ? 'নতুন ওষুধ খুঁজুন' : 'Search new medicine'}
              className="min-h-[44px] flex-1 rounded-full border border-[var(--input-border)] bg-[var(--canvas)] px-4 text-sm text-[var(--ink)] outline-none focus:border-[var(--primary)]"
            />
            <Button
              type="button"
              variant="secondary"
              className="rounded-full px-4"
              onClick={() => void handleSwitchSearch()}
            >
              <Search className="h-4 w-4" strokeWidth={1.75} />
            </Button>
          </div>

          {switchResults.length > 0 && (
            <div className="max-h-40 space-y-2 overflow-y-auto">
              {switchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSwitchBrand(item)}
                  className={`min-h-[46px] w-full cursor-pointer rounded-2xl px-4 py-2.5 text-left transition-colors ${
                    switchBrand?.id === item.id
                      ? 'bg-[var(--tint-indigo)] ring-2 ring-[var(--primary)]'
                      : 'bg-[var(--canvas)] hover:bg-[var(--tint-indigo)]/60'
                  }`}
                >
                  <p className="font-bold text-[var(--ink)]">
                    {item.name_en} / {item.name_bn}
                  </p>
                  <p className="text-xs text-[var(--muted)]">{item.company}</p>
                </button>
              ))}
            </div>
          )}

          <Input
            id="switch-stock"
            label={bn ? 'নতুন ওষুধের বর্তমান স্টক *' : 'New brand stock count *'}
            type="number"
            min="0"
            value={switchStock}
            onChange={(e) => setSwitchStock(e.target.value)}
            required
          />

          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-medium text-[var(--ink)]">
            <input
              type="checkbox"
              checked={switchConfirmed}
              onChange={(e) => setSwitchConfirmed(e.target.checked)}
              className="h-5 w-5 accent-[var(--primary)]"
            />
            <span>
              {bn
                ? 'আমি চিকিৎসকের পরামর্শ মেনে ব্র্যান্ড পরিবর্তন নিশ্চিত করছি।'
                : 'I confirm switching brands under medical advice.'}
            </span>
          </label>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full"
              onClick={() => setSwitchTarget(null)}
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className="rounded-full"
              disabled={switchBusy || !switchBrand || !switchConfirmed || switchStock.trim() === ''}
            >
              {switchBusy
                ? bn
                  ? 'পরিবর্তন হচ্ছে...'
                  : 'Switching...'
                : bn
                  ? 'নিশ্চিত পরিবর্তন'
                  : 'Confirm Switch'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Split-view Authenticated Prescription Image Preview */}
      <Modal
        open={!!imageRx}
        title={imageRx ? `${imageRx.doctorName} (${imageRx.prescribedDate})` : ''}
        onClose={() => setImageRx(null)}
      >
        {imageRx && (
          <div className="space-y-3">
            {imageRx.diagnosis && (
              <p className="text-sm text-[var(--ink)]">
                <strong>{bn ? 'রোগ/সমস্যা:' : 'Diagnosis:'}</strong> {imageRx.diagnosis}
              </p>
            )}
            {imageRx.notes && <p className="text-sm text-[var(--muted)]">{imageRx.notes}</p>}
            <AuthImage
              path={`/api/v1/prescriptions/${imageRx.id}/image`}
              alt={bn ? 'প্রেসক্রিপশনের ছবি' : 'Prescription image'}
              className="max-h-[65vh] w-full"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function PatientPrescriptionsPage() {
  return (
    <AuthGate allowedRoles={['PATIENT']}>
      <PatientPrescriptionsInner />
    </AuthGate>
  );
}
