'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  Info,
  Pill,
  Search,
  Tag,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { t, type Lang } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Toast } from '@/components/ui/toast';

interface IngredientItem {
  generic_id: string;
  name_en: string;
  name_bn: string;
  category: string;
  is_nti: boolean;
  strength_value: number;
  strength_unit: string;
}

interface MedicineBrand {
  id: string;
  medicine_code: string;
  name_en: string;
  name_bn: string;
  company: string;
  dosage_form: string;
  release_type: string;
  unit_price: number;
  price_unit: 'piece' | 'sachet' | 'bottle' | 'device';
  price_trackable: boolean;
  pack_size: number | null;
  pill_color: string | null;
  pill_shape: string | null;
  composition_hash: string;
  data_source: string;
  last_verified_at: string | null;
  is_nti: boolean;
  ingredients: IngredientItem[];
}

interface AlternativeBrand extends MedicineBrand {
  unit_diff_bdt: number;
  is_cheaper: boolean;
  savings_excluded: boolean;
  monthly_savings_bdt: number | null;
}

interface SearchResponse {
  success: boolean;
  data: {
    items: MedicineBrand[];
    total: number;
  };
}

interface AlternativesResponse {
  success: boolean;
  data: {
    brand: MedicineBrand;
    weekly_units: number | null;
    is_nti: boolean;
    savings_excluded: boolean;
    savings_warning_bn: string | null;
    savings_warning_en: string | null;
    alternatives: AlternativeBrand[];
  };
}

function formatUnit(lang: Lang, unit: MedicineBrand['price_unit']): string {
  switch (unit) {
    case 'piece':
      return t(lang, 'unitPiece');
    case 'sachet':
      return t(lang, 'unitSachet');
    case 'bottle':
      return t(lang, 'unitBottle');
    case 'device':
      return t(lang, 'unitDevice');
  }
}

