'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Pill, Search } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum, formatMedicineName } from '@/lib/patient-format';
import { smartFilterAndRank } from '@/lib/smart-search';
import { t, type Lang } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error';
import { Disclaimer } from '@/components/ui/disclaimer';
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

const PAGE_STEP = 20;

const CATEGORY_CHIPS: Array<{ key: string; bn: string; en: string }> = [
  { key: '', bn: 'সব ওষুধ', en: 'All' },
  { key: 'Gastric', bn: 'গ্যাস্ট্রিক', en: 'Gastric' },
  { key: 'Blood Pressure', bn: 'ব্লাড প্রেশার', en: 'Blood Pressure' },
  { key: 'Cardiac', bn: 'হার্ট', en: 'Cardiac' },
  { key: 'Diabetes', bn: 'ডায়াবেটিস', en: 'Diabetes' },
  { key: 'Pain', bn: 'জ্বর ও ব্যথা', en: 'Pain & Fever' },
  { key: 'Allergy', bn: 'অ্যালার্জি ও শ্বাসকষ্ট', en: 'Allergy & Asthma' },
  { key: 'Antibiotic', bn: 'অ্যান্টিবায়োটিক', en: 'Antibiotic' },
  { key: 'Supplement', bn: 'ভিটামিন ও সাপ্লিমেন্ট', en: 'Vitamins' },
];

function fmtDecimal(val: number, bn: boolean, maxFrac = 0): string {
  if (maxFrac === 0) return fmtNum(val, bn);
  try {
    return new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US', {
      maximumFractionDigits: maxFrac,
      minimumFractionDigits: maxFrac,
    }).format(val);
  } catch {
    return String(val);
  }
}

function fmtBdt(val: number, bn: boolean, maxFrac = 2): string {
  return `৳${fmtDecimal(val, bn, maxFrac)}`;
}

