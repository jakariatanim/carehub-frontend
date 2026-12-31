'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  KeyRound,
  PackagePlus,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useLiveEvents } from '@/lib/sse/useLiveEvents';
import { VitalsPanel } from '@/components/vitals';
import { PrescriptionWizard } from '@/components/prescription';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Toast } from '@/components/ui/toast';

interface LinkItem {
  id: string;
  permission: 'PRIMARY' | 'ATTENDANT' | 'FAMILY_VIEWER';
  status: string;
  patient: { id: string; name: string; phone: string; timezone: string; bloodGroup?: string | null };
}

/** Matches backend doses/router.ts serializeDose() flattened schedule contract */
interface DoseItem {
  id: string;
  scheduleId: string;
  status: 'pending' | 'taken' | 'taken_late' | 'skipped' | 'missed' | 'cancelled';
  scheduledAt: string;
  skipReason: string | null;
  schedule?: {
    id?: string;
    nameEn?: string;
    nameBn?: string;
    company?: string | null;
    dosageQty?: number;
    dosageUnit?: string;
    scheduleType?: string;
    pillColor?: string | null;
    stockCount?: number | null;
  };
}

interface TodaySummary {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number;
  streakDays: number;
}

interface PatientCardInfo {
  name: string;
  bloodGroup: string | null;
  emergencyContactPhone: string | null;
  chronicConditions: string[];
  allergyCount: number;
}

interface ScheduleItem {
  id: string;
  customName: string | null;
  dosageQty: number;
  dosageUnit: string;
  scheduleType: string;
  stockCount: number | null;
  status: 'active' | 'completed' | 'stopped';
  brand: { id: string; nameEn: string; nameBn: string; company: string } | null;
}

interface AllergyItem {
  id: string;
  reactionNote: string | null;
  generic: { id: string; nameEn: string; nameBn: string; category: string };
}

interface GenericOption {
  generic_id: string;
  name_en: string;
  name_bn: string;
}

