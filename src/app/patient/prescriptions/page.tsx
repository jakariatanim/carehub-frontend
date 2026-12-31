'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  FileText,
  PackagePlus,
  PauseCircle,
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
import { Card } from '@/components/ui/card';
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

function PatientPrescriptionsInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';

  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(
    null,
  );
  const [wizardMode, setWizardMode] = useState<'closed' | 'prescription' | 'direct'>('closed');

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

  const loadAll = useCallback(async () => {
    if (!user || user.role !== 'PATIENT' || user.mustChangePassword) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [rxRes, schRes] = await Promise.all([
        apiFetch<{ success: true; data: { prescriptions: PrescriptionItem[] } }>(
          `/api/v1/prescriptions?patientId=${user.id}`,
        ),
        apiFetch<{ success: true; data: { schedules: ScheduleItem[] } }>(
          `/api/v1/patients/${user.id}/schedules`,
        ),
      ]);
      setPrescriptions(rxRes.data.prescriptions);
      setSchedules(schRes.data.schedules);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? bn
            ? err.messageBn
            : err.messageEn
          : bn
            ? 'তথ্য লোড করতে সমস্যা হয়েছে।'
            : 'Failed to load prescriptions.',
      );
    } finally {
      setLoading(false);
    }
  }, [user, bn]);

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
  useLiveEvents(Boolean(user && user.role === 'PATIENT' && !user.mustChangePassword), handleLiveEvent);

  async function handleToggleStatus(sch: ScheduleItem) {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">
            {bn ? 'প্রেসক্রিপশন ও শিডিউল' : 'Prescriptions & Schedules'}
          </h1>
          <p className="text-base text-[var(--muted)]">
            {bn
              ? 'আপনার প্রেসক্রিপশন, ওষুধের সময়সূচি ও স্টক পরিচালনা করুন।'
              : 'Manage prescriptions, medicine schedules, and stock levels.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="accent"
            onClick={() =>
              setWizardMode((prev) => (prev === 'prescription' ? 'closed' : 'prescription'))
            }
          >
            <Plus className="h-5 w-5" />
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
          <Button
            type="button"
            variant="secondary"
            onClick={() => setWizardMode((prev) => (prev === 'direct' ? 'closed' : 'direct'))}
          >
            <Plus className="h-5 w-5" />
            <span>{bn ? 'সরাসরি ওষুধ যোগ' : 'Add Medicine Only'}</span>
          </Button>
        </div>
      </div>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      {wizardMode !== 'closed' && user && (
        <PrescriptionWizard
          patientId={user.id}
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
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn ? `ওষুধের শিডিউল (${schedules.length})` : `Medicine Schedules (${schedules.length})`}
            </h2>
            {schedules.length === 0 ? (
              <EmptyState
                message={
                  bn
                    ? "এখনো কোনো ওষুধের শিডিউল যোগ করা হয়নি। উপরে 'নতুন প্রেসক্রিপশন' বা 'সরাসরি ওষুধ যোগ' বাটনে চাপ দিন।"
                    : "No medicine schedules yet. Click 'New Prescription' or 'Add Medicine Only' above."
                }
              />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {schedules.map((sch) => {
                  const name = sch.brand
                    ? bn
                      ? `${sch.brand.nameEn} / ${sch.brand.nameBn}`
                      : sch.brand.nameEn
                    : sch.customName || (bn ? 'ওষুধ' : 'Medicine');
                  const isActive = sch.status === 'active';
                  return (
                    <Card key={sch.id} className="flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="break-words text-[20px] font-bold text-[var(--ink)]">
                              {name}
                            </h3>
                            <p className="text-sm text-[var(--muted)]">
                              {sch.brand
                                ? sch.brand.company
                                : bn
                                  ? 'কাস্টম ওষুধ (স্বয়ংক্রিয় যাচাই হয়নি)'
                                  : 'Custom medicine (not auto-checked)'}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border bg-[var(--navbar)] px-3 py-1 text-sm font-medium ${
                              isActive
                                ? 'border-[var(--safe)] text-[var(--safe)]'
                                : 'border-[var(--muted)] text-[var(--muted)]'
                            }`}
                          >
                            {isActive ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <PauseCircle className="h-4 w-4" />
                            )}
                            <span>
                              {isActive ? (bn ? 'সক্রিয়' : 'Active') : bn ? 'বন্ধ' : 'Stopped'}
                            </span>
                          </span>
                        </div>

                        <p className="text-base text-[var(--ink)]">
                          {bn ? 'পরিমাণ:' : 'Dosage:'}{' '}
                          <strong>
                            {sch.dosageQty} {sch.dosageUnit}
                          </strong>
                          {sch.stockCount !== null && (
                            <span className="ml-3">
                              {bn ? 'স্টক:' : 'Stock:'} <strong>{sch.stockCount}</strong>
                            </span>
                          )}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
                          <Clock className="h-4 w-4 text-[var(--primary)]" />
                          {sch.scheduleType === 'prn' ? (
                            <span>{bn ? 'প্রয়োজন হলে (PRN)' : 'As needed (PRN)'}</span>
                          ) : (
                            <span>
                              {bn ? 'সময়:' : 'Times:'} {sch.timeSlots.map((slot) => slot.time).join(', ')}
                            </span>
                          )}
                        </div>

                        {sch.brand && (
                          <Disclaimer variant="price" lastVerifiedAt={sch.brand.lastVerifiedAt} />
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setRestockTarget(sch);
                            setRestockAdd('30');
                          }}
                        >
                          <PackagePlus className="h-4 w-4" />
                          <span>{bn ? 'রিস্টক' : 'Restock'}</span>
                        </Button>
                        {isActive && sch.brand && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              setSwitchTarget(sch);
                              setSwitchQuery('');
                              setSwitchResults([]);
                              setSwitchBrand(null);
                              setSwitchStock('');
                              setSwitchConfirmed(false);
                            }}
                          >
                            <ArrowLeftRight className="h-4 w-4" />
                            <span>{bn ? 'ব্র্যান্ড বদলান' : 'Switch Brand'}</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => void handleToggleStatus(sch)}
                        >
                          {isActive ? (
                            <>
                              <PauseCircle className="h-4 w-4" />
                              <span>{bn ? 'বন্ধ করুন' : 'Stop'}</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-4 w-4" />
                              <span>{bn ? 'চালু করুন' : 'Reactivate'}</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn
                ? `প্রেসক্রিপশন তালিকা (${prescriptions.length})`
                : `Prescriptions (${prescriptions.length})`}
            </h2>
            {prescriptions.length === 0 ? (
              <EmptyState
                message={bn ? 'কোনো প্রেসক্রিপশন সংরক্ষিত নেই।' : 'No prescriptions saved yet.'}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {prescriptions.map((rx) => (
                  <Card key={rx.id} className="space-y-3">
                    <div className="flex items-start gap-3">
                      <FileText className="mt-1 h-5 w-5 shrink-0 text-[var(--primary)]" />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-lg font-bold text-[var(--ink)]">
                          {rx.doctorName}
                        </h3>
                        <p className="text-sm text-[var(--muted)]">
                          {bn ? 'তারিখ:' : 'Date:'} {rx.prescribedDate}
                        </p>
                        {rx.diagnosis && (
                          <p className="mt-1 text-sm text-[var(--ink)]">{rx.diagnosis}</p>
                        )}
                        <p className="mt-1 text-sm text-[var(--muted)]">
                          {bn ? `যুক্ত ওষুধ: ${rx.scheduleCount}টি` : `Schedules: ${rx.scheduleCount}`}
                        </p>
                      </div>
                    </div>
                    {rx.hasFile && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="w-full"
                        onClick={() => setImageRx(rx)}
                      >
                        {bn ? 'প্রেসক্রিপশনের ছবি দেখুন' : 'View Prescription Photo'}
                      </Button>
                    )}
                  </Card>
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
            <Button type="button" variant="secondary" onClick={() => setRestockTarget(null)}>
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="accent" disabled={restockBusy}>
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
          <p className="flex items-start gap-2 rounded-lg border border-[var(--warn)] bg-[var(--navbar)] p-3 text-sm text-[var(--ink)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)]" />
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
              placeholder={bn ? 'নতুন ওষুধ খুঁজুন...' : 'Search new medicine...'}
              className="min-h-[48px] flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
            />
            <Button type="button" variant="secondary" onClick={() => void handleSwitchSearch()}>
              <Search className="h-5 w-5" />
            </Button>
          </div>

          {switchResults.length > 0 && (
            <div className="max-h-40 space-y-2 overflow-y-auto">
              {switchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSwitchBrand(item)}
                  className={`min-h-[48px] w-full cursor-pointer rounded-lg border p-2.5 text-left transition-colors ${
                    switchBrand?.id === item.id
                      ? 'border-[var(--primary)] bg-[var(--navbar)]'
                      : 'border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--navbar)]'
                  }`}
                >
                  <p className="font-bold text-[var(--ink)]">
                    {item.name_en} / {item.name_bn}
                  </p>
                  <p className="text-sm text-[var(--muted)]">{item.company}</p>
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

          <label className="flex min-h-[48px] cursor-pointer items-center gap-3 text-sm font-medium text-[var(--ink)]">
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
            <Button type="button" variant="secondary" onClick={() => setSwitchTarget(null)}>
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="accent"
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
            {imageRx.notes && (
              <p className="text-sm text-[var(--muted)]">{imageRx.notes}</p>
            )}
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