function MedicinesExplorerInner() {
  const { user, lang } = useApp();
  const langRef = useRef(lang);
  langRef.current = lang;

  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MedicineBrand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(null);
  const [weeklyUnits, setWeeklyUnits] = useState('7');
  const [altData, setAltData] = useState<AlternativesResponse['data'] | null>(null);
  const [altLoading, setAltLoading] = useState(false);
  const [altError, setAltError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'danger' } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadMedicines = useCallback(
    async (searchText: string) => {
      if (!user || user.mustChangePassword) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set('q', searchText.trim());
        params.set('limit', '24');
        const res = await apiFetch<SearchResponse>(`/api/v1/medicines/search?${params.toString()}`);
        setItems(res.data.items);
      } catch (err) {
        const l = langRef.current;
        const msg =
          err instanceof ApiError
            ? l === 'bn'
              ? err.messageBn
              : err.messageEn
            : t(l, 'toastSearchError');
        setError(msg);
        setToast({ message: msg, tone: 'danger' });
      } finally {
        setLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    void loadMedicines('');
  }, [loadMedicines]);

  const loadAlternatives = useCallback(
    async (brandId: string, unitsRaw: string, showToast = false) => {
      setAltLoading(true);
      setAltError(null);
      try {
        const parsedUnits = Number(unitsRaw);
        const params = new URLSearchParams();
        if (Number.isFinite(parsedUnits) && parsedUnits > 0 && parsedUnits <= 1000) {
          params.set('weeklyUnits', String(parsedUnits));
        }
        const suffix = params.toString() ? `?${params.toString()}` : '';
        const res = await apiFetch<AlternativesResponse>(
          `/api/v1/medicines/${brandId}/alternatives${suffix}`,
        );
        setAltData(res.data);
        if (showToast) {
          setToast({ message: t(langRef.current, 'toastAltLoaded'), tone: 'safe' });
        }
      } catch (err) {
        const l = langRef.current;
        const msg =
          err instanceof ApiError
            ? l === 'bn'
              ? err.messageBn
              : err.messageEn
            : t(l, 'toastSearchError');
        setAltError(msg);
      } finally {
        setAltLoading(false);
      }
    },
    [],
  );

  const handleToggleAlternatives = (brandId: string) => {
    if (selectedBrandId === brandId) {
      setSelectedBrandId(null);
      setAltData(null);
      setAltError(null);
      return;
    }
    setSelectedBrandId(brandId);
    void loadAlternatives(brandId, weeklyUnits, true);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedBrandId(null);
    setAltData(null);
    void loadMedicines(query);
  };

  return (
    <div className="space-y-6">
      <ScrollReveal direction="up">
        <section className="space-y-4 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-5 transition-colors duration-200 sm:p-6">
          <div className="space-y-1.5">
            <h1 className="flex items-center gap-2.5 text-2xl font-bold text-[var(--ink)] sm:text-[26px]">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--card)] text-[var(--primary)]">
                <Pill className="h-5 w-5" />
              </span>
              <span>{t(lang, 'medicinesTitle')}</span>
            </h1>
            <p className="text-base text-[var(--muted)]">{t(lang, 'medicinesSubtitle')}</p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5 sm:flex-row sm:items-end"
          >
            <div className="min-w-0 flex-1">
              <Input
                id="medicine-search-input"
                label={t(lang, 'searchLabel')}
                placeholder={t(lang, 'searchPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Button type="submit" variant="accent" className="w-full sm:w-auto">
              <Search className="h-5 w-5" />
              <span>{t(lang, 'searchButton')}</span>
            </Button>
          </form>
        </section>
      </ScrollReveal>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="space-y-3">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={error}
          retryLabel={t(lang, 'retry')}
          onRetry={() => void loadMedicines(query)}
        />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState message={t(lang, 'noMedicinesFound')} />
        </Card>
      ) : (
        <ScrollReveal direction="up" delay={60}>
          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] px-3.5 py-2 text-sm font-semibold text-[var(--ink)]">
              <Pill className="h-4 w-4 text-[var(--primary)]" />
              <span>
                {items.length} {t(lang, 'resultsCount')}
              </span>
            </p>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {items.map((brand) => {
                const isSelected = selectedBrandId === brand.id;
                const genericText = brand.ingredients
                  .map(
                    (ing) =>
                      `${lang === 'bn' ? ing.name_bn : ing.name_en} ${ing.strength_value}${ing.strength_unit}`,
                  )
                  .join(' + ');

                return (
                  <Card
                    key={brand.id}
                    className={`flex flex-col gap-4 transition-all duration-200 hover:-translate-y-0.5 ${
                      isSelected
                        ? 'border-[var(--tint-emerald-border)] bg-[var(--card)]'
                        : 'hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <h2 className="flex items-start gap-2 break-words text-[20px] font-bold text-[var(--ink)]">
                          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] text-[var(--primary)]">
                            <Pill className="h-4 w-4" />
                          </span>
                          <span>
                            {brand.name_en} / {brand.name_bn}
                          </span>
                        </h2>
                        <p className="text-sm text-[var(--muted)]">
                          {t(lang, 'companyLabel')}: {brand.company} · {brand.dosage_form} ·{' '}
                          {brand.release_type}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] px-3.5 py-2 text-right">
                        <p className="text-lg font-bold text-[var(--ink)]">
                          ৳{brand.unit_price.toFixed(2)}
                        </p>
                        <p className="text-xs text-[var(--muted)]">
                          {t(lang, 'perUnitLabel')} {formatUnit(lang, brand.price_unit)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 text-base">
                      <p className="text-[var(--ink)]">
                        <span className="font-semibold">{t(lang, 'genericLabel')}: </span>
                        {genericText}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {brand.pill_color && brand.pill_shape && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--navbar)] px-2.5 py-1 text-sm text-[var(--muted)]">
                            <Tag className="h-4 w-4 shrink-0" />
                            <span>
                              {brand.pill_color} · {brand.pill_shape}
                            </span>
                          </span>
                        )}
                        {brand.is_nti && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] px-2.5 py-1 text-sm font-semibold text-[var(--warn)]">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>{t(lang, 'ntiBadge')}</span>
                          </span>
                        )}
                        {!brand.price_trackable && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-medium text-[var(--muted)]">
                            <Info className="h-4 w-4 shrink-0" />
                            <span>{t(lang, 'nonTrackableBadge')}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <Disclaimer variant="price" lastVerifiedAt={brand.last_verified_at} />

                    <Button
                      variant={isSelected ? 'secondary' : 'accent'}
                      onClick={() => handleToggleAlternatives(brand.id)}
                      className="w-full"
                    >
                      <span>
                        {isSelected ? t(lang, 'hideAlternatives') : t(lang, 'viewAlternatives')}
                      </span>
                    </Button>

                    {isSelected && (
                      <div className="space-y-3 rounded-xl border border-[var(--tint-emerald-border)] bg-[var(--navbar)] p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                          <div className="min-w-0 flex-1">
                            <Input
                              id={`weekly-units-${brand.id}`}
                              type="number"
                              min={1}
                              max={1000}
                              step="any"
                              label={t(lang, 'weeklyUnitsLabel')}
                              value={weeklyUnits}
                              onChange={(e) => setWeeklyUnits(e.target.value)}
                            />
                          </div>
                          <Button
                            variant="primary"
                            onClick={() => void loadAlternatives(brand.id, weeklyUnits, true)}
                            className="w-full sm:w-auto"
                          >
                            {t(lang, 'searchButton')}
                          </Button>
                        </div>

                        {altLoading ? (
                          <div className="space-y-2">
                            <Skeleton className="h-14 w-full" />
                            <Skeleton className="h-14 w-full" />
                          </div>
                        ) : altError ? (
                          <ErrorState
                            message={altError}
                            retryLabel={t(lang, 'retry')}
                            onRetry={() => void loadAlternatives(brand.id, weeklyUnits)}
                          />
                        ) : altData ? (
                          <div className="space-y-3">
                            <h3 className="text-base font-bold text-[var(--ink)]">
                              {t(lang, 'alternativesTitle')} ({altData.alternatives.length})
                            </h3>

                            {(altData.savings_warning_bn || altData.savings_warning_en) && (
                              <div className="flex items-start gap-2 rounded-xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] p-3 text-sm font-medium text-[var(--warn)]">
                                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                                <span>
                                  {lang === 'bn'
                                    ? altData.savings_warning_bn
                                    : altData.savings_warning_en}
                                </span>
                              </div>
                            )}

                            {altData.alternatives.length === 0 ? (
                              <EmptyState message={t(lang, 'noAlternativesFound')} />
                            ) : (
                              <div className="space-y-2">
                                {altData.alternatives.map((alt) => (
                                  <div
                                    key={alt.id}
                                    className={`flex flex-col gap-2 rounded-xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 sm:flex-row sm:items-center sm:justify-between ${
                                      alt.is_cheaper && !alt.savings_excluded
                                        ? 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)]'
                                        : 'border-[var(--border)] bg-[var(--card)]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className="break-words text-base font-bold text-[var(--ink)]">
                                        {alt.name_en} / {alt.name_bn}
                                      </p>
                                      <p className="text-sm text-[var(--muted)]">
                                        {alt.company} · ৳{alt.unit_price.toFixed(2)}/
                                        {formatUnit(lang, alt.price_unit)}
                                      </p>
                                    </div>

                                    <div className="flex flex-col items-start gap-1 sm:items-end">
                                      {alt.is_cheaper ? (
                                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--tint-emerald-border)] bg-[var(--card)] px-2 py-0.5 text-sm font-semibold text-[var(--safe)]">
                                          <ArrowDownRight className="h-4 w-4 shrink-0" />
                                          <span>{t(lang, 'cheaperBadge')}</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--muted)]">
                                          <Info className="h-4 w-4 shrink-0" />
                                          <span>{t(lang, 'sameOrHigherBadge')}</span>
                                        </span>
                                      )}

                                      {!alt.savings_excluded && alt.monthly_savings_bdt !== null && (
                                        <p className="text-sm font-bold text-[var(--safe)]">
                                          {t(lang, 'estimatedMonthlySavings')}: ৳
                                          {alt.monthly_savings_bdt.toFixed(2)}
                                          {t(lang, 'perMonth')}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            <Disclaimer variant="card" />
                          </div>
                        ) : null}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        </ScrollReveal>
      )}

      {toast && (
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md xl:bottom-6 xl:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function MedicinesExplorer() {
  const { lang } = useApp();
  return (
    <AuthGate
      title={t(lang, 'loginRequiredTitle')}
      description={t(lang, 'loginRequiredDesc')}
    >
      <MedicinesExplorerInner />
    </AuthGate>
  );
}