function formatDosageForm(form: string, bn: boolean): string {
  if (!bn) return form;
  const map: Record<string, string> = {
    tablet: 'ট্যাবলেট',
    capsule: 'ক্যাপসুল',
    syrup: 'সিরাপ',
    sachet: 'স্যাসেট',
    inhaler: 'ইনহেলার',
    injection: 'ইনজেকশন',
    drops: 'ড্রপস',
  };
  return map[form.toLowerCase()] ?? form;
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
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<MedicineBrand[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [category, setCategory] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [items, setItems] = useState<MedicineBrand[]>([]);
  const catalogCacheRef = useRef<MedicineBrand[]>([]);
  const [fuzzyUsed, setFuzzyUsed] = useState(false);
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

  const userId = user?.id ?? null;
  const userMustChangePw = Boolean(user?.mustChangePassword);

  const loadMedicines = useCallback(
    async (searchText: string, activeCategory = '') => {
      if (!userId || userMustChangePw) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set('q', searchText.trim());
        if (activeCategory) params.set('category', activeCategory);
        params.set('limit', '100');
        const res = await apiFetch<SearchResponse>(`/api/v1/medicines/search?${params.toString()}`);
        const rawItems = res.data.items;
        if (!searchText.trim() && !activeCategory) {
          catalogCacheRef.current = rawItems;
        }
        if (rawItems.length === 0 && searchText.trim()) {
          let pool = catalogCacheRef.current;
          if (pool.length === 0) {
            const catRes = await apiFetch<SearchResponse>('/api/v1/medicines/search?limit=100');
            pool = catRes.data.items;
            catalogCacheRef.current = pool;
          }
          const fuzzyMatches = smartFilterAndRank(pool, searchText.trim(), (b) => [
            b.name_en,
            b.name_bn,
            b.company,
            ...b.ingredients.flatMap((i) => [i.name_en, i.name_bn, i.category]),
          ]);
          setItems(fuzzyMatches);
          setFuzzyUsed(fuzzyMatches.length > 0);
        } else {
          const sorted = [...rawItems].sort((a, b) => a.name_en.localeCompare(b.name_en));
          setItems(sorted);
          setFuzzyUsed(Boolean(searchText.trim() && res.data.total > 0 && (res.data as { fuzzy?: boolean }).fuzzy));
        }
        setVisibleLimit(PAGE_STEP);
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
    [userId, userMustChangePw],
  );

  useEffect(() => {
    void loadMedicines('', '');
  }, [loadMedicines]);

  // Debounced live typo-tolerant suggestions from first character (English or Bangla)
  useEffect(() => {
    const trimmed = query.trim();
    if (!userId || userMustChangePw || trimmed.length < 1) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: trimmed, limit: '6' });
        if (category) params.set('category', category);
        const res = await apiFetch<SearchResponse>(`/api/v1/medicines/search?${params.toString()}`);
        if (res.data.items.length > 0) {
          setSuggestions(res.data.items);
        } else {
          let pool = catalogCacheRef.current;
          if (pool.length === 0) {
            const catRes = await apiFetch<SearchResponse>('/api/v1/medicines/search?limit=100');
            pool = catRes.data.items;
            catalogCacheRef.current = pool;
          }
          setSuggestions(
            smartFilterAndRank(pool, trimmed, (b) => [
              b.name_en,
              b.name_bn,
              b.company,
              ...b.ingredients.flatMap((i) => [i.name_en, i.name_bn, i.category]),
            ]).slice(0, 6),
          );
        }
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, category, userId, userMustChangePw]);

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
    setShowSuggestions(false);
    setSelectedBrandId(null);
    setAltData(null);
    void loadMedicines(query, category);
  };

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    setSelectedBrandId(null);
    setAltData(null);
    void loadMedicines(query, nextCategory);
  };

  const visibleItems = items.slice(0, visibleLimit);

  const softCard = 'border border-[var(--border)] bg-[var(--card)]';

  return (
    <div className="space-y-6">
      {/* Centered hero header matching CareHub homepage */}
      <section className="space-y-5 rounded-3xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-3xl space-y-2 text-center">
          <h1 className="text-[28px] leading-tight font-bold text-[var(--ink)] sm:text-[34px]">
            {bn ? 'একই উপাদানের সাশ্রয়ী বিকল্প' : 'Same-composition alternatives'}
          </h1>
          <p className="mx-auto max-w-2xl text-base text-[var(--muted)]">
            {bn
              ? 'ব্র্যান্ড বা জেনেরিক নাম দিয়ে খুঁজে দাম ও নিরাপদ বিকল্প সহজেই তুলনা করুন।'
              : 'Search by brand or generic name to compare prices and safer alternatives.'}
          </p>
        </div>

        {/* Distinct Red Price Disclaimer Box above search */}
        <div
          role="note"
          className="mx-auto flex max-w-3xl items-center justify-center gap-2.5 rounded-2xl border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-5 py-3 text-center text-sm font-semibold text-[var(--danger)] sm:text-base"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>
            {bn
              ? 'ফার্মেসিভেদে ওষুধের দাম ভিন্ন হতে পারে (ডেমো দাম, যাচাই হয়নি)। কেনার আগে ফার্মেসি থেকে নিশ্চিত হয়ে নিন।'
              : 'Pharmacy prices may vary (demo prices, not verified). Please confirm at the pharmacy before buying.'}
          </span>
        </div>

        {/* Clean single-bordered Search Box with live typo-tolerant suggestions */}
        <div className="relative mx-auto max-w-4xl">
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1 rounded-2xl border-2 border-[var(--primary)] bg-[var(--card)]">
              <Search
                className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[var(--primary)]"
                strokeWidth={2}
              />
              <input
                id="medicine-search-input"
                type="search"
                value={query}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder={
                  bn
                    ? 'Napa, নাপা, Sergel...'
                    : 'Napa, Sergel, Paracetamol...'
                }
                aria-label={t(lang, 'searchLabel')}
                autoComplete="off"
                className="min-h-[50px] w-full rounded-2xl bg-transparent py-2.5 pr-4 pl-12 text-base text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus-visible:outline-none"
              />
            </div>
            <Button
              type="submit"
              variant="accent"
              className="min-h-[52px] rounded-2xl px-7 text-base font-bold sm:w-auto"
            >
              {t(lang, 'searchButton')}
            </Button>
          </form>

          {showSuggestions && query.trim().length >= 1 && suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label={bn ? 'সাজেশন' : 'Suggestions'}
              className="absolute right-0 left-0 z-20 mt-1.5 max-h-[216px] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--card)]"
            >
              {suggestions.map((sug) => (
                <li key={sug.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setQuery(sug.name_en);
                      setShowSuggestions(false);
                      setSelectedBrandId(null);
                      setAltData(null);
                      void loadMedicines(sug.name_en, category);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center px-4 py-2 text-left text-base font-medium text-[var(--ink)] transition-colors hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]"
                  >
                    <span className="truncate">
                      {formatMedicineName(sug.name_en, sug.name_bn)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label={bn ? 'ওষুধের ধরন' : 'Medicine categories'}>
          {CATEGORY_CHIPS.map((chip) => {
            const active = category === chip.key;
            return (
              <button
                key={chip.key || 'all'}
                type="button"
                aria-pressed={active}
                onClick={() => handleCategoryChange(chip.key)}
                className={`min-h-[48px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors duration-150 ${
                  active
                    ? 'bg-[var(--jewel-emerald)] text-white'
                    : 'border border-[var(--border)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--navbar)]'
                }`}
              >
                {bn ? chip.bn : chip.en}
              </button>
            );
          })}
          {!loading && items.length > 0 && (
            <span className="inline-flex min-h-[48px] shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-bold text-[var(--primary)] tabular-nums">
              {fmtNum(items.length, bn)} {t(lang, 'resultsCount')}
            </span>
          )}
        </div>
        {!loading && fuzzyUsed && items.length > 0 && (
          <p className="mx-auto mt-3 w-fit rounded-full border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-4 py-1.5 text-sm font-semibold text-[var(--primary)]">
            {bn
              ? 'বানান একটু ভিন্ন হলেও কাছাকাছি ওষুধ দেখানো হচ্ছে'
              : 'Showing closest matching medicines for your spelling'}
          </p>
        )}
      </section>

      {/* Pure white borderless-feel medicine catalog sheet */}
      {loading ? (
        <div className={`overflow-hidden rounded-3xl ${softCard}`}>
          <div className="divide-y divide-[var(--border)]">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="space-y-2 p-6">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <ErrorState
          message={error}
          retryLabel={t(lang, 'retry')}
          onRetry={() => void loadMedicines(query, category)}
        />
      ) : items.length === 0 ? (
        <div className={`rounded-3xl p-6 text-center text-sm text-[var(--muted)] sm:p-10 ${softCard}`}>
          {t(lang, 'noMedicinesFound')}
        </div>
      ) : (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--card)]">
            <div className="hidden grid-cols-12 gap-4 border-b-2 border-[var(--primary)] bg-[var(--navbar)] px-6 py-3.5 text-sm font-bold text-[var(--ink)] lg:grid">
              <div className="col-span-5">{bn ? 'ওষুধ ও জেনেরিক' : 'Medicine & generic'}</div>
              <div className="col-span-3">{bn ? 'কোম্পানি ও ধরন' : 'Company & form'}</div>
              <div className="col-span-2 text-right">{bn ? 'একক দাম' : 'Unit price'}</div>
              <div className="col-span-2 text-right">{bn ? 'বিকল্প' : 'Alternatives'}</div>
            </div>

            <div>
              {visibleItems.map((brand) => {
                const isSelected = selectedBrandId === brand.id;
                const displayName = formatMedicineName(brand.name_en, brand.name_bn);
                const genericText = brand.ingredients
                  .map(
                    (ing) =>
                      `${bn ? ing.name_bn : ing.name_en} ${fmtDecimal(
                        ing.strength_value,
                        bn,
                        ing.strength_value % 1 !== 0 ? 1 : 0,
                      )}${ing.strength_unit}`,
                  )
                  .join(' + ');

                return (
                  <div
                    key={brand.id}
                    className="border-b-2 border-[var(--primary)]/50 last:border-b-0"
                  >
                    <div
                      className={`grid grid-cols-1 gap-3 px-6 py-4 transition-colors duration-150 lg:grid-cols-12 lg:items-center lg:gap-4 ${
                        isSelected ? 'bg-[var(--tint-emerald)]/50' : 'hover:bg-[var(--navbar)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3.5 lg:col-span-5">
                        <span
                          className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                            brand.is_nti ? 'bg-[var(--jewel-amber)]' : 'bg-[var(--jewel-teal)]'
                          }`}
                          aria-hidden="true"
                        >
                          <Pill className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <h2 className="text-[16px] font-bold text-[var(--ink)]">
                              {displayName}
                            </h2>
                            {brand.is_nti && (
                              <span className="rounded-full bg-[var(--tint-amber)] px-2 py-0.5 text-sm font-semibold text-[var(--warn)]">
                                NTI
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-[var(--muted)]">{genericText}</p>
                        </div>
                      </div>

                      <div className="min-w-0 pl-13 text-sm text-[var(--muted)] lg:col-span-3 lg:pl-0">
                        <p className="truncate font-semibold text-[var(--ink)]">{brand.company}</p>
                        <p className="text-sm">{formatDosageForm(brand.dosage_form, bn)}</p>
                      </div>

                      <div className="flex items-baseline justify-between pl-13 lg:col-span-2 lg:block lg:pl-0 lg:text-right">
                        <span className="text-sm text-[var(--muted)] lg:hidden">
                          {bn ? 'একক দাম' : 'Unit price'}
                        </span>
                        <div className="tabular-nums">
                          <p className="text-[16px] font-bold text-[var(--ink)]">
                            {fmtBdt(brand.unit_price, bn)}
                          </p>
                          <p className="text-sm text-[var(--muted)]">
                            / {formatUnit(lang, brand.price_unit)}
                          </p>
                        </div>
                      </div>

                      <div className="pl-13 lg:col-span-2 lg:flex lg:justify-end lg:pl-0">
                        <button
                          type="button"
                          aria-expanded={isSelected}
                          onClick={() => handleToggleAlternatives(brand.id)}
                          className={`inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors duration-150 lg:w-auto ${
                            isSelected
                              ? 'bg-[var(--primary)] text-white'
                              : 'bg-[var(--tint-emerald)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
                          }`}
                        >
                          <span>
                            {isSelected
                              ? bn
                                ? 'লুকান'
                                : 'Hide'
                              : bn
                                ? 'বিকল্প দেখুন'
                                : 'Compare'}
                          </span>
                          {isSelected ? (
                            <ChevronUp className="h-3.5 w-3.5" strokeWidth={2} />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
                          )}
                        </button>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="space-y-4 border-t border-[var(--border-strong)] bg-[var(--tint-emerald)]/50 px-6 py-4">
                        <div className="flex flex-wrap items-end justify-between gap-3">
                          <div className="w-full sm:max-w-[220px]">
                            <Input
                              id={`weekly-units-${brand.id}`}
                              type="number"
                              min={1}
                              max={1000}
                              step="any"
                              label={t(lang, 'weeklyUnitsLabel')}
                              value={weeklyUnits}
                              onChange={(e) => setWeeklyUnits(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void loadAlternatives(brand.id, weeklyUnits, true);
                                }
                              }}
                            />
                          </div>
                          <Button
                            variant="primary"
                            className="min-h-[48px] rounded-full px-5 sm:w-auto"
                            onClick={() => void loadAlternatives(brand.id, weeklyUnits, true)}
                          >
                            {bn ? 'হিসাব আপডেট' : 'Recalculate'}
                          </Button>
                        </div>

                        {altLoading ? (
                          <div className="space-y-2">
                            <Skeleton className="h-12 w-full rounded-xl" />
                            <Skeleton className="h-12 w-full rounded-xl" />
                          </div>
                        ) : altError ? (
                          <ErrorState
                            message={altError}
                            retryLabel={t(lang, 'retry')}
                            onRetry={() => void loadAlternatives(brand.id, weeklyUnits)}
                          />
                        ) : altData ? (
                          <div className="space-y-3">
                            <p className="text-sm font-bold text-[var(--ink)] tabular-nums">
                              {t(lang, 'alternativesTitle')} ({fmtNum(altData.alternatives.length, bn)})
                            </p>

                            {(altData.savings_warning_bn || altData.savings_warning_en) && (
                              <p className="rounded-2xl bg-[var(--jewel-amber)] px-4 py-3 text-sm font-medium text-white">
                                {bn ? altData.savings_warning_bn : altData.savings_warning_en}
                              </p>
                            )}

                            {altData.alternatives.length === 0 ? (
                              <p className="rounded-2xl bg-[var(--card)] px-4 py-6 text-center text-sm text-[var(--muted)]">
                                {t(lang, 'noAlternativesFound')}
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {altData.alternatives.map((alt) => (
                                  <div
                                    key={alt.id}
                                    className="flex flex-col gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--card)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-[15px] font-bold text-[var(--ink)]">
                                        {formatMedicineName(alt.name_en, alt.name_bn)}
                                        <span className="ml-2 text-sm font-normal text-[var(--muted)]">
                                          {alt.company}
                                        </span>
                                      </p>
                                      <p className="text-sm text-[var(--muted)] tabular-nums">
                                        {fmtBdt(alt.unit_price, bn)} / {formatUnit(lang, alt.price_unit)}
                                      </p>
                                    </div>

                                    <div className="text-left tabular-nums sm:text-right">
                                      {alt.is_cheaper ? (
                                        <span className="inline-flex items-center rounded-full bg-[var(--tint-emerald)] px-3 py-1 text-sm font-bold text-[var(--accent)]">
                                          {t(lang, 'cheaperBadge')}
                                          {!alt.savings_excluded &&
                                          alt.monthly_savings_bdt !== null
                                            ? ` · ${fmtBdt(alt.monthly_savings_bdt, bn, 0)}${t(lang, 'perMonth')}`
                                            : ''}
                                        </span>
                                      ) : (
                                        <span className="text-sm font-medium text-[var(--muted)]">
                                          {t(lang, 'sameOrHigherBadge')}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <Disclaimer
                                variant="price"
                                lastVerifiedAt={brand.last_verified_at}
                              />
                              <Disclaimer variant="card" />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {items.length > visibleLimit && (
              <div className="px-6 py-4 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
                  className="min-h-[48px] cursor-pointer rounded-full bg-[var(--tint-emerald)] px-6 text-sm font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white"
                >
                  {bn
                    ? `আরও দেখুন (${fmtNum(items.length - visibleLimit, bn)}টি বাকি)`
                    : `Show more (${fmtNum(items.length - visibleLimit, bn)} remaining)`}
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {toast && (
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto max-w-md lg:bottom-6 lg:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function MedicinesExplorer() {
  const { lang } = useApp();
  return (
    <AuthGate title={t(lang, 'loginRequiredTitle')} description={t(lang, 'loginRequiredDesc')}>
      <MedicinesExplorerInner />
    </AuthGate>
  );
}
