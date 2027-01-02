'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { FileImage, Plus, Search, Trash2, Upload } from 'lucide-react';
import { API_URL, ApiError, apiFetch, getStoredToken } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum, formatClock24ToLabel, formatMedicineName } from '@/lib/patient-format';
import { smartFilterAndRank } from '@/lib/smart-search';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Toast } from '@/components/ui/toast';
import { compressImageTo300KB } from './image-compress';

export interface MedicineSearchItem {
  id: string;
  name_en: string;
  name_bn: string;
  company: string;
  dosage_form: string;
  release_type: string;
  unit_price: number;
  price_unit: string;
  last_verified_at: string | null;
  is_nti: boolean;
}

export interface PrescriptionWizardProps {
  /** Optional patientId when a PRIMARY caregiver creates for a linked patient. */
  patientId?: string;
  /** Start directly on step 2 (add schedule without prescription). */
  directScheduleMode?: boolean;
  /** Called after prescription & optional schedule are saved and wizard closes. */
  onComplete?: () => void;
  /** Called whenever a schedule is added while keeping wizard open for more drugs. */
  onSavedItem?: () => void;
  onCancel?: () => void;
  /** Hide outer Card border and duplicate Close button when rendered inside a Modal. */
  embedded?: boolean;
}

type ScheduleTypeValue = 'fixed_time' | 'meal_relative' | 'prn';