function CaregiverPatientDetailInner({ patientId }: { patientId: string }) {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [link, setLink] = useState<LinkItem | null>(null);
  const [doses, setDoses] = useState<DoseItem[]>([]);
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [patientCard, setPatientCard] = useState<PatientCardInfo | null>(null);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [allergies, setAllergies] = useState<AllergyItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  // Dose skip & double-tap confirm modals
  const [skipTarget, setSkipTarget] = useState<DoseItem | null>(null);
  const [skipReason, setSkipReason] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<{
    doseId: string;
    status: 'taken' | 'taken_late';
    medicineName: string;
  } | null>(null);

  // Restock modal
  const [restockTarget, setRestockTarget] = useState<ScheduleItem | null>(null);
  const [restockAdd, setRestockAdd] = useState('30');

  // Allergies search (PRIMARY)
  const [allergyQuery, setAllergyQuery] = useState('');
  const [allergyOptions, setAllergyOptions] = useState<GenericOption[]>([]);
  const [selectedGeneric, setSelectedGeneric] = useState<GenericOption | null>(null);
  const [reactionNote, setReactionNote] = useState('');

  // PIN reset modal (PRIMARY)
  const [showPinModal, setShowPinModal] = useState(false);
  const [generatedPin, setGeneratedPin] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAll = useCallback(async () => {
    if (!user || user.role !== 'CAREGIVER' || user.mustChangePassword) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [linksRes, dosesRes, schedRes, allergyRes] = await Promise.all([
        apiFetch<{ success: true; data: { links: LinkItem[] } }>('/api/v1/links'),
        apiFetch<{
          success: true;
          data: {
            doses: DoseItem[];
            summary?: TodaySummary;
            patientCard?: PatientCardInfo;
          };
        }>(`/api/v1/patients/${patientId}/doses/today`),
        apiFetch<{ success: true; data: { schedules: ScheduleItem[] } }>(
          `/api/v1/patients/${patientId}/schedules`,
        ).catch(() => null),
        apiFetch<{ success: true; data: { allergies: AllergyItem[] } }>(
          `/api/v1/patients/${patientId}/allergies`,
        ).catch(() => null),
      ]);
      const matched =
        linksRes.data.links.find((l) => l.status === 'approved' && l.patient?.id === patientId) ??
        null;
      setLink(matched);
      setDoses(dosesRes.data.doses ?? []);
      setSummary(dosesRes.data.summary ?? null);
      setPatientCard(dosesRes.data.patientCard ?? null);
      if (schedRes) setSchedules(schedRes.data.schedules ?? []);
      if (allergyRes) setAllergies(allergyRes.data.allergies ?? []);
    } catch (err) {
      const l = langRef.current;
      setError(
        err instanceof ApiError
          ? l === 'bn'
            ? err.messageBn
            : err.messageEn
          : t(l, 'errorGeneric'),
      );
    } finally {
      setLoading(false);
    }
  }, [patientId, user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useLiveEvents(Boolean(user && user.role === 'CAREGIVER' && !user.mustChangePassword), (ev) => {
    if (ev.event === 'dose_updated' || ev.event === 'alerts_updated' || ev.event === 'poll_tick') {
      void loadAll();
    }
  });

  const isPrimary = link?.permission === 'PRIMARY';
  const isViewer = link?.permission === 'FAMILY_VIEWER';
  const canLogDose = link?.permission === 'PRIMARY' || link?.permission === 'ATTENDANT';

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
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll();
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'DOUBLE_TAP_GUARD' &&
        (status === 'taken' || status === 'taken_late')
      ) {
        setConfirmTarget({
          doseId,
          status,
          medicineName: options?.medicineName || (bn ? 'ওষুধ' : 'Medicine'),
        });
      } else {
        setToast({
          message:
            err instanceof ApiError
              ? bn
                ? err.messageBn
                : err.messageEn
              : t(lang, 'errorGeneric'),
          tone: 'danger',
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSkipSubmit(e: FormEvent) {
    e.preventDefault();
    if (!skipTarget) return;
    const tgt = skipTarget;
    setSkipTarget(null);
    await updateDose(tgt.id, 'skipped', { skipReason: skipReason.trim() });
    setSkipReason('');
  }

  async function handleRestockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!restockTarget) return;
    const addCount = Number(restockAdd);
    if (!Number.isFinite(addCount) || addCount <= 0) return;
    setBusyId(restockTarget.id);
    try {
      await apiFetch(`/api/v1/schedules/${restockTarget.id}/restock`, {
        method: 'PATCH',
        body: JSON.stringify({ add_count: addCount }),
      });
      setRestockTarget(null);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll();
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
        tone: 'danger',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSearchAllergyGeneric() {
    if (!allergyQuery.trim()) return;
    try {
      const res = await apiFetch<{
        success: true;
        data: { items: Array<{ ingredients?: GenericOption[] }> };
      }>(`/api/v1/medicines/search?q=${encodeURIComponent(allergyQuery.trim())}&limit=12`);
      const map = new Map<string, GenericOption>();
      for (const brand of res.data.items || []) {
        for (const ing of brand.ingredients || []) {
          if (!map.has(ing.generic_id)) {
            map.set(ing.generic_id, {
              generic_id: ing.generic_id,
              name_en: ing.name_en,
              name_bn: ing.name_bn,
            });
          }
        }
      }
      setAllergyOptions(Array.from(map.values()));
    } catch {
      setToast({
        message: bn ? 'জেনেরিক খুঁজতে সমস্যা হয়েছে।' : 'Could not search generics.',
        tone: 'danger',
      });
    }
  }

  async function handleAddAllergy(e: FormEvent) {
    e.preventDefault();
    if (!selectedGeneric) return;
    try {
      await apiFetch(`/api/v1/patients/${patientId}/allergies`, {
        method: 'POST',
        body: JSON.stringify({
          genericId: selectedGeneric.generic_id,
          reactionNote: reactionNote.trim() || undefined,
        }),
      });
      setSelectedGeneric(null);
      setAllergyQuery('');
      setAllergyOptions([]);
      setReactionNote('');
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll();
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
        tone: 'danger',
      });
    }
  }

  async function handleDeleteAllergy(allergyId: string) {
    try {
      await apiFetch(`/api/v1/patients/${patientId}/allergies/${allergyId}`, {
        method: 'DELETE',
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadAll();
    } catch {
      setToast({ message: t(lang, 'errorGeneric'), tone: 'danger' });
    }
  }

  async function handleResetPin() {
    setPinBusy(true);
    try {
      const res = await apiFetch<{ success: true; data: { temporaryPin: string } }>(
        `/api/v1/patients/${patientId}/reset-pin`,
        { method: 'PATCH', body: JSON.stringify({}) },
      );
      setGeneratedPin(res.data.temporaryPin);
      setToast({
        message: bn ? 'নতুন অস্থায়ী PIN তৈরি হয়েছে।' : 'New temporary PIN generated.',
        tone: 'safe',
      });
    } catch (err) {
      setToast({
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : t(lang, 'errorGeneric'),
        tone: 'danger',
      });
    } finally {
      setPinBusy(false);
    }
  }

  const renderDoseBadge = (status: DoseItem['status']) => {
    if (status === 'taken') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--safe)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--safe)]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{t(lang, 'doseTaken')}</span>
        </span>
      );
    }
    if (status === 'taken_late') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--warn)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--warn)]">
          <Clock className="h-4 w-4" />
          <span>{t(lang, 'doseTakenLate')}</span>
        </span>
      );
    }
    if (status === 'missed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--danger)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--danger)]">
          <AlertTriangle className="h-4 w-4" />
          <span>{t(lang, 'doseMissed')}</span>
        </span>
      );
    }
    if (status === 'skipped') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--muted)]">
          <XCircle className="h-4 w-4" />
          <span>{t(lang, 'doseSkipped')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--primary)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--primary)]">
        <Clock className="h-4 w-4" />
        <span>{t(lang, 'dosePending')}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <ScrollReveal direction="up">
        <section className="space-y-4 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-5 transition-colors duration-200 sm:p-6">
          <Link href="/caregiver/dashboard" className="group inline-block">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-1" />
              <span>{t(lang, 'backToDashboard')}</span>
            </Button>
          </Link>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold text-[var(--ink)] sm:text-[26px]">
                {link ? link.patient.name : t(lang, 'patientDetailTitle')}
              </h1>
              {link && (
                <p className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] px-3 py-1 text-sm font-medium text-[var(--ink)]">
                  <span>{link.patient.phone}</span>
                  <span>·</span>
                  <span>{link.permission}</span>
                  <span>·</span>
                  <span>{link.patient.timezone}</span>
                  {patientCard?.bloodGroup ? (
                    <>
                      <span>·</span>
                      <strong>{patientCard.bloodGroup}</strong>
                    </>
                  ) : null}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {link && (
                <a
                  href={`tel:${patientCard?.emergencyContactPhone || link.patient.phone}`}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-4 py-2 text-base font-semibold text-[var(--safe)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--safe)]"
                >
                  <Phone className="h-4 w-4" />
                  <span>{bn ? 'কল' : 'Call'}</span>
                </a>
              )}
              {isPrimary && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setGeneratedPin(null);
                      setShowPinModal(true);
                    }}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{bn ? 'PIN রিসেট' : 'Reset PIN'}</span>
                  </Button>
                  <Button variant="accent" onClick={() => setShowWizard((v) => !v)}>
                    <Plus className="h-4 w-4" />
                    <span>
                      {showWizard ? t(lang, 'hidePrescriptionBtn') : t(lang, 'addPrescriptionBtn')}
                    </span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} retryLabel={t(lang, 'retry')} onRetry={() => void loadAll()} />
      ) : (
        <div className="space-y-6">
          {/* Today summary bar */}
          {summary && (
            <ScrollReveal direction="up" delay={60}>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--safe)]">
                  <p className="text-sm font-medium text-[var(--muted)]">
                    {bn ? 'আজকের অগ্রগতি' : "Today's Progress"}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[var(--safe)]">
                    {summary.taken} / {summary.total}
                  </p>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--warn)]">
                  <Flame className="h-7 w-7 shrink-0 text-[var(--warn)]" />
                  <div>
                    <p className="text-sm font-medium text-[var(--muted)]">{bn ? 'স্ট্রিক' : 'Streak'}</p>
                    <p className="text-xl font-bold text-[var(--ink)]">
                      {summary.streakDays} {bn ? 'দিন' : 'days'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] p-4 text-sm text-[var(--ink)] transition-all duration-200 hover:-translate-y-0.5">
                  <span>
                    {bn ? 'বাকি:' : 'Pending:'} <strong>{summary.pending}</strong>
                  </span>
                  <span>
                    {bn ? 'মিসড:' : 'Missed:'}{' '}
                    <strong className="text-[var(--danger)]">{summary.missed}</strong>
                  </span>
                  <span>
                    {bn ? 'বাদ:' : 'Skipped:'} <strong>{summary.skipped}</strong>
                  </span>
                </div>
              </div>
            </ScrollReveal>
          )}

          {/* Zakaria's reusable PrescriptionWizard */}
          {showWizard && isPrimary && (
            <PrescriptionWizard
              patientId={patientId}
              onSavedItem={() => void loadAll()}
              onComplete={() => {
                setShowWizard(false);
                void loadAll();
              }}
              onCancel={() => setShowWizard(false)}
            />
          )}

          {/* Today's Doses */}
          <ScrollReveal direction="up" delay={100}>
            <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-4 py-3">
                <CalendarClock className="h-5 w-5 text-[var(--primary)]" />
                <h2 className="text-[20px] font-bold text-[var(--ink)]">
                  {t(lang, 'todayDosesTitle')}
                </h2>
              </div>

              {doses.length === 0 ? (
                <EmptyState message={t(lang, 'noDosesToday')} />
              ) : (
                <div className="space-y-3">
                  {doses.map((d) => {
                    const name = bn
                      ? d.schedule?.nameBn || d.schedule?.nameEn || 'ওষুধ'
                      : d.schedule?.nameEn || d.schedule?.nameBn || 'Medicine';
                    const tintBorder =
                      d.status === 'taken'
                        ? 'border-[var(--tint-emerald-border)] border-l-[var(--safe)] bg-[var(--tint-emerald)]'
                        : d.status === 'missed'
                          ? 'border-[var(--tint-rose-border)] border-l-[var(--danger)] bg-[var(--tint-rose)]'
                          : d.status === 'taken_late'
                            ? 'border-[var(--tint-amber-border)] border-l-[var(--warn)] bg-[var(--tint-amber)]'
                            : 'border-[var(--border)] border-l-[var(--primary)] bg-[var(--navbar)]';
                    return (
                      <div
                        key={d.id}
                        className={`space-y-3 rounded-xl border border-l-4 p-3.5 transition-all duration-200 hover:-translate-y-0.5 ${tintBorder}`}
                      >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-base font-bold text-[var(--ink)]">
                            {name}
                          </p>
                          <p className="text-sm text-[var(--muted)]">
                            {d.schedule?.dosageQty ?? ''} {d.schedule?.dosageUnit ?? ''} ·{' '}
                            {new Date(d.scheduledAt).toLocaleTimeString(bn ? 'bn-BD' : 'en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {d.schedule?.stockCount !== null && d.schedule?.stockCount !== undefined
                              ? ` · ${bn ? 'স্টক:' : 'Stock:'} ${d.schedule.stockCount}`
                              : ''}
                          </p>
                          {d.skipReason && (
                            <p className="text-xs text-[var(--muted)]">
                              {bn ? 'কারণ:' : 'Reason:'} {d.skipReason}
                            </p>
                          )}
                        </div>
                        {renderDoseBadge(d.status)}
                      </div>

                      {canLogDose && (
                        <div className="flex flex-wrap gap-2">
                          {d.status === 'pending' && (
                            <>
                              <Button
                                variant="accent"
                                disabled={busyId === d.id}
                                onClick={() =>
                                  void updateDose(d.id, 'taken', {
                                    medicineName: d.schedule?.nameEn || name,
                                  })
                                }
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                <span>{bn ? 'খাওয়ানো হয়েছে' : 'Taken'}</span>
                              </Button>
                              <Button
                                variant="secondary"
                                disabled={busyId === d.id}
                                onClick={() => {
                                  setSkipTarget(d);
                                  setSkipReason('');
                                }}
                              >
                                <XCircle className="h-4 w-4" />
                                <span>{bn ? 'বাদ দিন' : 'Skip'}</span>
                              </Button>
                            </>
                          )}
                          {d.status === 'missed' && (
                            <Button
                              variant="accent"
                              disabled={busyId === d.id}
                              onClick={() =>
                                void updateDose(d.id, 'taken_late', {
                                  medicineName: d.schedule?.nameEn || name,
                                })
                              }
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>{bn ? 'দেরিতে নেওয়া' : 'Taken Late'}</span>
                            </Button>
                          )}
                          {(d.status === 'taken' ||
                            d.status === 'taken_late' ||
                            d.status === 'skipped') && (
                            <Button
                              variant="secondary"
                              disabled={busyId === d.id}
                              onClick={() => void updateDose(d.id, 'undo')}
                            >
                              <RotateCcw className="h-4 w-4" />
                              <span>{bn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <Disclaimer variant="card" />
          </section>
          </ScrollReveal>

          {/* Active Schedules & Restock */}
          <ScrollReveal direction="up" delay={140}>
            <section className="space-y-4 rounded-2xl border border-[var(--tint-teal-border)] bg-[var(--card)] p-5">
              <h2 className="flex items-center gap-2 rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] px-4 py-3 text-[20px] font-bold text-[var(--ink)]">
                <PackagePlus className="h-5 w-5 text-[var(--primary)]" />
                <span>{bn ? 'চলমান ওষুধ ও স্টক' : 'Schedules & Stock'}</span>
              </h2>
            {schedules.length === 0 ? (
              <EmptyState message={bn ? 'কোনো শিডিউল এখনো যোগ করা হয়নি।' : 'No schedules yet.'} />
            ) : (
              <div className="space-y-2">
                {schedules.map((s) => {
                  const sName = bn
                    ? s.brand?.nameBn || s.brand?.nameEn || s.customName || 'ওষুধ'
                    : s.brand?.nameEn || s.customName || 'Medicine';
                  return (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--ink)]">{sName}</p>
                        <p className="text-sm text-[var(--muted)]">
                          {s.dosageQty} {s.dosageUnit} · {s.scheduleType} · {s.status}
                          {s.stockCount !== null
                            ? ` · ${bn ? 'স্টক:' : 'Stock:'} ${s.stockCount}`
                            : ''}
                        </p>
                      </div>
                      {isPrimary && s.status === 'active' && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setRestockTarget(s);
                            setRestockAdd('30');
                          }}
                        >
                          <PackagePlus className="h-4 w-4" />
                          <span>{t(lang, 'restockBtn')}</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          </ScrollReveal>

          {/* Allergies */}
          <ScrollReveal direction="up" delay={170}>
            <section className="space-y-4 rounded-2xl border border-[var(--tint-rose-border)] bg-[var(--card)] p-5">
              <h2 className="rounded-xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-4 py-3 text-[20px] font-bold text-[var(--danger)]">
                {bn ? 'ওষুধের অ্যালার্জি' : 'Drug Allergies'}
              </h2>

            {isPrimary && (
              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={allergyQuery}
                    onChange={(e) => setAllergyQuery(e.target.value)}
                    placeholder={
                      bn
                        ? 'ওষুধ বা জেনেরিক খুঁজুন...'
                        : 'Search medicine/generic...'
                    }
                    className="min-h-[48px] flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                  />
                  <Button variant="secondary" onClick={() => void handleSearchAllergyGeneric()}>
                    <Search className="h-4 w-4" />
                    <span>{t(lang, 'searchButton')}</span>
                  </Button>
                </div>

                {allergyOptions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {allergyOptions.map((g) => (
                      <button
                        key={g.generic_id}
                        type="button"
                        onClick={() => setSelectedGeneric(g)}
                        className={`min-h-[40px] rounded-lg border px-3 text-sm font-medium ${
                          selectedGeneric?.generic_id === g.generic_id
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                            : 'border-[var(--border-strong)] bg-[var(--navbar)] text-[var(--ink)]'
                        }`}
                      >
                        {g.name_en} / {g.name_bn}
                      </button>
                    ))}
                  </div>
                )}

                {selectedGeneric && (
                  <form
                    onSubmit={handleAddAllergy}
                    className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-3 sm:flex-row sm:items-end"
                  >
                    <div className="flex-1">
                      <Input
                        id="cg-allergy-note"
                        label={`${selectedGeneric.name_en} — ${bn ? 'প্রতিক্রিয়া নোট (ঐচ্ছিক)' : 'Reaction note (optional)'}`}
                        value={reactionNote}
                        onChange={(e) => setReactionNote(e.target.value)}
                      />
                    </div>
                    <Button type="submit" variant="accent">
                      <Plus className="h-4 w-4" />
                      <span>{bn ? 'যোগ করুন' : 'Add'}</span>
                    </Button>
                  </form>
                )}
              </div>
            )}

            {allergies.length === 0 ? (
              <EmptyState message={bn ? 'কোনো অ্যালার্জি উল্লেখ নেই।' : 'No allergies recorded.'} />
            ) : (
              <div className="space-y-2">
                {allergies.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--danger)] bg-[var(--navbar)] p-3"
                  >
                    <div>
                      <p className="font-bold text-[var(--ink)]">
                        {a.generic.nameEn} / {a.generic.nameBn}
                      </p>
                      {a.reactionNote && (
                        <p className="text-sm text-[var(--muted)]">{a.reactionNote}</p>
                      )}
                    </div>
                    {isPrimary && (
                      <Button variant="danger" onClick={() => void handleDeleteAllergy(a.id)}>
                        <Trash2 className="h-4 w-4" />
                        <span>{t(lang, 'deleteBtn')}</span>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
          </ScrollReveal>

          {/* Zakaria's reusable VitalsPanel */}
          <ScrollReveal direction="up" delay={200}>
            <VitalsPanel patientId={patientId} readOnly={isViewer} />
          </ScrollReveal>
        </div>
      )}

      {/* Skip reason modal */}
      <Modal
        open={Boolean(skipTarget)}
        title={bn ? 'এড়িয়ে যাওয়ার কারণ (ঐচ্ছিক)' : 'Reason for skipping (optional)'}
        onClose={() => setSkipTarget(null)}
      >
        <form onSubmit={handleSkipSubmit} className="space-y-4">
          <Input
            id="cg-skip-reason"
            label={bn ? 'কারণ' : 'Reason'}
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSkipTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="primary">
              {bn ? 'নিশ্চিত করুন' : 'Confirm'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 20-minute double-tap guard modal */}
      <Modal
        open={Boolean(confirmTarget)}
        title={bn ? 'ভুল করে দুইবার চাপা রোধ' : 'Double-Tap Safety Guard'}
        onClose={() => setConfirmTarget(null)}
      >
        <div className="space-y-4">
          <p className="rounded-lg border border-[var(--warn)] bg-[var(--navbar)] p-3 text-base text-[var(--ink)]">
            {bn
              ? `গত ২০ মিনিটের মধ্যে ${confirmTarget?.medicineName} ইতিমধ্যে নেওয়া হয়েছে। আবার রেকর্ড করতে চান?`
              : `${confirmTarget?.medicineName} was already taken within the last 20 minutes. Record again?`}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button
              variant="accent"
              onClick={() => {
                if (!confirmTarget) return;
                const tgt = confirmTarget;
                setConfirmTarget(null);
                void updateDose(tgt.doseId, tgt.status, { confirm: true });
              }}
            >
              {bn ? 'হ্যাঁ, নিশ্চিত' : 'Yes, confirm'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Restock modal */}
      <Modal
        open={Boolean(restockTarget)}
        title={bn ? 'ওষুধ রিস্টক করুন' : 'Restock Medicine'}
        onClose={() => setRestockTarget(null)}
      >
        <form onSubmit={handleRestockSubmit} className="space-y-4">
          <Input
            id="cg-restock-add"
            type="number"
            min={1}
            label={t(lang, 'addStockPrompt')}
            value={restockAdd}
            onChange={(e) => setRestockAdd(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRestockTarget(null)}>
              {t(lang, 'cancelBtn')}
            </Button>
            <Button type="submit" variant="primary" disabled={busyId === restockTarget?.id}>
              {t(lang, 'restockBtn')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* PIN Reset modal (PRIMARY only) */}
      <Modal
        open={showPinModal}
        title={bn ? 'রোগীর PIN রিসেট করুন' : 'Reset Patient PIN'}
        onClose={() => setShowPinModal(false)}
      >
        <div className="space-y-4">
          {!generatedPin ? (
            <>
              <p className="text-base text-[var(--ink)]">
                {bn
                  ? 'নতুন অস্থায়ী PIN তৈরি করলে রোগীর পুরনো সব সেশন লগআউট হয়ে যাবে এবং নিরাপত্তা নোটিশ পাঠানো হবে।'
                  : 'Generating a new temporary PIN revokes all existing patient sessions and sends a security notice.'}
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setShowPinModal(false)}>
                  {t(lang, 'cancelBtn')}
                </Button>
                <Button variant="danger" disabled={pinBusy} onClick={() => void handleResetPin()}>
                  {pinBusy ? (bn ? 'রিসেট হচ্ছে...' : 'Resetting...') : t(lang, 'confirmResetBtn')}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-[var(--primary)] bg-[var(--navbar)] p-4">
                <span className="text-3xl font-bold tracking-widest text-[var(--primary)]">
                  {generatedPin}
                </span>
                <Button
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard?.writeText(generatedPin);
                    setToast({
                      message: bn ? 'PIN কপি হয়েছে!' : 'PIN copied!',
                      tone: 'safe',
                    });
                  }}
                >
                  <Copy className="h-4 w-4" />
                  <span>{bn ? 'কপি' : 'Copy'}</span>
                </Button>
              </div>
              <div className="flex justify-end">
                <Button variant="primary" onClick={() => setShowPinModal(false)}>
                  {bn ? 'বুঝেছি' : 'Done'}
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {toast && (
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md xl:bottom-6 xl:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function CaregiverPatientDetail({ patientId }: { patientId: string }) {
  const { lang } = useApp();
  return (
    <AuthGate allowedRoles={['CAREGIVER']} title={t(lang, 'loginRequiredCg')}>
      <CaregiverPatientDetailInner patientId={patientId} />
    </AuthGate>
  );
}
