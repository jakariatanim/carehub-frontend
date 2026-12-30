'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Flame,
  Phone,
  Plus,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useLiveEvents, type LiveEventPayload } from '@/lib/sse/useLiveEvents';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Disclaimer } from '@/components/ui/disclaimer';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Toast } from '@/components/ui/toast';

interface DoseItem {
  id: string;
  scheduleId: string;
  slotKey: string | null;
  scheduledAt: string;
  status: 'pending' | 'taken' | 'taken_late' | 'skipped' | 'missed' | 'cancelled';
  skipReason: string | null;
  takenAt: string | null;
  schedule: {
    id: string;
    nameEn: string;
    nameBn: string;
    dosageQty: number;
    dosageUnit: string;
    scheduleType: string;
    pillColor: string | null;
    stockCount: number | null;
  };
}

interface PrnScheduleItem {
  id: string;
  nameEn: string;
  nameBn: string;
  dosageQty: number;
  dosageUnit: string;
  stockCount: number | null;
}

interface TodayResponse {
  success: true;
  data: {
    date: string;
    timezone: string;
    doses: DoseItem[];
    prnDoses: DoseItem[];
    prnSchedules: PrnScheduleItem[];
    summary: {
      total: number;
      taken: number;
      skipped: number;
      missed: number;
      pending: number;
      streakDays: number;
    };
    patientCard: {
      name: string;
      bloodGroup: string | null;
      emergencyContactPhone: string | null;
      chronicConditions: string[];
      alarmSound: string;
      allergyCount: number;
    };
  };
}

function playOfflineChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore audio autoplay blocks cleanly
  }
}

