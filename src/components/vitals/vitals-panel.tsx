'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum } from '@/lib/patient-format';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Input } from '@/components/ui/input';
import { CustomSelect } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast } from '@/components/ui/toast';

function getTodayDateStr(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export interface VitalItem {
  id: string;
  systolicBp: number | null;
  diastolicBp: number | null;
  bloodSugarMmol: number | null;
  measurementContext: 'FASTING' | 'AFTER_MEAL' | 'RANDOM' | null;
  weightKg: number | null;
  pulseBpm: number | null;
  isAbnormal: boolean;
  note: string | null;
  measuredAt: string;
}

export interface VitalsPanelProps {
  patientId: string;
  readOnly?: boolean;
}

export function VitalsPanel({ patientId, readOnly = false }: VitalsPanelProps) {
  const { lang } = useApp();
  const bn = lang === 'bn';
  const bnRef = useRef(bn);
  bnRef.current = bn;

  const [vitals, setVitals] = useState<VitalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const [systolicBp, setSystolicBp] = useState('');
  const [diastolicBp, setDiastolicBp] = useState('');
  const [bloodSugar, setBloodSugar] = useState('');
  const [context, setContext] = useState<'FASTING' | 'AFTER_MEAL' | 'RANDOM'>('FASTING');
  const [weightKg, setWeightKg] = useState('');
  const [pulseBpm, setPulseBpm] = useState('');
  const [measureDate, setMeasureDate] = useState<string>(() => getTodayDateStr());
  const [note, setNote] = useState('');

  const loadVitals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ success: true; data: { vitals: VitalItem[] } }>(
        `/api/v1/patients/${patientId}/vitals?days=14`,
      );
      setVitals(res.data.vitals);
    } catch (err) {
      const isBn = bnRef.current;
      setError(
        err instanceof ApiError
          ? isBn
            ? err.messageBn
            : err.messageEn
          : isBn
            ? 'প্রেশার-সুগারের তথ্য লোড করা যায়নি।'
            : 'Could not load vitals.',
      );
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void loadVitals();
  }, [loadVitals]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setToast(null);
    const hasSys = systolicBp.trim() !== '';
    const hasDia = diastolicBp.trim() !== '';
    const hasSugar = bloodSugar.trim() !== '';
    const hasWeight = weightKg.trim() !== '';
    const hasPulse = pulseBpm.trim() !== '';

    if (!hasSys && !hasDia && !hasSugar && !hasWeight && !hasPulse) {
      setToast({
        tone: 'warn',
        message: bn
          ? 'সংরক্ষণের আগে কমপক্ষে একটি পরিমাপ লিখুন (যেমন: প্রেশার, সুগার, ওজন বা পালস)।'
          : 'Enter at least one reading (BP, sugar, weight, or pulse) before saving.',
      });
      return;
    }

    if (hasSys !== hasDia) {
      setToast({
        tone: 'warn',
        message: bn
          ? 'প্রেশারের উপরের এবং নিচের—দুটি মানই লিখুন।'
          : 'Please enter both systolic and diastolic BP values.',
      });
      return;
    }

    setBusy(true);
    try {
      const body: Record<string, unknown> = {};
      if (hasSys) body.systolicBp = Number(systolicBp);
      if (hasDia) body.diastolicBp = Number(diastolicBp);
      if (hasSugar) {
        body.bloodSugarMmol = Number(bloodSugar);
        body.measurementContext = context;
      }
      if (hasWeight) body.weightKg = Number(weightKg);
      if (hasPulse) body.pulseBpm = Number(pulseBpm);
      if (note.trim()) body.note = note.trim();
      if (measureDate) {
        // Anchor selected calendar date cleanly in Asia/Dhaka (+06:00)
        const now = new Date();
        const todayStr = getTodayDateStr();
        const hhmm =
          measureDate === todayStr
            ? new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Asia/Dhaka',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }).format(now)
            : '12:00';
        const localIso = new Date(`${measureDate}T${hhmm}:00+06:00`).toISOString();
        body.measuredAt = localIso;
      }

      const res = await apiFetch<{ success: true; data: { vital: VitalItem } }>(
        `/api/v1/patients/${patientId}/vitals`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      );
      setToast(
        res.data.vital.isAbnormal
          ? {
              tone: 'danger',
              message: bn
                ? 'সতর্কতা! অস্বাভাবিক মান পাওয়া গেছে এবং পরিবারের সদস্যদের জানানো হয়েছে।'
                : 'Alert! Abnormal reading detected and family members were notified.',
            }
          : {
              tone: 'safe',
              message: bn ? 'স্বাস্থ্য পরিমাপ সংরক্ষণ হয়েছে।' : 'Vital reading saved.',
            },
      );
      setSystolicBp('');
      setDiastolicBp('');
      setBloodSugar('');
      setWeightKg('');
      setPulseBpm('');
      setMeasureDate(getTodayDateStr());
      setNote('');
      await loadVitals();
    } catch (err) {
      setToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'পরিমাপ সংরক্ষণ করা যায়নি।'
              : 'Failed to save vital reading.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      {!readOnly && (
        <section className="space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[var(--primary)]" />
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn ? 'নতুন প্রেশার / সুগার / ওজন লিখুন' : 'Log BP / Blood Sugar / Weight'}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                id="vital-sys"
                label={bn ? 'উপরের প্রেশার' : 'Systolic BP'}
                type="number"
                min="40"
                max="300"
                placeholder="120"
                value={systolicBp}
                onChange={(e) => setSystolicBp(e.target.value)}
              />
              <Input
                id="vital-dia"
                label={bn ? 'নিচের প্রেশার' : 'Diastolic BP'}
                type="number"
                min="20"
                max="200"
                placeholder="80"
                value={diastolicBp}
                onChange={(e) => setDiastolicBp(e.target.value)}
              />
              <Input
                id="vital-sugar"
                label={bn ? 'ব্লাড সুগার (মিলিমোল/লি.)' : 'Blood Sugar (mmol/L)'}
                type="number"
                step="0.1"
                min="0.5"
                max="50"
                placeholder="5.8"
                value={bloodSugar}
                onChange={(e) => setBloodSugar(e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-[var(--ink)]">
                  {bn ? 'সুগার মাপার সময়' : 'Measurement Context'}
                </span>
                <CustomSelect
                  fullWidth
                  ariaLabel={bn ? 'সুগার মাপার সময়' : 'Measurement Context'}
                  value={context}
                  onChange={(val) => setContext(val as 'FASTING' | 'AFTER_MEAL' | 'RANDOM')}
                  options={[
                    { value: 'FASTING', label: bn ? 'খালি পেটে' : 'Fasting' },
                    { value: 'AFTER_MEAL', label: bn ? 'খাওয়ার পর' : 'After meal' },
                    { value: 'RANDOM', label: bn ? 'যেকোনো সময়' : 'Random' },
                  ]}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                id="vital-date"
                label={bn ? 'পরিমাপের তারিখ' : 'Date'}
                type="date"
                max={getTodayDateStr()}
                value={measureDate}
                onChange={(e) => setMeasureDate(e.target.value)}
              />
              <Input
                id="vital-weight"
                label={bn ? 'ওজন (কেজি)' : 'Weight (kg)'}
                type="number"
                step="0.1"
                min="1"
                max="350"
                placeholder="65"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
              />
              <Input
                id="vital-pulse"
                label={bn ? 'পালস (বিপিএম)' : 'Pulse (bpm)'}
                type="number"
                min="20"
                max="250"
                placeholder="72"
                value={pulseBpm}
                onChange={(e) => setPulseBpm(e.target.value)}
              />
              <Input
                id="vital-note"
                label={bn ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
                placeholder={bn ? 'যেমন: মাথা হালকা লাগছে' : 'e.g. Feeling dizzy'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <Button type="submit" variant="accent" className="rounded-full px-6" disabled={busy}>
              <Plus className="h-5 w-5" />
              <span>
                {busy ? (bn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : bn ? 'পরিমাপ সেভ করুন' : 'Save Reading'}
              </span>
            </Button>
          </form>
        </section>
      )}

      <section className="space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
        <h3 className="text-lg font-bold text-[var(--ink)]">
          {bn ? `গত ${fmtNum(14, bn)} দিনের রেকর্ড` : 'Last 14 Days Records'}
        </h3>
        {loading ? (
          <Skeleton className="h-24 w-full" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadVitals()} />
        ) : vitals.length === 0 ? (
          <EmptyState
            message={
              bn
                ? 'এখনো কোনো প্রেশার বা সুগার রেকর্ড করা হয়নি।'
                : 'No BP or sugar readings logged yet.'
            }
          />
        ) : (
          <div className="space-y-2">
            {vitals.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--navbar)] p-3.5"
              >
                <div className="space-y-0.5 text-base text-[var(--ink)] tabular-nums">
                  <div className="flex flex-wrap gap-3 font-medium">
                    {(v.systolicBp !== null || v.diastolicBp !== null) && (
                      <span>
                        {bn ? 'প্রেশার:' : 'BP:'}{' '}
                        {v.systolicBp !== null ? fmtNum(v.systolicBp, bn) : '-'}/
                        {v.diastolicBp !== null ? fmtNum(v.diastolicBp, bn) : '-'}{' '}
                        {bn ? 'মি.মি. পারদ' : 'mmHg'}
                      </span>
                    )}
                    {v.bloodSugarMmol !== null && (
                      <span>
                        {bn ? 'সুগার:' : 'Sugar:'} {fmtNum(v.bloodSugarMmol, bn)}{' '}
                        {bn ? 'মিলিমোল/লি.' : 'mmol/L'}
                      </span>
                    )}
                    {v.weightKg !== null && (
                      <span>
                        {bn ? 'ওজন:' : 'Weight:'} {fmtNum(v.weightKg, bn)} {bn ? 'কেজি' : 'kg'}
                      </span>
                    )}
                    {v.pulseBpm !== null && (
                      <span>
                        {bn ? 'পালস:' : 'Pulse:'} {fmtNum(v.pulseBpm, bn)} {bn ? 'বিপিএম' : 'bpm'}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--muted)]">
                    {new Date(v.measuredAt).toLocaleString(bn ? 'bn-BD' : 'en-GB')}
                    {v.note ? ` • ${v.note}` : ''}
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold text-white ${
                    v.isAbnormal ? 'bg-[var(--danger)]' : 'bg-[var(--safe)]'
                  }`}
                >
                  {v.isAbnormal ? (
                    <AlertTriangle className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                  )}
                  <span>{v.isAbnormal ? (bn ? 'সতর্কতা' : 'Alert') : bn ? 'স্বাভাবিক' : 'Normal'}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
