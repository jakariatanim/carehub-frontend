'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  PackagePlus,
  PauseCircle,
  Pencil,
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
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { SmartSearchInput } from '@/components/ui/smart-search-input';
import { Toast } from '@/components/ui/toast';
import { PrescriptionWizard, type MedicineSearchItem } from '@/components/prescription';
import { fmtNum, fmtUnit, formatClock24ToLabel, formatMedicineName } from '@/lib/patient-format';
import { smartFilterAndRank } from '@/lib/smart-search';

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
  pillColor?: string | null;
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

  // Inline schedule edit state
  const [editSchId, setEditSchId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState('1');
  const [editTimes, setEditTimes] = useState('');
  const [editPillColor, setEditPillColor] = useState('');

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
  // Collapsible per-schedule "পরিবর্তন করুন" menu for calm elderly-friendly cards
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  // Two-tab view: default to 'prescriptions' so the page stays uncluttered; click 'medicines' to manage all active meds
  const [activeTab, setActiveTab] = useState<'prescriptions' | 'medicines'>('prescriptions');
  const [medSearch, setMedSearch] = useState('');
  const [medFilter, setMedFilter] = useState<'all' | 'active' | 'stopped'>('all');
  const [popupRx, setPopupRx] = useState<PrescriptionItem | null>(null);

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

  function startEditSchedule(sch: ScheduleItem) {
    if (editSchId === sch.id) {
      setEditSchId(null);
      return;
    }
    setEditSchId(sch.id);
    setEditQty(String(sch.dosageQty));
    setEditTimes(sch.timeSlots.map((s) => s.time).join(', '));
    setEditPillColor(sch.pillColor ?? '');
  }

  async function handleSaveSchedule(sch: ScheduleItem) {
    if (busyId) return;
    const qty = Number(editQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setToast({
        tone: 'danger',
        message: bn ? 'সঠিক ওষুধের পরিমাণ দিন।' : 'Enter a valid dosage quantity.',
      });
      return;
    }
    const payload: Record<string, unknown> = {
      version: sch.version,
      dosageQty: qty,
      pillColor: editPillColor.trim() || null,
    };
    if (sch.scheduleType !== 'prn') {
      const parsedTimes = editTimes
        .split(',')
        .map((s) => s.trim())
        .filter((s) => {
          const m = s.match(/^(\d{1,2}):(\d{2})$/);
          if (!m) return false;
          const h = Number(m[1]);
          const min = Number(m[2]);
          return h >= 0 && h <= 23 && min >= 0 && min <= 59;
        })
        .map((tm) => {
          const [hh, mm] = tm.split(':');
          const norm = `${hh.padStart(2, '0')}:${mm}`;
          return { key: norm, time: norm };
        });
      if (parsedTimes.length === 0) {
        setToast({
          tone: 'danger',
          message: bn
            ? 'সঠিক সময় দিন (যেমন: 08:00, 21:00)।'
            : 'Enter valid times like 08:00, 21:00.',
        });
        return;
      }
      payload.timeSlots = parsedTimes;
    }

    setBusyId(sch.id);
    try {
      await apiFetch(`/api/v1/schedules/${sch.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditSchId(null);
      setToast({
        tone: 'safe',
        message: bn ? 'ওষুধের সময়সূচি আপডেট হয়েছে।' : 'Schedule updated.',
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
              ? 'শিডিউল আপডেট করা যায়নি।'
              : 'Could not update schedule.',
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

  async function handleSwitchSearch(overrideQuery?: string) {
    const raw = (overrideQuery ?? switchQuery).trim();
    if (!raw) {
      setSwitchResults([]);
      return;
    }
    try {
      const q = encodeURIComponent(raw);
      const res = await apiFetch<{
        success: true;
        data: { items?: MedicineSearchItem[]; brands?: MedicineSearchItem[] };
      }>(`/api/v1/medicines/search?q=${q}&limit=8`);
      const found = res.data.items ?? res.data.brands ?? [];
      if (found.length > 0) {
        setSwitchResults(found);
      } else {
        const catRes = await apiFetch<{
          success: true;
          data: { items?: MedicineSearchItem[]; brands?: MedicineSearchItem[] };
        }>('/api/v1/medicines/search?limit=100');
        const pool = catRes.data.items ?? catRes.data.brands ?? [];
        setSwitchResults(
          smartFilterAndRank(pool, raw, (b) => [
            b.name_en,
            b.name_bn,
            b.company,
            b.dosage_form,
          ]).slice(0, 8),
        );
      }
    } catch {
      setToast({
        tone: 'danger',
        message: bn ? 'ওষুধ খুঁজতে সমস্যা হয়েছে।' : 'Failed to search medicines.',
      });
    }
  }

  // Live instant suggestions in Switch Brand modal from 1st typed character
  useEffect(() => {
    if (!switchTarget) return;
    const trimmed = switchQuery.trim();
    if (!trimmed) {
      setSwitchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void handleSwitchSearch(trimmed);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [switchQuery, switchTarget]);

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
  const popupRxSchedules = popupRx
    ? schedules.filter((s) => s.prescriptionId === popupRx.id)
    : [];
  const statusFiltered = schedules.filter((s) => {
    if (medFilter === 'active' && s.status !== 'active') return false;
    if (medFilter === 'stopped' && s.status === 'active') return false;
    return true;
  });
  const filteredSchedules = smartFilterAndRank(statusFiltered, medSearch, (s) => [
    s.brand?.nameEn,
    s.brand?.nameBn,
    s.brand?.company,
    s.customName,
  ]);
  const softCard = 'overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)]';

  return (
    <div className="space-y-6">
      {/* Centered, ultra-clean hero header (no icon box, no "রোগী" badge, no "শিডিউল" jargon) */}
      <section className="rounded-3xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-6 py-7 text-center sm:px-8 sm:py-9">
        <div className="mx-auto flex max-w-2xl flex-col items-center space-y-2">
          <h1 className="text-[30px] leading-tight font-bold text-[var(--ink)] sm:text-[36px]">
            {bn ? 'আমার প্রেসক্রিপশন' : 'My Prescriptions'}
          </h1>
          <p className="text-base text-[var(--muted)] sm:text-[17px]">
            {bn
              ? 'ডাক্তারের প্রেসক্রিপশন দেখুন, অথবা নিচের কার্ডে ক্লিক করে আপনার ওষুধগুলো পরিচালনা করুন।'
              : 'View doctor prescriptions, or tap a card below to manage your medicines.'}
          </p>
        </div>

        {/* Centered clickable 2-tab cards: Prescriptions vs Active Medicines */}
        {!loading && !error && (
          <div className="mx-auto mt-6 grid max-w-lg grid-cols-2 gap-3">
            <button
              type="button"
              aria-pressed={activeTab === 'prescriptions'}
              onClick={() => setActiveTab('prescriptions')}
              className={`min-h-[96px] cursor-pointer rounded-2xl px-4 py-4 text-center transition-transform duration-150 hover:-translate-y-0.5 sm:px-5 ${
                activeTab === 'prescriptions'
                  ? 'bg-[var(--jewel-indigo)] text-white ring-4 ring-[var(--primary)]/30'
                  : 'border-2 border-[var(--tint-indigo-border)] bg-[var(--card)] text-[var(--primary)] hover:bg-[var(--tint-indigo)]'
              }`}
            >
              <p
                className={`text-sm font-semibold ${
                  activeTab === 'prescriptions' ? 'text-white' : 'text-[var(--muted)]'
                }`}
              >
                {bn ? 'প্রেসক্রিপশন তালিকা' : 'Prescriptions'}
              </p>
              <p
                className={`mt-1.5 text-[30px] leading-none font-bold tabular-nums ${
                  activeTab === 'prescriptions' ? 'text-white' : 'text-[var(--primary)]'
                }`}
              >
                {fmtNum(prescriptions.length, bn)}
              </p>
            </button>

            <button
              type="button"
              aria-pressed={activeTab === 'medicines'}
              onClick={() => setActiveTab('medicines')}
              className={`min-h-[96px] cursor-pointer rounded-2xl px-4 py-4 text-center transition-transform duration-150 hover:-translate-y-0.5 sm:px-5 ${
                activeTab === 'medicines'
                  ? 'bg-[var(--jewel-emerald)] text-white ring-4 ring-[var(--accent)]/30'
                  : 'border-2 border-[var(--tint-emerald-border)] bg-[var(--card)] text-[var(--safe)] hover:bg-[var(--tint-emerald)]'
              }`}
            >
              <p
                className={`text-sm font-semibold ${
                  activeTab === 'medicines' ? 'text-white' : 'text-[var(--muted)]'
                }`}
              >
                {bn ? 'আমার ওষুধগুলো' : 'My Medicines'}
              </p>
              <p
                className={`mt-1.5 text-[30px] leading-none font-bold tabular-nums ${
                  activeTab === 'medicines' ? 'text-white' : 'text-[var(--safe)]'
                }`}
              >
                {fmtNum(activeCount, bn)}
                <span
                  className={`text-base font-medium ${
                    activeTab === 'medicines' ? 'text-white/90' : 'text-[var(--muted)]'
                  }`}
                >
                  {' '}
                  / {fmtNum(schedules.length, bn)}
                </span>
              </p>
            </button>
          </div>
        )}

        {/* Centered single clear action: Direct Add Medicine (opens popup modal) */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            variant="accent"
            className="min-h-[52px] rounded-full px-7 text-base font-bold"
            onClick={() => setWizardMode('direct')}
          >
            <Plus className="h-5 w-5" strokeWidth={2.2} />
            <span>{bn ? 'সরাসরি ওষুধ যোগ করুন' : 'Add Medicine Directly'}</span>
          </Button>
        </div>
      </section>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      {/* Popup Modal for Direct Add Medicine / New Prescription */}
      <Modal
        open={wizardMode !== 'closed' && Boolean(userId)}
        size="xl"
        title={
          wizardMode === 'direct'
            ? bn
              ? 'সরাসরি ওষুধ যোগ করুন'
              : 'Add Medicine Directly'
            : bn
              ? 'নতুন প্রেসক্রিপশন যুক্ত করুন'
              : 'Add New Prescription'
        }
        onClose={() => setWizardMode('closed')}
      >
        {wizardMode !== 'closed' && userId && (
          <PrescriptionWizard
            embedded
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
      </Modal>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-32 w-full rounded-3xl" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAll()} />
      ) : (
        <>
          {activeTab === 'medicines' && (
          <section className={softCard}>
            <div className="space-y-4 border-b border-[var(--border)] px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-emerald)] text-white">
                    <Pill className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <h2 className="text-[18px] font-bold text-[var(--ink)] tabular-nums">
                    {bn
                      ? `আমার সব ওষুধ (${fmtNum(filteredSchedules.length, bn)})`
                      : `All My Medicines (${fmtNum(filteredSchedules.length, bn)})`}
                  </h2>
                </div>
              </div>

              {schedules.length > 0 && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <SmartSearchInput
                    value={medSearch}
                    onChange={setMedSearch}
                    suggestions={schedules.map((s) => {
                      const label = s.brand
                        ? formatMedicineName(s.brand.nameEn, s.brand.nameBn)
                        : s.customName || '';
                      return {
                        id: s.id,
                        label,
                        sublabel: s.brand?.company,
                        value: s.brand?.nameEn ?? s.customName ?? label,
                        searchFields: [
                          s.brand?.nameBn,
                          s.brand?.company,
                          s.customName,
                        ],
                      };
                    })}
                    placeholder={
                      bn ? 'ওষুধ বা কোম্পানি খুঁজুন...' : 'Search medicine...'
                    }
                    ariaLabel={bn ? 'ওষুধ খুঁজুন' : 'Search medicines'}
                    bn={bn}
                    className="flex-1"
                  />
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['all', bn ? 'সব' : 'All'],
                        ['active', bn ? 'সক্রিয়' : 'Active'],
                        ['stopped', bn ? 'বন্ধ' : 'Stopped'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={medFilter === key}
                        onClick={() => setMedFilter(key)}
                        className={`inline-flex min-h-[48px] cursor-pointer items-center rounded-full px-5 text-sm font-bold transition-colors ${
                          medFilter === key
                            ? 'bg-[var(--accent)] text-white'
                            : 'border border-[var(--border)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--tint-emerald)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {schedules.length === 0 ? (
              <div className="p-5 sm:p-8">
                <EmptyState
                  message={
                    bn
                      ? "এখনো কোনো ওষুধ যোগ করা হয়নি। উপরে 'নতুন প্রেসক্রিপশন' বা 'সরাসরি ওষুধ যোগ' বাটনে চাপ দিন।"
                      : "No medicines yet. Click 'New Prescription' or 'Add Medicine' above."
                  }
                />
              </div>
            ) : filteredSchedules.length === 0 ? (
              <div className="p-5 text-center sm:p-8">
                <EmptyState
                  message={
                    bn
                      ? 'এই সার্চ বা ফিল্টারে কোনো ওষুধ পাওয়া যায়নি।'
                      : 'No medicines match this search or filter.'
                  }
                />
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {filteredSchedules.map((sch) => {
                  const name = sch.brand
                    ? formatMedicineName(sch.brand.nameEn, sch.brand.nameBn)
                    : sch.customName || (bn ? 'ওষুধ' : 'Medicine');
                  const isActive = sch.status === 'active';
                  const isLowStock = sch.stockCount !== null && sch.stockCount <= 5;
                  const menuOpen = openMenuId === sch.id;
                  return (
                    <div
                      key={sch.id}
                      className={`space-y-4 px-6 py-5 transition-colors ${
                        isActive ? 'bg-[var(--card)]' : 'bg-[var(--canvas)]/60'
                      }`}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="break-words text-[20px] font-bold text-[var(--ink)]">
                              {name}
                            </h3>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${
                                isActive
                                  ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                                  : 'bg-[var(--canvas)] text-[var(--muted)]'
                              }`}
                            >
                              {isActive ? (
                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                              ) : (
                                <PauseCircle className="h-3.5 w-3.5" strokeWidth={2} />
                              )}
                              <span>
                                {isActive ? (bn ? 'সক্রিয়' : 'Active') : bn ? 'বন্ধ' : 'Stopped'}
                              </span>
                            </span>
                            {isLowStock && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--danger)] px-3 py-1 text-sm font-bold text-white tabular-nums">
                                {bn
                                  ? `${fmtNum(sch.stockCount!, bn)}টি বাকি`
                                  : `${fmtNum(sch.stockCount!, bn)} left`}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-base text-[var(--muted)] tabular-nums">
                            <span className="font-semibold text-[var(--ink)]">
                              {fmtNum(sch.dosageQty, bn)} {fmtUnit(sch.dosageUnit, bn)}
                            </span>
                            {sch.stockCount !== null && !isLowStock && (
                              <span>
                                ·{' '}
                                {bn
                                  ? `বাকি ${fmtNum(sch.stockCount, bn)}টি`
                                  : `${fmtNum(sch.stockCount, bn)} left`}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)]">
                              <Clock className="h-4 w-4 shrink-0" strokeWidth={2} />
                              {sch.scheduleType === 'prn' ? (
                                <span>{bn ? 'দরকার হলে খাবেন' : 'As needed'}</span>
                              ) : (
                                <span>
                                  {sch.timeSlots
                                    .map((slot) => formatClock24ToLabel(slot.time, bn))
                                    .join(', ')}
                                </span>
                              )}
                            </span>
                          </div>
                          {sch.brand && (
                            <p className="text-sm font-medium text-[var(--muted)]">
                              {sch.brand.company}
                            </p>
                          )}
                        </div>

                        {/* Simplified 2-button layout for elderly usability */}
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="accent"
                            className="min-h-[48px] rounded-full px-5 text-base font-bold"
                            onClick={() => {
                              setRestockTarget(sch);
                              setRestockAdd('10');
                            }}
                          >
                            <PackagePlus className="h-4 w-4" strokeWidth={2} />
                            <span>{bn ? 'নতুন কিনেছি' : 'Restock'}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            aria-expanded={menuOpen}
                            className="min-h-[48px] rounded-full px-5 text-base font-semibold"
                            onClick={() => setOpenMenuId((prev) => (prev === sch.id ? null : sch.id))}
                          >
                            <span>{bn ? 'পরিবর্তন করুন' : 'More'}</span>
                            {menuOpen ? (
                              <ChevronUp className="h-4 w-4" strokeWidth={2} />
                            ) : (
                              <ChevronDown className="h-4 w-4" strokeWidth={2} />
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* Expandable large action buttons (Edit, Switch Brand, Stop/Reactivate) */}
                      {menuOpen && (
                        <div className="flex flex-wrap gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--navbar)] p-3.5">
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-[48px] rounded-full px-5 text-base"
                            onClick={() => {
                              startEditSchedule(sch);
                              setOpenMenuId(null);
                            }}
                          >
                            <Pencil className="h-4 w-4" strokeWidth={2} />
                            <span>
                              {editSchId === sch.id
                                ? bn
                                  ? 'এডিট বাতিল'
                                  : 'Cancel Edit'
                                : bn
                                  ? 'সময় / পরিমাণ এডিট'
                                  : 'Edit Time / Dose'}
                            </span>
                          </Button>
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => {
                              setOpenMenuId(null);
                              void handleToggleStatus(sch);
                            }}
                            className={`inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border px-5 text-base font-semibold transition-colors disabled:opacity-50 ${
                              isActive
                                ? 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white'
                                : 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)] hover:bg-[var(--accent)] hover:text-white'
                            }`}
                          >
                            {isActive ? (
                              <>
                                <PauseCircle className="h-4 w-4" strokeWidth={2} />
                                <span>{bn ? 'ওষুধ বন্ধ করুন' : 'Stop Medicine'}</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-4 w-4" strokeWidth={2} />
                                <span>{bn ? 'পুনরায় চালু করুন' : 'Reactivate'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {editSchId === sch.id && (
                        <div className="grid grid-cols-1 gap-3 rounded-2xl bg-[var(--tint-indigo)]/55 p-4 sm:grid-cols-2 sm:items-end">
                          <Input
                            id={`edit-qty-${sch.id}`}
                            type="number"
                            step="any"
                            min="0.25"
                            label={bn ? 'পরিমাণ' : 'Dosage qty'}
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                          />
                          {sch.scheduleType !== 'prn' && (
                            <Input
                              id={`edit-times-${sch.id}`}
                              label={bn ? 'সময় (যেমন: 08:00, 21:00)' : 'Times (HH:MM, comma)'}
                              value={editTimes}
                              onChange={(e) => setEditTimes(e.target.value)}
                            />
                          )}
                          <div className="flex justify-end gap-2 sm:col-span-2">
                            <Button
                              type="button"
                              variant="secondary"
                              className="min-h-[48px] rounded-full px-4 text-sm"
                              onClick={() => setEditSchId(null)}
                            >
                              {bn ? 'বাতিল' : 'Cancel'}
                            </Button>
                            <Button
                              type="button"
                              variant="accent"
                              className="min-h-[48px] rounded-full px-4 text-sm"
                              disabled={busyId !== null}
                              onClick={() => void handleSaveSchedule(sch)}
                            >
                              {bn ? 'সংরক্ষণ করুন' : 'Save'}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}

          {activeTab === 'prescriptions' && (
          <section className={softCard}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white">
                  <FileText className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <h2 className="text-[18px] font-bold text-[var(--ink)] tabular-nums">
                  {bn
                    ? `প্রেসক্রিপশন তালিকা (${fmtNum(prescriptions.length, bn)})`
                    : `Prescriptions (${fmtNum(prescriptions.length, bn)})`}
                </h2>
              </div>
              <Button
                type="button"
                variant="accent"
                className="min-h-[48px] rounded-full px-5 text-sm font-bold"
                onClick={() => setWizardMode('prescription')}
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} />
                <span>{bn ? 'নতুন প্রেসক্রিপশন যুক্ত করুন' : 'Add Prescription'}</span>
              </Button>
            </div>

            {prescriptions.length === 0 ? (
              <div className="p-5 sm:p-8">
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
                      <p className="text-sm font-medium text-[var(--muted)] tabular-nums">
                        {rx.prescribedDate} ·{' '}
                        {bn
                          ? `যুক্ত ওষুধ: ${fmtNum(rx.scheduleCount, bn)}টি`
                          : `Schedules: ${fmtNum(rx.scheduleCount, bn)}`}
                      </p>
                      {rx.diagnosis && (
                        <p className="mt-1 text-sm text-[var(--ink)]">{rx.diagnosis}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="accent"
                        className="min-h-[48px] rounded-full px-5 text-sm font-bold"
                        onClick={() => setPopupRx(rx)}
                      >
                        <Pill className="h-4 w-4" strokeWidth={2} />
                        <span>{bn ? 'ওষুধ দেখুন' : 'View Medicines'}</span>
                      </Button>
                      {rx.hasFile && (
                        <Button
                          type="button"
                          variant="secondary"
                          className="min-h-[48px] rounded-full px-4 text-sm"
                          onClick={() => setImageRx(rx)}
                        >
                          {bn ? 'ছবি দেখুন' : 'View Photo'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          )}
        </>
      )}

      {/* Doctor Prescription Medicines Popup Modal (stays on same page!) */}
      <Modal
        open={!!popupRx}
        size="lg"
        title={popupRx ? popupRx.doctorName : ''}
        onClose={() => setPopupRx(null)}
      >
        {popupRx && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-4 py-3 text-sm">
              <p className="font-semibold text-[var(--primary)] tabular-nums">
                {popupRx.prescribedDate}
                {popupRx.diagnosis ? ` · ${popupRx.diagnosis}` : ''}
              </p>
              {popupRx.notes && <p className="mt-1 text-[var(--ink)]">{popupRx.notes}</p>}
            </div>

            {popupRxSchedules.length === 0 ? (
              <p className="py-4 text-center text-base text-[var(--muted)]">
                {bn ? 'এই প্রেসক্রিপশনে এখনো কোনো ওষুধ যুক্ত নেই।' : 'No medicines linked yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {popupRxSchedules.map((sch) => {
                  const name = sch.brand
                    ? formatMedicineName(sch.brand.nameEn, sch.brand.nameBn)
                    : sch.customName || (bn ? 'ওষুধ' : 'Medicine');
                  const isActive = sch.status === 'active';
                  const isLow = sch.stockCount !== null && sch.stockCount <= 5;
                  return (
                    <div
                      key={sch.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--navbar)] px-4 py-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="break-words text-base font-bold text-[var(--ink)]">{name}</p>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                              isActive
                                ? 'bg-[var(--tint-emerald)] text-[var(--safe)]'
                                : 'bg-[var(--canvas)] text-[var(--muted)]'
                            }`}
                          >
                            {isActive ? (bn ? 'সক্রিয়' : 'Active') : bn ? 'বন্ধ' : 'Stopped'}
                          </span>
                          {sch.stockCount !== null && (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${
                                isLow
                                  ? 'bg-[var(--danger)] text-white'
                                  : 'bg-[var(--card)] text-[var(--ink)]'
                              }`}
                            >
                              {bn
                                ? `${fmtNum(sch.stockCount, bn)}টি বাকি`
                                : `${fmtNum(sch.stockCount, bn)} left`}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[var(--primary)] tabular-nums">
                        {fmtNum(sch.dosageQty, bn)} {fmtUnit(sch.dosageUnit, bn)} ·{' '}
                        {sch.scheduleType === 'prn'
                          ? bn
                            ? 'দরকার হলে খাবেন'
                            : 'As needed'
                          : sch.timeSlots
                              .map((slot) => formatClock24ToLabel(slot.time, bn))
                              .join(', ')}
                      </p>
                      {sch.brand && (
                        <p className="mt-0.5 text-sm text-[var(--muted)]">{sch.brand.company}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Restock Modal */}
      <Modal
        open={!!restockTarget}
        title={bn ? 'নতুন কেনা ওষুধ যোগ করুন' : 'Restock Medicine'}
        onClose={() => setRestockTarget(null)}
      >
        <form onSubmit={handleRestockSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            {bn ? 'ওষুধ:' : 'Medicine:'}{' '}
            <strong>
              {restockTarget?.brand
                ? formatMedicineName(restockTarget.brand.nameEn, restockTarget.brand.nameBn)
                : restockTarget?.customName}
            </strong>
          </p>
          <div className="flex flex-wrap gap-2">
            {['10', '20', '30'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRestockAdd(preset)}
                className={`inline-flex min-h-[48px] cursor-pointer items-center rounded-full px-4 text-sm font-bold tabular-nums transition-colors ${
                  restockAdd === preset
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--tint-indigo)]'
                }`}
              >
                +{fmtNum(Number(preset), bn)}
              </button>
            ))}
          </div>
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
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSwitchSearch();
                }
              }}
              placeholder={bn ? 'নতুন ওষুধ খুঁজুন' : 'Search new medicine'}
              className="min-h-[48px] flex-1 rounded-full border border-[var(--input-border)] bg-[var(--canvas)] px-4 text-base text-[var(--ink)] outline-none focus:border-[var(--primary)] sm:text-sm"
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
                  className={`min-h-[48px] w-full cursor-pointer rounded-2xl px-4 py-2.5 text-left transition-colors ${
                    switchBrand?.id === item.id
                      ? 'bg-[var(--tint-indigo)] ring-2 ring-[var(--primary)]'
                      : 'bg-[var(--canvas)] hover:bg-[var(--tint-indigo)]/60'
                  }`}
                >
                  <p className="font-bold text-[var(--ink)]">
                    {formatMedicineName(item.name_en, item.name_bn)}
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