function formatLocalTime(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

export default function PatientTodayPage() {
  const [data, setData] = useState<TodayResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warn' | 'danger'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Skip reason modal
  const [skipTarget, setSkipTarget] = useState<DoseItem | null>(null);
  const [skipReason, setSkipReason] = useState('');

  // 20-minute double-tap guard modal
  const [confirmTarget, setConfirmTarget] = useState<{
    doseId: string;
    status: 'taken' | 'taken_late';
    medicineName: string;
  } | null>(null);

  // Emergency card modal
  const [showEmergency, setShowEmergency] = useState(false);

  const loadToday = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await apiFetch<{ success: true; data: { user: { id: string } } }>('/api/v1/auth/me');
      const res = await apiFetch<TodayResponse>(`/api/v1/patients/${me.data.user.id}/doses/today`);
      setData(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageBn : 'আজকের ওষুধ লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);

  const handleLiveEvent = useCallback(
    (payload: LiveEventPayload) => {
      if (payload.event === 'dose_updated') {
        void loadToday();
      }
    },
    [loadToday],
  );
  useLiveEvents(true, handleLiveEvent);

  // Multi-tab synced local alarm check (scheduledAt <= now <= scheduledAt + 5m)
  useEffect(() => {
    if (!data) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      let ringed: string[] = [];
      try {
        ringed = JSON.parse(window.localStorage.getItem('carehub_ringed_doses') || '[]') as string[];
      } catch {
        ringed = [];
      }

      for (const d of data.doses) {
        if (d.status !== 'pending' || ringed.includes(d.id)) continue;
        const t = new Date(d.scheduledAt).getTime();
        if (now >= t && now <= t + 5 * 60 * 1000) {
          ringed.push(d.id);
          window.localStorage.setItem('carehub_ringed_doses', JSON.stringify(ringed.slice(-50)));
          playOfflineChime();
          setToast({
            tone: 'warn',
            message: `ওষুধ খাওয়ার সময় হয়েছে: ${d.schedule.nameEn}`,
          });
        }
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [data]);

  async function updateDose(
    doseId: string,
    status: 'taken' | 'taken_late' | 'skipped' | 'undo',
    options?: { skipReason?: string; confirm?: boolean; medicineName?: string },
  ) {
    setBusyId(doseId);
    try {
      await apiFetch(`/api/v1/doses/${doseId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(options?.skipReason ? { skipReason: options.skipReason } : {}),
          ...(options?.confirm ? { confirm: true } : {}),
        }),
      });
      setToast({
        tone: 'safe',
        message:
          status === 'taken' || status === 'taken_late'
            ? 'ডোজ খাওয়া হিসেবে সংরক্ষণ হয়েছে।'
            : status === 'skipped'
              ? 'ডোজ এড়িয়ে যাওয়া হিসেবে সংরক্ষণ হয়েছে।'
              : 'ডোজ আগের অবস্থায় ফিরিয়ে আনা হয়েছে।',
      });
      await loadToday();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DOUBLE_TAP_GUARD' && (status === 'taken' || status === 'taken_late')) {
        setConfirmTarget({
          doseId,
          status,
          medicineName: options?.medicineName || 'ওষুধ',
        });
      } else {
        setToast({
          tone: 'danger',
          message: err instanceof ApiError ? err.messageBn : 'আপডেট করতে সমস্যা হয়েছে।',
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSkipSubmit(e: FormEvent) {
    e.preventDefault();
    if (!skipTarget) return;
    const target = skipTarget;
    setSkipTarget(null);
    await updateDose(target.id, 'skipped', { skipReason: skipReason.trim() });
    setSkipReason('');
  }

  async function handleRecordPrn(scheduleId: string) {
    setBusyId(scheduleId);
    try {
      await apiFetch('/api/v1/doses/prn', {
        method: 'POST',
        body: JSON.stringify({ scheduleId }),
      });
      setToast({ tone: 'safe', message: 'PRN ডোজ সংরক্ষণ হয়েছে।' });
      await loadToday();
    } catch (err) {
      setToast({
        tone: 'danger',
        message: err instanceof ApiError ? err.messageBn : 'PRN ডোজ রেকর্ড করা যায়নি।',
      });
    } finally {
      setBusyId(null);
    }
  }

  function statusBadge(status: DoseItem['status']) {
    if (status === 'taken' || status === 'taken_late') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--safe)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--safe)]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{status === 'taken_late' ? 'দেরিতে নেওয়া' : 'খাওয়া হয়েছে'}</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--danger)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" />
          <span>মিসড</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--warn)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--warn)]">
          <XCircle className="h-4 w-4" />
          <span>এড়ানো হয়েছে</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--muted)] bg-[var(--navbar)] px-3 py-1 text-sm font-medium text-[var(--muted)]">
        <Clock className="h-4 w-4" />
        <span>বাকি আছে</span>
      </span>
    );
  }

  const progressPct =
    data && data.summary.total > 0
      ? Math.round((data.summary.taken / data.summary.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">আজকের ওষুধ</h1>
          {data && (
            <p className="text-base text-[var(--muted)]">
              তারিখ: {data.date} ({data.timezone})
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => setShowEmergency(true)}>
            <ShieldAlert className="h-5 w-5 text-[var(--danger)]" />
            <span>জরুরি কার্ড</span>
          </Button>
          <Button type="button" variant="secondary" onClick={playOfflineChime}>
            <Bell className="h-5 w-5 text-[var(--primary)]" />
            <span>অ্যালার্ম টেস্ট</span>
          </Button>
        </div>
      </div>

      {toast && <Toast tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadToday()} />
      ) : data ? (
        <>
          {/* Summary & streak */}
          <Card className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <p className="text-sm text-[var(--muted)]">আজকের অগ্রগতি</p>
              <p className="text-2xl font-bold text-[var(--ink)]">
                {data.summary.taken} / {data.summary.total}
              </p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--navbar)]">
                <div
                  className="h-full bg-[var(--safe)] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Flame className="h-8 w-8 shrink-0 text-[var(--accent)]" />
              <div>
                <p className="text-sm text-[var(--muted)]">ধারাবাহিক স্ট্রিক</p>
                <p className="text-2xl font-bold text-[var(--ink)]">{data.summary.streakDays} দিন</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--ink)]">
              <span>বাকি: <strong>{data.summary.pending}</strong></span>
              <span>মিসড: <strong>{data.summary.missed}</strong></span>
              <span>এড়ানো: <strong>{data.summary.skipped}</strong></span>
            </div>
          </Card>

          {/* Scheduled doses list */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--ink)]">নির্ধারিত ডোজসমূহ</h2>
            {data.doses.length === 0 ? (
              <EmptyState message="আজকের জন্য কোনো নির্ধারিত ওষুধ নেই। প্রেসক্রিপশন পেজ থেকে ওষুধ যোগ করুন।" />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {data.doses.map((d) => (
                  <Card key={d.id} className="flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-xl font-bold text-[var(--ink)]">{d.schedule.nameEn}</h3>
                          <p className="text-base text-[var(--muted)]">
                            {d.schedule.dosageQty} {d.schedule.dosageUnit} • {formatLocalTime(d.scheduledAt, data.timezone)}
                          </p>
                        </div>
                        {statusBadge(d.status)}
                      </div>
                      {d.skipReason && (
                        <p className="text-sm text-[var(--muted)]">কারণ: {d.skipReason}</p>
                      )}
                      {d.schedule.stockCount !== null && (
                        <p className="text-sm text-[var(--muted)]">বাকি স্টক: {d.schedule.stockCount}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                      {d.status === 'pending' && (
                        <>
                          <Button
                            type="button"
                            variant="accent"
                            disabled={busyId === d.id}
                            onClick={() =>
                              void updateDose(d.id, 'taken', { medicineName: d.schedule.nameEn })
                            }
                          >
                            <CheckCircle2 className="h-5 w-5" />
                            <span>খেয়েছি</span>
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={busyId === d.id}
                            onClick={() => {
                              setSkipTarget(d);
                              setSkipReason('');
                            }}
                          >
                            <XCircle className="h-5 w-5" />
                            <span>এড়িয়ে গেছি</span>
                          </Button>
                        </>
                      )}
                      {d.status === 'missed' && (
                        <Button
                          type="button"
                          variant="accent"
                          disabled={busyId === d.id}
                          onClick={() =>
                            void updateDose(d.id, 'taken_late', { medicineName: d.schedule.nameEn })
                          }
                        >
                          <CheckCircle2 className="h-5 w-5" />
                          <span>দেরিতে খেয়েছি</span>
                        </Button>
                      )}
                      {(d.status === 'taken' || d.status === 'taken_late' || d.status === 'skipped') && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={busyId === d.id}
                          onClick={() => void updateDose(d.id, 'undo')}
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>ফিরিয়ে আনুন</span>
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* PRN section */}
          {data.prnSchedules.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--ink)]">প্রয়োজন হলে (PRN) ওষুধ</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.prnSchedules.map((s) => (
                  <Card key={s.id} className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-[var(--ink)]">{s.nameEn}</h3>
                      <p className="text-sm text-[var(--muted)]">
                        {s.dosageQty} {s.dosageUnit}
                        {s.stockCount !== null ? ` • স্টক: ${s.stockCount}` : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busyId === s.id}
                      onClick={() => void handleRecordPrn(s.id)}
                    >
                      <Plus className="h-5 w-5" />
                      <span>নিয়েছি</span>
                    </Button>
                  </Card>
                ))}
              </div>
            </section>
          )}

          <Disclaimer variant="card" />
        </>
      ) : null}

      {/* Skip reason modal */}
      <Modal
        open={!!skipTarget}
        title="এড়িয়ে যাওয়ার কারণ (ঐচ্ছিক)"
        onClose={() => setSkipTarget(null)}
      >
        <form onSubmit={handleSkipSubmit} className="space-y-4">
          <p className="text-base text-[var(--ink)]">
            ওষুধ: <strong>{skipTarget?.schedule.nameEn}</strong>
          </p>
          <Input
            id="skip-reason"
            label="কারণ লিখুন"
            placeholder="যেমন: বাইরে ছিলাম, ওষুধ শেষ, ডাক্তার বন্ধ করেছেন..."
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSkipTarget(null)}>
              বাতিল
            </Button>
            <Button type="submit" variant="primary">
              নিশ্চিত করুন
            </Button>
          </div>
        </form>
      </Modal>

      {/* 20-minute double-tap guard modal */}
      <Modal
        open={!!confirmTarget}
        title="ভুল করে দুইবার চাপা রোধ"
        onClose={() => setConfirmTarget(null)}
      >
        <div className="space-y-4">
          <p className="flex items-start gap-2 rounded-lg border border-[var(--warn)] bg-[var(--navbar)] p-3 text-base text-[var(--ink)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)]" />
            <span>
              গত ২০ মিনিটের মধ্যে <strong>{confirmTarget?.medicineName}</strong> ইতিমধ্যে নেওয়া হয়েছে। আপনি কি নিশ্চিতভাবে আবার রেকর্ড করতে চান?
            </span>
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setConfirmTarget(null)}>
              বাতিল
            </Button>
            <Button
              type="button"
              variant="accent"
              onClick={() => {
                if (!confirmTarget) return;
                const t = confirmTarget;
                setConfirmTarget(null);
                void updateDose(t.doseId, t.status, { confirm: true });
              }}
            >
              হ্যাঁ, নিশ্চিত
            </Button>
          </div>
        </div>
      </Modal>

      {/* Emergency Card modal */}
      <Modal
        open={showEmergency}
        title="জরুরি স্বাস্থ্য কার্ড"
        onClose={() => setShowEmergency(false)}
      >
        {data && (
          <div className="space-y-3 text-base text-[var(--ink)]">
            <p>রোগীর নাম: <strong>{data.patientCard.name}</strong></p>
            <p>রক্তের গ্রুপ: <strong>{data.patientCard.bloodGroup || 'দেওয়া হয়নি'}</strong></p>
            <p>অ্যালার্জি সংখ্যা: <strong>{data.patientCard.allergyCount}টি</strong></p>
            <p>
              দীর্ঘমেয়াদী রোগ:{' '}
              <strong>
                {data.patientCard.chronicConditions.length > 0
                  ? data.patientCard.chronicConditions.join(', ')
                  : 'উল্লেখ নেই'}
              </strong>
            </p>
            {data.patientCard.emergencyContactPhone ? (
              <a
                href={`tel:${data.patientCard.emergencyContactPhone}`}
                className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--danger)] px-4 py-2 text-base font-semibold text-white"
              >
                <Phone className="h-5 w-5" />
                <span>জরুরি কল: {data.patientCard.emergencyContactPhone}</span>
              </a>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                সেটিংস পেজ থেকে জরুরি ফোন নম্বর যোগ করুন।
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
