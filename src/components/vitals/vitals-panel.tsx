'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Disclaimer } from '@/components/ui/disclaimer';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast } from '@/components/ui/toast';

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
            ? 'Vitals তথ্য লোড করা যায়নি।'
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
    setBusy(true);
    setToast(null);
    try {
      const body: Record<string, unknown> = {};
      if (systolicBp.trim()) body.systolicBp = Number(systolicBp);
      if (diastolicBp.trim()) body.diastolicBp = Number(diastolicBp);
      if (bloodSugar.trim()) {
        body.bloodSugarMmol = Number(bloodSugar);
        body.measurementContext = context;
      }
      if (weightKg.trim()) body.weightKg = Number(weightKg);
      if (pulseBpm.trim()) body.pulseBpm = Number(pulseBpm);
      if (note.trim()) body.note = note.trim();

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
                ? 'সতর্কতা! অস্বাভাবিক মান পাওয়া গেছে ও VITAL_ALERT পাঠানো হয়েছে।'
                : 'Alert! Abnormal reading detected and VITAL_ALERT sent.',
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
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[var(--primary)]" />
            <h2 className="text-lg font-bold text-[var(--ink)]">
              {bn ? 'নতুন BP / সুগার / ওজন লিখুন' : 'Log BP / Blood Sugar / Weight'}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                id="vital-sys"
                label={bn ? 'BP উপরে (Systolic)' : 'Systolic BP'}
                type="number"
                placeholder="120"
                value={systolicBp}
                onChange={(e) => setSystolicBp(e.target.value)}
              />
              <Input
                id="vital-dia"
                label={bn ? 'BP নিচে (Diastolic)' : 'Diastolic BP'}
                type="number"
                placeholder="80"
                value={diastolicBp}
                onChange={(e) => setDiastolicBp(e.target.value)}
              />
              <Input
                id="vital-sugar"
                label={bn ? 'ব্লাড সুগার (mmol/L)' : 'Blood Sugar (mmol/L)'}
                type="number"
                step="0.1"
                placeholder="5.8"
                value={bloodSugar}
                onChange={(e) => setBloodSugar(e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="vital-context" className="text-sm font-medium text-[var(--ink)]">
                  {bn ? 'সুগার মাপার সময়' : 'Measurement Context'}
                </label>
                <select
                  id="vital-context"
                  value={context}
                  onChange={(e) =>
                    setContext(e.target.value as 'FASTING' | 'AFTER_MEAL' | 'RANDOM')
                  }
                  className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                >
                  <option value="FASTING">{bn ? 'খালি পেটে' : 'Fasting'}</option>
                  <option value="AFTER_MEAL">{bn ? 'খাওয়ার পর' : 'After meal'}</option>
                  <option value="RANDOM">{bn ? 'যেকোনো সময়' : 'Random'}</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                id="vital-weight"
                label={bn ? 'ওজন (kg)' : 'Weight (kg)'}
                type="number"
                step="0.1"
                placeholder="65"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
              />
              <Input
                id="vital-pulse"
                label={bn ? 'পালস (bpm)' : 'Pulse (bpm)'}
                type="number"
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

            <Button type="submit" variant="accent" disabled={busy}>
              <Plus className="h-5 w-5" />
              <span>
                {busy ? (bn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : bn ? 'পরিমাপ সেভ করুন' : 'Save Reading'}
              </span>
            </Button>
          </form>
        </Card>
      )}

      <Card className="space-y-3">
        <h3 className="text-lg font-bold text-[var(--ink)]">
          {bn ? 'গত ১৪ দিনের রেকর্ড' : 'Last 14 Days Records'}
        </h3>
        {loading ? (
          <Skeleton className="h-24 w-full" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadVitals()} />
        ) : vitals.length === 0 ? (
          <EmptyState
            message={bn ? 'এখনো কোনো BP বা সুগার রেকর্ড করা হয়নি।' : 'No BP or sugar readings logged yet.'}
          />
        ) : (
          <div className="space-y-2">
            {vitals.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3"
              >
                <div className="space-y-0.5 text-base text-[var(--ink)]">
                  <div className="flex flex-wrap gap-3 font-medium">
                    {(v.systolicBp !== null || v.diastolicBp !== null) && (
                      <span>
                        BP: {v.systolicBp ?? '-'}/{v.diastolicBp ?? '-'} mmHg
                      </span>
                    )}
                    {v.bloodSugarMmol !== null && (
                      <span>
                        {bn ? 'সুগার:' : 'Sugar:'} {v.bloodSugarMmol} mmol/L
                      </span>
                    )}
                    {v.weightKg !== null && (
                      <span>
                        {bn ? 'ওজন:' : 'Weight:'} {v.weightKg} kg
                      </span>
                    )}
                    {v.pulseBpm !== null && (
                      <span>
                        {bn ? 'পালস:' : 'Pulse:'} {v.pulseBpm} bpm
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--muted)]">
                    {new Date(v.measuredAt).toLocaleString(bn ? 'bn-BD' : 'en-GB')}
                    {v.note ? ` • ${v.note}` : ''}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border bg-[var(--card)] px-3 py-1 text-sm font-medium ${
                    v.isAbnormal
                      ? 'border-[var(--danger)] text-[var(--danger)]'
                      : 'border-[var(--safe)] text-[var(--safe)]'
                  }`}
                >
                  {v.isAbnormal ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>{v.isAbnormal ? (bn ? 'সতর্কতা' : 'Alert') : bn ? 'স্বাভাবিক' : 'Normal'}</span>
                </span>
              </div>
            ))}
          </div>
        )}
        <Disclaimer variant="card" />
      </Card>
    </div>
  );
}