function todayIsoDate() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function PrescriptionWizard({
  patientId,
  directScheduleMode = false,
  onComplete,
  onSavedItem,
  onCancel,
  embedded = false,
}: PrescriptionWizardProps) {
  const { lang } = useApp();
  const bn = lang === 'bn';

  const [step, setStep] = useState<1 | 2>(directScheduleMode ? 2 : 1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [addedCount, setAddedCount] = useState(0);

  // Step 1: Prescription details
  const [doctorName, setDoctorName] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [prescribedDate, setPrescribedDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressedInfo, setCompressedInfo] = useState<string | null>(null);
  const [createdPrescriptionId, setCreatedPrescriptionId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Step 2: Medicine & schedule
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MedicineSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<MedicineSearchItem | null>(null);
  const [customName, setCustomName] = useState('');
  const [dosageQty, setDosageQty] = useState('1');
  const [dosageUnit, setDosageUnit] = useState('tablet');
  const [pillColor, setPillColor] = useState('');
  const [scheduleType, setScheduleType] = useState<ScheduleTypeValue>('fixed_time');
  const [timeSlots, setTimeSlots] = useState<string[]>(['08:00', '20:00']);
  const [newSlot, setNewSlot] = useState('13:00');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [endDate, setEndDate] = useState('');
  const [stockCount, setStockCount] = useState('');
  const [refillThresholdDays] = useState('3');

  async function handleFileSelect(file: File | null) {
    setImageFile(file);
    setCompressedBlob(null);
    setCompressedInfo(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (!file) return;
    try {
      const compressed = await compressImageTo300KB(file);
      const kb = Math.round(compressed.size / 1024);
      setCompressedBlob(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
      setCompressedInfo(
        bn
          ? `কমপ্রেস সম্পন্ন: ${fmtNum(kb, bn)} KB (${compressed.type.replace('image/', '').toUpperCase()})`
          : `Compressed: ${fmtNum(kb, bn)} KB (${compressed.type.replace('image/', '').toUpperCase()})`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : bn ? 'ছবি কমপ্রেস করা যায়নি।' : 'Could not compress image.',
      );
      setImageFile(null);
      setCompressedBlob(null);
    }
  }

  async function handleCreatePrescription(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let rxId = createdPrescriptionId;
      if (!rxId) {
        const payload: Record<string, unknown> = {
          doctorName: doctorName.trim(),
          prescribedDate,
        };
        if (patientId) payload.patientId = patientId;
        if (diagnosis.trim()) payload.diagnosis = diagnosis.trim();
        if (notes.trim()) payload.notes = notes.trim();

        const res = await apiFetch<{ success: true; data: { prescription: { id: string } } }>(
          '/api/v1/prescriptions',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        );
        rxId = res.data.prescription.id;
        setCreatedPrescriptionId(rxId);
      }

      if (imageFile) {
        const compressed = compressedBlob ?? (await compressImageTo300KB(imageFile));
        const token = getStoredToken();
        const uploadRes = await fetch(`${API_URL}/api/v1/prescriptions/${rxId}/image`, {
          method: 'POST',
          headers: {
            'Content-Type': compressed.type || 'image/jpeg',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: compressed,
        });
        if (!uploadRes.ok) {
          throw new Error(
            bn
              ? 'প্রেসক্রিপশন সেভ হয়েছে, কিন্তু ছবি আপলোড ব্যর্থ হয়েছে। আবার চাপলে শুধু ছবিই আপলোড হবে।'
              : 'Prescription saved, but image upload failed. Retry to upload only the photo.',
          );
        }
      }

      setSuccessMsg(
        bn
          ? 'প্রেসক্রিপশন সংরক্ষণ হয়েছে! এবার ওষুধের সময় যোগ করুন।'
          : 'Prescription saved! Now add medicine schedules.',
      );
      setStep(2);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(bn ? err.messageBn : err.messageEn);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : bn
              ? 'প্রেসক্রিপশন সংরক্ষণ হয়নি।'
              : 'Could not save prescription.',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSearch(overrideQuery?: string) {
    const raw = (overrideQuery ?? query).trim();
    if (!raw) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const q = encodeURIComponent(raw);
      const res = await apiFetch<{
        success: true;
        data: { items?: MedicineSearchItem[]; brands?: MedicineSearchItem[] };
      }>(`/api/v1/medicines/search?q=${q}&limit=10`);
      const found = res.data.items ?? res.data.brands ?? [];
      if (found.length > 0) {
        setSearchResults(found);
      } else {
        // Typo-tolerant fallback across catalog (Bangla & English)
        const catRes = await apiFetch<{
          success: true;
          data: { items?: MedicineSearchItem[]; brands?: MedicineSearchItem[] };
        }>('/api/v1/medicines/search?limit=100');
        const pool = catRes.data.items ?? catRes.data.brands ?? [];
        setSearchResults(
          smartFilterAndRank(pool, raw, (b) => [
            b.name_en,
            b.name_bn,
            b.company,
            b.dosage_form,
          ]).slice(0, 10),
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? bn
            ? err.messageBn
            : err.messageEn
          : bn
            ? 'ওষুধ খুঁজতে সমস্যা হয়েছে।'
            : 'Medicine search failed.',
      );
    } finally {
      setSearching(false);
    }
  }

  // Live instant suggestions from the very first typed character (Bangla, English, or typo)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void handleSearch(trimmed);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  function addTimeSlot() {
    if (/^\d{2}:\d{2}$/.test(newSlot) && !timeSlots.includes(newSlot)) {
      setTimeSlots([...timeSlots, newSlot].sort());
    }
  }

  function removeTimeSlot(slot: string) {
    setTimeSlots(timeSlots.filter((s) => s !== slot));
  }

  async function saveSchedule(addAnother: boolean) {
    setError(null);
    setSuccessMsg(null);

    if (!selectedBrand && !customName.trim()) {
      setError(
        bn
          ? 'তালিকা থেকে ওষুধ নির্বাচন করুন অথবা কাস্টম ওষুধের নাম লিখুন।'
          : 'Select a medicine from the list or enter a custom medicine name.',
      );
      return;
    }

    if (scheduleType !== 'prn' && timeSlots.length === 0) {
      setError(bn ? 'অন্তত একটি ওষুধ খাওয়ার সময় যোগ করুন।' : 'Add at least one time slot.');
      return;
    }

    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        prescriptionId: createdPrescriptionId,
        dosageQty: Number(dosageQty),
        dosageUnit: dosageUnit.trim() || 'tablet',
        scheduleType,
        timeSlots: scheduleType === 'prn' ? [] : timeSlots,
        startDate,
      };
      if (patientId) body.patientId = patientId;
      if (selectedBrand) {
        body.brandId = selectedBrand.id;
      } else {
        body.customName = customName.trim();
      }
      if (endDate) body.endDate = endDate;
      if (pillColor.trim()) body.pillColor = pillColor.trim();
      if (stockCount.trim() !== '') body.stockCount = Number(stockCount);
      if (refillThresholdDays.trim() !== '') body.refillThresholdDays = Number(refillThresholdDays);

      await apiFetch('/api/v1/schedules', {
        method: 'POST',
        body: JSON.stringify(body),
      });

      setAddedCount((c) => c + 1);
      setSelectedBrand(null);
      setCustomName('');
      setPillColor('');
      setQuery('');
      setSearchResults([]);
      setStockCount('');
      setEndDate('');
      onSavedItem?.();

      if (addAnother) {
        setSuccessMsg(
          bn
            ? 'ওষুধটি যুক্ত হয়েছে! নিচে আরেকটি ওষুধ যোগ করুন।'
            : 'Medicine saved! Add another medicine below.',
        );
      } else {
        onComplete?.();
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? bn
            ? err.messageBn
            : err.messageEn
          : bn
            ? 'শিডিউল সংরক্ষণ করা যায়নি।'
            : 'Could not save schedule.',
      );
    } finally {
      setBusy(false);
    }
  }

  function handleSubmitStep2(e: FormEvent) {
    e.preventDefault();
    void saveSchedule(false);
  }

  const content = (
    <div className="space-y-5">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {directScheduleMode
                ? bn
                  ? 'সরাসরি নতুন ওষুধ যোগ করুন'
                  : 'Add Medicine Directly'
                : step === 1
                  ? bn
                    ? 'ধাপ ১/২: ডাক্তার ও ছবি'
                    : 'Step 1/2: Doctor & Photo'
                  : bn
                    ? 'ধাপ ২/২: ওষুধ ও সময় যোগ করুন'
                    : 'Step 2/2: Add Medicine & Times'}
            </h2>
          </div>
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              {bn ? 'বন্ধ করুন' : 'Close'}
            </Button>
          )}
        </div>
      )}

      {embedded && !directScheduleMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--tint-indigo)] px-4 py-2.5 text-sm font-bold text-[var(--primary)]">
          <span>
            {step === 1
              ? bn
                ? 'ধাপ ১/২: ডাক্তারের তথ্য ও ছবি'
                : 'Step 1/2: Doctor Info & Photo'
              : bn
                ? 'ধাপ ২/২: ওষুধ ও খাওয়ার সময় যোগ করুন'
                : 'Step 2/2: Add Medicines & Times'}
          </span>
          {addedCount > 0 && (
            <span className="text-[var(--safe)]">
              {bn
                ? `যুক্ত ওষুধ: ${fmtNum(addedCount, bn)}টি`
                : `Added: ${fmtNum(addedCount, bn)}`}
            </span>
          )}
        </div>
      )}

      {embedded && directScheduleMode && addedCount > 0 && (
        <p className="rounded-xl bg-[var(--tint-emerald)] px-4 py-2 text-sm font-bold text-[var(--safe)]">
          {bn
            ? `এই সেশনে যুক্ত ওষুধ: ${fmtNum(addedCount, bn)}টি`
            : `Medicines added: ${fmtNum(addedCount, bn)}`}
        </p>
      )}

      {error && <Toast tone="danger" message={error} onClose={() => setError(null)} />}
      {successMsg && (
        <Toast tone="safe" message={successMsg} onClose={() => setSuccessMsg(null)} />
      )}

      {step === 1 ? (
        <form onSubmit={handleCreatePrescription} className="space-y-4">
          <Input
            id="rx-doctor"
            label={bn ? 'ডাক্তারের নাম *' : 'Doctor Name *'}
            placeholder={bn ? 'যেমন: ডা. রহমান' : 'e.g. Dr. Rahman'}
            value={doctorName}
            onChange={(e) => setDoctorName(e.target.value)}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="rx-date"
              label={bn ? 'প্রেসক্রিপশনের তারিখ *' : 'Prescribed Date *'}
              type="date"
              value={prescribedDate}
              onChange={(e) => setPrescribedDate(e.target.value)}
              required
            />
            <Input
              id="rx-diagnosis"
              label={bn ? 'রোগ/সমস্যা (ঐচ্ছিক)' : 'Diagnosis (optional)'}
              placeholder={bn ? 'যেমন: উচ্চ রক্তচাপ' : 'e.g. Hypertension'}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
            />
          </div>
          <Input
            id="rx-notes"
            label={bn ? 'নোট (ঐচ্ছিক)' : 'Notes (optional)'}
            placeholder={bn ? 'ডাক্তারের বিশেষ পরামর্শ...' : "Doctor's notes..."}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="space-y-2">
            <label
              htmlFor="rx-image"
              className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--navbar)] px-4 py-3 text-base font-medium text-[var(--ink)]"
            >
              <Upload className="h-5 w-5 text-[var(--primary)]" />
              <span>
                {imageFile
                  ? imageFile.name
                  : bn
                    ? 'প্রেসক্রিপশনের ছবি আপলোড করুন (সর্বোচ্চ ৩০০KB কমপ্রেস হবে)'
                    : 'Upload prescription photo (compressed <= 300KB)'}
              </span>
            </label>
            <input
              id="rx-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
            />
            {compressedInfo && (
              <p className="flex items-center gap-1.5 text-sm font-medium text-[var(--safe)]">
                <FileImage className="h-4 w-4" />
                <span>{compressedInfo}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button type="submit" variant="accent" disabled={busy}>
              {busy
                ? bn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : bn
                  ? 'সংরক্ষণ করে ওষুধ যোগ করুন'
                  : 'Save & Add Medicines'}
            </Button>
          </div>
        </form>
      ) : (
        <div className={previewUrl ? 'grid gap-4 lg:grid-cols-12' : ''}>
          {previewUrl && (
            <div className="lg:col-span-5">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-2">
                <p className="mb-2 text-sm font-medium text-[var(--muted)]">
                  {bn ? 'আপলোডকৃত প্রেসক্রিপশন ছবি' : 'Uploaded Prescription'}
                </p>
                <img
                  src={previewUrl}
                  alt={bn ? 'প্রেসক্রিপশনের ছবি' : 'Prescription preview'}
                  className="max-h-[420px] w-full rounded object-contain"
                />
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmitStep2}
            className={`space-y-4 ${previewUrl ? 'lg:col-span-7' : ''}`}
          >
            <div className="space-y-2">
              <label htmlFor="med-search" className="text-sm font-medium text-[var(--ink)]">
                {bn ? 'তালিকা থেকে ওষুধ খুঁজুন' : 'Search Medicine Catalog'}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="med-search"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearch();
                    }
                  }}
                  placeholder={bn ? 'যেমন: Napa, Amlodipine, Seclo...' : 'e.g. Napa, Amlodipine, Seclo...'}
                  className="min-h-[48px] flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handleSearch()}
                  disabled={searching}
                >
                  <Search className="h-5 w-5" />
                  <span>{searching ? (bn ? 'খুঁজছে...' : 'Searching...') : bn ? 'খুঁজুন' : 'Search'}</span>
                </Button>
              </div>

              {searchResults.length > 0 && (
                <div className="max-h-[216px] overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--card)] divide-y divide-[var(--border)]">
                  {searchResults.map((item) => {
                    const isSelected = selectedBrand?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSelectedBrand(item);
                          setCustomName('');
                          setDosageUnit(item.dosage_form || 'tablet');
                          setSearchResults([]);
                        }}
                        className={`flex min-h-[44px] w-full cursor-pointer items-center px-4 py-2 text-left text-base font-medium transition-colors ${
                          isSelected
                            ? 'bg-[var(--tint-emerald)] font-bold text-[var(--safe)]'
                            : 'text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]'
                        }`}
                      >
                        <span className="truncate">
                          {formatMedicineName(item.name_en, item.name_bn)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedBrand ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--safe)] bg-[var(--navbar)] p-3">
                <div>
                  <p className="text-lg font-bold text-[var(--ink)]">
                    {formatMedicineName(selectedBrand.name_en, selectedBrand.name_bn)}
                  </p>
                  <p className="text-sm text-[var(--muted)]">{selectedBrand.company}</p>
                </div>
                <Button type="button" variant="secondary" onClick={() => setSelectedBrand(null)}>
                  {bn ? 'বদলান' : 'Change'}
                </Button>
              </div>
            ) : (
              <Input
                id="custom-med-name"
                label={bn ? 'অথবা কাস্টম ওষুধের নাম লিখুন' : 'Or enter a custom medicine name'}
                placeholder={bn ? 'তালিকায় না থাকলে এখানে লিখুন' : 'If not listed in catalog'}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
              />
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                id="dosage-qty"
                label={bn ? 'পরিমাণ *' : 'Dosage qty *'}
                type="number"
                step="any"
                min="0.25"
                value={dosageQty}
                onChange={(e) => setDosageQty(e.target.value)}
                required
              />
              <Input
                id="dosage-unit"
                label={bn ? 'একক *' : 'Unit *'}
                value={dosageUnit}
                onChange={(e) => setDosageUnit(e.target.value)}
                required
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="schedule-type" className="text-sm font-medium text-[var(--ink)]">
                  {bn ? 'কখন খাবেন' : 'When to take'}
                </label>
                <select
                  id="schedule-type"
                  value={scheduleType}
                  onChange={(e) => setScheduleType(e.target.value as ScheduleTypeValue)}
                  className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
                >
                  <option value="fixed_time">{bn ? 'নির্দিষ্ট সময়' : 'Fixed time'}</option>
                  <option value="meal_relative">{bn ? 'খাবারের আগে/পরে' : 'Meal relative'}</option>
                  <option value="prn">{bn ? 'প্রয়োজন হলে' : 'As needed'}</option>
                </select>
              </div>
            </div>

            {scheduleType !== 'prn' && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-[var(--ink)]">
                  {bn ? 'খাওয়ার সময়সমূহ' : 'Time Slots'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {timeSlots.map((slot) => (
                    <span
                      key={slot}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--navbar)] px-3 text-base font-medium text-[var(--ink)] tabular-nums"
                    >
                      {formatClock24ToLabel(slot, bn)}
                      <button
                        type="button"
                        onClick={() => removeTimeSlot(slot)}
                        aria-label={`${slot} remove`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[var(--danger)] transition-colors hover:bg-[var(--tint-rose)] active:opacity-80"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="time"
                      value={newSlot}
                      onChange={(e) => setNewSlot(e.target.value)}
                      className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                    />
                    <Button type="button" variant="secondary" onClick={addTimeSlot}>
                      <Plus className="h-5 w-5" />
                      <span>{bn ? 'সময় যোগ করুন' : 'Add Time'}</span>
                    </Button>
                  </div>
                  <p className="text-sm text-[var(--muted)]">
                    {bn
                      ? 'উপরে যোগ করা সময়গুলোতে রিমাইন্ডার যাবে। নতুন সময় বেছে নিয়ে "+ সময় যোগ করুন" চাপুন।'
                      : 'Reminders fire at the listed times above. Pick a time and click "+ Add Time" to include it.'}
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                id="start-date"
                label={bn ? 'শুরুর তারিখ *' : 'Start Date *'}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
              <Input
                id="end-date"
                label={bn ? 'শেষ তারিখ (ঐচ্ছিক)' : 'End Date (optional)'}
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
              <Input
                id="stock-count"
                label={bn ? 'বর্তমান স্টক (ঐচ্ছিক)' : 'Current Stock (optional)'}
                type="number"
                min="0"
                placeholder="30"
                value={stockCount}
                onChange={(e) => setStockCount(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button type="submit" variant="accent" disabled={busy}>
                {busy
                  ? bn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : bn
                    ? 'সংরক্ষণ করে শেষ করুন'
                    : 'Save & Finish'}
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={busy}
                onClick={() => void saveSchedule(true)}
              >
                <Plus className="h-5 w-5" />
                <span>{bn ? 'আরেকটি ওষুধ যোগ করুন' : 'Save & Add Another'}</span>
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );

  if (embedded) return content;
  return <Card>{content}</Card>;
}
