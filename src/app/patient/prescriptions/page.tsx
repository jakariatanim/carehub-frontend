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
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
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
import {
  PrescriptionWizard,
  type MedicineSearchItem,
} from '@/components/prescription';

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

interface MeResponse {
  success: true;
  data: {
    user: { id: string; role: string; name: string };
  };
}

export default function PatientPrescriptionsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(
    null,
  );
  const [showWizard, setShowWizard] = useState(false);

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
  const [imageRxId, setImageRxId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await apiFetch<MeResponse>('/api/v1/auth/me');
      const uid = me.data.user.id;
      setUserId(uid);

      const [rxRes, schRes] = await Promise.all([
        apiFetch<{ success: true; data: { prescriptions: PrescriptionItem[] } }>(
          `/api/v1/prescriptions?patientId=${uid}`,
        ),
        apiFetch<{ success: true; data: { schedules: ScheduleItem[] } }>(
          `/api/v1/patients/${uid}/schedules`,
        ),
      ]);
      setPrescriptions(rxRes.data.prescriptions);
      setSchedules(schRes.data.schedules);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageBn : 'তথ্য লোড করতে সমস্যা হয়েছে।');
    } finally {
      setLoading(false);
    }
  }, []);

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
  useLiveEvents(true, handleLiveEvent);

  async function handleToggleStatus(sch: ScheduleItem) {
    const nextStatus = sch.status === 'active' ? 'stopped' : 'active';
    try {
      await apiFetch(`/api/v1/schedules/${sch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: sch.version, status: nextStatus }),
      });
      setToast({
        tone: 'safe',
        message: nextStatus === 'stopped' ? 'শিডিউল বন্ধ করা হয়েছে।' : 'শিডিউল পুনরায় চালু হয়েছে।',
      });
      await loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message: err instanceof ApiError ? err.messageBn : 'শিডিউল পরিবর্তন করা যায়নি।',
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
      setToast({ tone: 'safe', message: 'স্টক সফলভাবে আপডেট হয়েছে।' });
      setRestockTarget(null);
      await loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message: err instanceof ApiError ? err.messageBn : 'স্টক আপডেট করা যায়নি।',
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
      }>(`/api/v1/medicines/search?q=${q}&limit=6`);
      setSwitchResults(res.data.items ?? res.data.brands ?? []);
    } catch {
      setToast({ tone: 'danger', message: 'ওষুধ খুঁজতে সমস্যা হয়েছে।' });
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
      setToast({ tone: 'safe', message: 'নিরাপদে ব্র্যান্ড পরিবর্তন হয়েছে। ডাবল ডোজ হবে না।' });
      setSwitchTarget(null);
      setSwitchBrand(null);
      setSwitchStock('');
      setSwitchConfirmed(false);
      await loadAll();
    } catch (err) {
      setToast({
        tone: 'danger',
        message: err instanceof ApiError ? err.messageBn : 'ব্র্যান্ড পরিবর্তন করা যায়নি।',
      });
    } finally {
      setSwitchBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">প্রেসক্রিপশন ও শিডিউল</h1>
          <p className="text-base text-[var(--muted)]">
            আপনার প্রেসক্রিপশন, ওষুধের সময়সূচি ও স্টক পরিচালনা করুন।
          </p>
        </div>
        <Button
          type="button"
          variant="accent"
          onClick={() => setShowWizard((prev) => !prev)}
        >
          <Plus className="h-5 w-5" />
          <span>{showWizard ? 'উইজার্ড বন্ধ করুন' : 'নতুন প্রেসক্রিপশন'}</span>
        </Button>
      </div>

      {toast && (
        <Toast
          tone={toast.tone}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}

      {showWizard && (
        <PrescriptionWizard
          patientId={userId ?? undefined}
          onCancel={() => setShowWizard(false)}
          onComplete={() => {
            setShowWizard(false);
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
          {/* Schedules section */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--ink)]">ওষুধের শিডিউল ({schedules.length})</h2>
            {schedules.length === 0 ? (
              <EmptyState message="এখনো কোনো ওষুধের শিডিউল যোগ করা হয়নি। উপরে 'নতুন প্রেসক্রিপশন' বাটনে চাপ দিন।" />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {schedules.map((sch) => {
                  const name = sch.brand?.nameEn || sch.customName || 'ওষুধ';
                  const isActive = sch.status === 'active';
                  return (
                    <Card key={sch.id} className="flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-xl font-bold text-[var(--ink)]">{name}</h3>
                            <p className="text-sm text-[var(--muted)]">
                              {sch.brand ? `${sch.brand.company}` : 'কাস্টম ওষুধ (স্বয়ংক্রিয় যাচাই হয়নি)'}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border bg-[var(--navbar)] px-3 py-1 text-sm font-medium ${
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
                            <span>{isActive ? 'সক্রিয়' : 'বন্ধ'}</span>
                          </span>
                        </div>

                        <p className="text-base text-[var(--ink)]">
                          পরিমাণ: <strong>{sch.dosageQty} {sch.dosageUnit}</strong>
                          {sch.stockCount !== null && (
                            <span className="ml-3">
                              স্টক: <strong>{sch.stockCount}</strong>
                            </span>
                          )}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
                          <Clock className="h-4 w-4 text-[var(--primary)]" />
                          {sch.scheduleType === 'prn' ? (
                            <span>প্রয়োজন হলে (PRN)</span>
                          ) : (
                            <span>
                              সময়: {sch.timeSlots.map((t) => t.time).join(', ')}
                            </span>
                          )}
                        </div>

                        {sch.brand && (
                          <Disclaimer
                            variant="price"
                            lastVerifiedAt={sch.brand.lastVerifiedAt}
                          />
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
                          <span>রিস্টক</span>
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
                            <span>ব্র্যান্ড বদলান</span>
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
                              <span>বন্ধ করুন</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-4 w-4" />
                              <span>চালু করুন</span>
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

          {/* Prescriptions list */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--ink)]">প্রেসক্রিপশন তালিকা ({prescriptions.length})</h2>
            {prescriptions.length === 0 ? (
              <EmptyState message="কোনো প্রেসক্রিপশন সংরক্ষিত নেই।" />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {prescriptions.map((rx) => (
                  <Card key={rx.id} className="space-y-3">
                    <div className="flex items-start gap-3">
                      <FileText className="mt-1 h-5 w-5 shrink-0 text-[var(--primary)]" />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-lg font-bold text-[var(--ink)]">{rx.doctorName}</h3>
                        <p className="text-sm text-[var(--muted)]">তারিখ: {rx.prescribedDate}</p>
                        {rx.diagnosis && (
                          <p className="mt-1 text-sm text-[var(--ink)]">{rx.diagnosis}</p>
                        )}
                        <p className="mt-1 text-sm text-[var(--muted)]">
                          যুক্ত ওষুধ: {rx.scheduleCount}টি
                        </p>
                      </div>
                    </div>
                    {rx.hasFile && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="w-full"
                        onClick={() => setImageRxId(rx.id)}
                      >
                        প্রেসক্রিপশনের ছবি দেখুন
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
        title="স্টক যোগ করুন (Restock)"
        onClose={() => setRestockTarget(null)}
      >
        <form onSubmit={handleRestockSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            ওষুধ: <strong>{restockTarget?.brand?.nameEn || restockTarget?.customName}</strong>
          </p>
          <Input
            id="restock-add"
            label="কতগুলো যোগ করবেন?"
            type="number"
            min="1"
            value={restockAdd}
            onChange={(e) => setRestockAdd(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRestockTarget(null)}>
              বাতিল
            </Button>
            <Button type="submit" variant="accent" disabled={restockBusy}>
              {restockBusy ? 'আপডেট হচ্ছে...' : 'স্টক যোগ করুন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Safe Brand Switch Modal */}
      <Modal
        open={!!switchTarget}
        title="নিরাপদ ব্র্যান্ড পরিবর্তন"
        onClose={() => setSwitchTarget(null)}
      >
        <form onSubmit={handleSwitchSubmit} className="space-y-4">
          <p className="flex items-start gap-2 rounded-lg border border-[var(--warn)] bg-[var(--navbar)] p-3 text-sm text-[var(--ink)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)]" />
            <span>
              পুরনো ব্র্যান্ড বন্ধ করে কেবল পরবর্তী সময়ের জন্য নতুন ব্র্যান্ডের ডোজ তৈরি হবে, যাতে ডাবল ডোজ না হয়।
            </span>
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={switchQuery}
              onChange={(e) => setSwitchQuery(e.target.value)}
              placeholder="নতুন ওষুধ খুঁজুন..."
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
                  className={`min-h-[48px] w-full rounded-lg border p-2.5 text-left ${
                    switchBrand?.id === item.id
                      ? 'border-[var(--primary)] bg-[var(--navbar)]'
                      : 'border-[var(--border)]'
                  }`}
                >
                  <p className="font-bold text-[var(--ink)]">{item.name_en}</p>
                  <p className="text-sm text-[var(--muted)]">{item.company}</p>
                </button>
              ))}
            </div>
          )}

          <Input
            id="switch-stock"
            label="নতুন ওষুধের বর্তমান স্টক *"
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
            <span>আমি চিকিৎসকের পরামর্শ মেনে ব্র্যান্ড পরিবর্তন নিশ্চিত করছি।</span>
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSwitchTarget(null)}>
              বাতিল
            </Button>
            <Button
              type="submit"
              variant="accent"
              disabled={switchBusy || !switchBrand || !switchConfirmed || switchStock.trim() === ''}
            >
              {switchBusy ? 'পরিবর্তন হচ্ছে...' : 'নিশ্চিত পরিবর্তন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Authenticated Prescription Image Preview */}
      <Modal
        open={!!imageRxId}
        title="প্রেসক্রিপশনের ছবি"
        onClose={() => setImageRxId(null)}
      >
        {imageRxId && (
          <AuthImage
            path={`/api/v1/prescriptions/${imageRxId}/image`}
            alt="প্রেসক্রিপশনের ছবি"
            className="max-h-[70vh] w-full"
          />
        )}
      </Modal>
    </div>
  );
}
