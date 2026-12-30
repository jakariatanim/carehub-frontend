'use client';

import { useState, type FormEvent } from 'react';
import { FileImage, Plus, Search, Trash2, Upload } from 'lucide-react';
import { API_URL, ApiError, apiFetch, getStoredToken } from '@/lib/api';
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
  /** Called after prescription & optional schedule are saved. */
  onComplete?: () => void;
  onCancel?: () => void;
}

type ScheduleTypeValue = 'fixed_time' | 'meal_relative' | 'prn';

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export function PrescriptionWizard({ patientId, onComplete, onCancel }: PrescriptionWizardProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Step 1: Prescription details
  const [doctorName, setDoctorName] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [prescribedDate, setPrescribedDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [compressedInfo, setCompressedInfo] = useState<string | null>(null);
  const [createdPrescriptionId, setCreatedPrescriptionId] = useState<string | null>(null);

  // Step 2: Medicine & schedule
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MedicineSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<MedicineSearchItem | null>(null);
  const [customName, setCustomName] = useState('');
  const [dosageQty, setDosageQty] = useState('1');
  const [dosageUnit, setDosageUnit] = useState('tablet');
  const [scheduleType, setScheduleType] = useState<ScheduleTypeValue>('fixed_time');
  const [timeSlots, setTimeSlots] = useState<string[]>(['08:00', '20:00']);
  const [newSlot, setNewSlot] = useState('13:00');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [endDate, setEndDate] = useState('');
  const [stockCount, setStockCount] = useState('');
  const [refillThresholdDays, setRefillThresholdDays] = useState('3');

  async function handleFileSelect(file: File | null) {
    setImageFile(file);
    setCompressedInfo(null);
    if (!file) return;
    try {
      const compressed = await compressImageTo300KB(file);
      const kb = Math.round(compressed.size / 1024);
      setCompressedInfo(`কমপ্রেস সম্পন্ন: ${kb} KB (${compressed.type.replace('image/', '').toUpperCase()})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি কমপ্রেস করা যায়নি।');
      setImageFile(null);
    }
  }

  async function handleCreatePrescription(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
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
      const rxId = res.data.prescription.id;
      setCreatedPrescriptionId(rxId);

      if (imageFile) {
        const compressed = await compressImageTo300KB(imageFile);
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
          throw new Error('প্রেসক্রিপশন সেভ হয়েছে, কিন্তু ছবি আপলোড ব্যর্থ হয়েছে।');
        }
      }

      setSuccessMsg('প্রেসক্রিপশন সংরক্ষণ হয়েছে! এবার ওষুধের সময় যোগ করুন।');
      setStep(2);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.messageBn);
      } else {
        setError(err instanceof Error ? err.message : 'প্রেসক্রিপশন সংরক্ষণ হয়নি।');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSearch() {
    setSearching(true);
    setError(null);
    try {
      const q = encodeURIComponent(query.trim());
      const res = await apiFetch<{ success: true; data: { items?: MedicineSearchItem[]; brands?: MedicineSearchItem[] } }>(
        `/api/v1/medicines/search?q=${q}&limit=8`,
      );
      const list = res.data.items ?? res.data.brands ?? [];
      setSearchResults(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageBn : 'ওষুধ খুঁজতে সমস্যা হয়েছে।');
    } finally {
      setSearching(false);
    }
  }

  function addTimeSlot() {
    if (/^\d{2}:\d{2}$/.test(newSlot) && !timeSlots.includes(newSlot)) {
      setTimeSlots([...timeSlots, newSlot].sort());
    }
  }

  function removeTimeSlot(slot: string) {
    setTimeSlots(timeSlots.filter((s) => s !== slot));
  }

  async function handleSaveSchedule(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!selectedBrand && !customName.trim()) {
      setError('তালিকা থেকে ওষুধ নির্বাচন করুন অথবা কাস্টম ওষুধের নাম লিখুন।');
      return;
    }

    if (scheduleType !== 'prn' && timeSlots.length === 0) {
      setError('অন্তত একটি ওষুধ খাওয়ার সময় যোগ করুন।');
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
      if (stockCount.trim() !== '') body.stockCount = Number(stockCount);
      if (refillThresholdDays.trim() !== '') body.refillThresholdDays = Number(refillThresholdDays);

      await apiFetch('/api/v1/schedules', {
        method: 'POST',
        body: JSON.stringify(body),
      });

      setSuccessMsg('ওষুধের শিডিউল সফলভাবে যুক্ত হয়েছে।');
      setSelectedBrand(null);
      setCustomName('');
      setQuery('');
      setSearchResults([]);
      onComplete?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.messageBn : 'শিডিউল সংরক্ষণ করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <h2 className="text-lg font-bold text-[var(--ink)]">
          {step === 1 ? 'ধাপ ১/২: প্রেসক্রিপশন তথ্য ও ছবি' : 'ধাপ ২/২: ওষুধ ও খাওয়ার সময় যোগ করুন'}
        </h2>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            বন্ধ করুন
          </Button>
        )}
      </div>

      {error && <Toast tone="danger" message={error} onClose={() => setError(null)} />}
      {successMsg && <Toast tone="safe" message={successMsg} onClose={() => setSuccessMsg(null)} />}

      {step === 1 ? (
        <form onSubmit={handleCreatePrescription} className="space-y-4">
          <Input
            id="rx-doctor"
            label="ডাক্তারের নাম *"
            placeholder="যেমন: ডা. রহমান"
            value={doctorName}
            onChange={(e) => setDoctorName(e.target.value)}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="rx-date"
              label="প্রেসক্রিপশনের তারিখ *"
              type="date"
              value={prescribedDate}
              onChange={(e) => setPrescribedDate(e.target.value)}
              required
            />
            <Input
              id="rx-diagnosis"
              label="রোগ/সমস্যা (ঐচ্ছিক)"
              placeholder="যেমন: উচ্চ রক্তচাপ"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
            />
          </div>
          <Input
            id="rx-notes"
            label="নোট (ঐচ্ছিক)"
            placeholder="ডাক্তারের বিশেষ পরামর্শ..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="space-y-2">
            <label
              htmlFor="rx-image"
              className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--navbar)] px-4 py-3 text-base font-medium text-[var(--ink)]"
            >
              <Upload className="h-5 w-5 text-[var(--primary)]" />
              <span>{imageFile ? imageFile.name : 'প্রেসক্রিপশনের ছবি আপলোড করুন (সর্বোচ্চ ৩০০KB কমপ্রেস হবে)'}</span>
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
              {busy ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করে ওষুধ যোগ করুন'}
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="med-search" className="text-sm font-medium text-[var(--ink)]">
              তালিকা থেকে ওষুধ খুঁজুন
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="med-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="যেমন: Napa, Amlodipine, Seclo..."
                className="min-h-[48px] flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
              />
              <Button type="button" variant="secondary" onClick={() => void handleSearch()} disabled={searching}>
                <Search className="h-5 w-5" />
                <span>{searching ? 'খুঁজছে...' : 'খুঁজুন'}</span>
              </Button>
            </div>

            {searchResults.length > 0 && (
              <div className="grid gap-2 pt-2 sm:grid-cols-2">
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
                      }}
                      className={`min-h-[48px] rounded-lg border p-3 text-left transition ${
                        isSelected
                          ? 'border-[var(--primary)] bg-[var(--navbar)]'
                          : 'border-[var(--border)] bg-[var(--card)] hover:bg-[var(--navbar)]'
                      }`}
                    >
                      <p className="text-base font-bold text-[var(--ink)]">{item.name_en}</p>
                      <p className="text-sm text-[var(--muted)]">
                        {item.company} • ৳{item.unit_price} / {item.price_unit}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedBrand ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--safe)] bg-[var(--navbar)] p-3">
              <div>
                <p className="text-lg font-bold text-[var(--ink)]">{selectedBrand.name_en}</p>
                <p className="text-sm text-[var(--muted)]">{selectedBrand.company}</p>
              </div>
              <Button type="button" variant="secondary" onClick={() => setSelectedBrand(null)}>
                বদলান
              </Button>
            </div>
          ) : (
            <Input
              id="custom-med-name"
              label="অথবা কাস্টম ওষুধের নাম লিখুন"
              placeholder="তালিকায় না থাকলে এখানে লিখুন"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              id="dosage-qty"
              label="প্রতিবারে পরিমাণ *"
              type="number"
              step="0.5"
              min="0.5"
              value={dosageQty}
              onChange={(e) => setDosageQty(e.target.value)}
              required
            />
            <Input
              id="dosage-unit"
              label="একক *"
              value={dosageUnit}
              onChange={(e) => setDosageUnit(e.target.value)}
              required
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="schedule-type" className="text-sm font-medium text-[var(--ink)]">
                ধরন
              </label>
              <select
                id="schedule-type"
                value={scheduleType}
                onChange={(e) => setScheduleType(e.target.value as ScheduleTypeValue)}
                className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
              >
                <option value="fixed_time">নির্দিষ্ট সময়</option>
                <option value="meal_relative">খাবারের আগে/পরে</option>
                <option value="prn">প্রয়োজন হলে (PRN)</option>
              </select>
            </div>
          </div>

          {scheduleType !== 'prn' && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--ink)]">খাওয়ার সময়সমূহ</p>
              <div className="flex flex-wrap gap-2">
                {timeSlots.map((slot) => (
                  <span
                    key={slot}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--navbar)] px-3 text-base font-medium text-[var(--ink)]"
                  >
                    {slot}
                    <button
                      type="button"
                      onClick={() => removeTimeSlot(slot)}
                      aria-label={`${slot} মুছুন`}
                      className="text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="time"
                  value={newSlot}
                  onChange={(e) => setNewSlot(e.target.value)}
                  className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                />
                <Button type="button" variant="secondary" onClick={addTimeSlot}>
                  <Plus className="h-5 w-5" />
                  <span>সময় যোগ করুন</span>
                </Button>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              id="start-date"
              label="শুরুর তারিখ *"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
            <Input
              id="end-date"
              label="শেষ তারিখ (ঐচ্ছিক)"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
            <Input
              id="stock-count"
              label="বর্তমান স্টক (ঐচ্ছিক)"
              type="number"
              min="0"
              placeholder="যেমন: 30"
              value={stockCount}
              onChange={(e) => setStockCount(e.target.value)}
            />
            <Input
              id="refill-days"
              label="রিফিল অ্যালার্ট (দিন আগে)"
              type="number"
              min="1"
              value={refillThresholdDays}
              onChange={(e) => setRefillThresholdDays(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? 'সংরক্ষণ হচ্ছে...' : 'শিডিউল সংরক্ষণ করুন'}
            </Button>
            {onComplete && (
              <Button type="button" variant="secondary" onClick={onComplete}>
                পরে যোগ করব
              </Button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
