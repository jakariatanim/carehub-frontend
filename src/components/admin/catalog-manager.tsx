'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Hash,
  KeyRound,
  Lock,
  Pill,
  Plus,
  Search,
  Shield,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { t } from '@/i18n';
import { AuthGate } from '@/components/ui/auth-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Modal } from '@/components/ui/modal';
import { Toast } from '@/components/ui/toast';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

type TabKey = 'generics' | 'brands' | 'interactions' | 'users';

interface GenericItem {
  id: string;
  name_en: string;
  name_bn: string;
  category: string;
  is_nti: boolean;
  brand_ingredient_count: number;
}

interface BrandItem {
  id: string;
  medicine_code: string;
  name_en: string;
  name_bn: string;
  company: string;
  dosage_form: string;
  release_type: string;
  unit_price: number;
  price_unit: string;
  composition_hash: string;
  last_verified_at: string | null;
  is_active: boolean;
  active_schedule_count: number;
}

interface InteractionItem {
  id: string;
  generic_a: { id: string; name_en: string; name_bn: string };
  generic_b: { id: string; name_en: string; name_bn: string };
  severity: 'RED' | 'YELLOW';
  warning_bn: string;
  warning_en: string | null;
  recommendation_bn: string;
  rule_version: number;
  review_status: 'draft' | 'verified';
  data_source: string;
  is_active: boolean;
}

interface AdminUserItem {
  id: string;
  name: string;
  phone: string;
  role: 'PATIENT' | 'CAREGIVER' | 'ADMIN';
  is_active: boolean;
  is_test_data: boolean;
  must_change_password: boolean;
  failed_login_count: number;
  locked_until: string | null;
}

function CatalogManagerInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const [tab, setTab] = useState<TabKey>('generics');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'warn' | 'danger' } | null>(
    null,
  );

  const [generics, setGenerics] = useState<GenericItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [interactions, setInteractions] = useState<InteractionItem[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);

  // Add Generic form
  const [gNameEn, setGNameEn] = useState('');
  const [gNameBn, setGNameBn] = useState('');
  const [gCategory, setGCategory] = useState('');
  const [gIsNti, setGIsNti] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add Brand form + live composition_hash preview
  const [bCode, setBCode] = useState('');
  const [bNameEn, setBNameEn] = useState('');
  const [bNameBn, setBNameBn] = useState('');
  const [bCompany, setBCompany] = useState('');
  const [bForm, setBForm] = useState<'tablet' | 'capsule' | 'sachet' | 'syrup' | 'inhaler' | 'injection' | 'drops'>('tablet');
  const [bRelease, setBRelease] = useState<'IR' | 'SR' | 'XR' | 'MR' | 'ER' | 'DR'>('IR');
  const [bPrice, setBPrice] = useState('');
  const [bPriceUnit, setBPriceUnit] = useState<'piece' | 'sachet' | 'bottle' | 'device'>('piece');
  const [bGenericId, setBGenericId] = useState('');
  const [bStrength, setBStrength] = useState('500');
  const [bUnit, setBUnit] = useState<'mg' | 'mcg' | 'g' | 'IU' | 'ml'>('mg');
  const [hashPreview, setHashPreview] = useState<string | null>(null);

  // Add Interaction form
  const [iGenA, setIGenA] = useState('');
  const [iGenB, setIGenB] = useState('');
  const [iSeverity, setISeverity] = useState<'YELLOW' | 'RED'>('YELLOW');
  const [iWarnBn, setIWarnBn] = useState('');
  const [iWarnEn, setIWarnEn] = useState('');
  const [iRecBn, setIRecBn] = useState('');

  // Price edit state
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  // Password reset modal
  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [tempPassword, setTempPassword] = useState('');

  // Client-side search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [genericFilter, setGenericFilter] = useState<'all' | 'nti'>('all');
  const [brandFilter, setBrandFilter] = useState<'all' | 'verified' | 'draft'>('all');
  const [ruleFilter, setRuleFilter] = useState<'all' | 'draft' | 'verified' | 'RED' | 'YELLOW'>(
    'all',
  );
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'inactive' | 'locked'>('all');

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const showError = useCallback((err: unknown) => {
    const l = langRef.current;
    const msg =
      err instanceof ApiError
        ? l === 'bn'
          ? err.messageBn
          : err.messageEn
        : t(l, 'errorGeneric');
    setToast({ message: msg, tone: 'danger' });
    setError(msg);
  }, []);

  const loadTab = useCallback(
    async (activeTab: TabKey) => {
      if (!user || user.role !== 'ADMIN' || user.mustChangePassword) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        if (activeTab === 'generics') {
          const res = await apiFetch<{ success: true; data: { items: GenericItem[] } }>(
            '/api/v1/admin/generics',
          );
          setGenerics(res.data.items);
        } else if (activeTab === 'brands') {
          const [bRes, gRes] = await Promise.all([
            apiFetch<{ success: true; data: { items: BrandItem[] } }>('/api/v1/admin/brands'),
            apiFetch<{ success: true; data: { items: GenericItem[] } }>('/api/v1/admin/generics'),
          ]);
          setBrands(bRes.data.items);
          setGenerics(gRes.data.items);
        } else if (activeTab === 'interactions') {
          const [iRes, gRes] = await Promise.all([
            apiFetch<{ success: true; data: { items: InteractionItem[] } }>(
              '/api/v1/admin/interactions',
            ),
            apiFetch<{ success: true; data: { items: GenericItem[] } }>('/api/v1/admin/generics'),
          ]);
          setInteractions(iRes.data.items);
          setGenerics(gRes.data.items);
        } else {
          const res = await apiFetch<{ success: true; data: { items: AdminUserItem[] } }>(
            '/api/v1/admin/users',
          );
          setUsers(res.data.items);
        }
      } catch (err) {
        showError(err);
      } finally {
        setLoading(false);
      }
    },
    [user, showError],
  );

  useEffect(() => {
    void loadTab(tab);
  }, [tab, loadTab]);

  // Live composition_hash preview when brand form ingredient changes
  useEffect(() => {
    if (tab !== 'brands' || !bGenericId || !Number(bStrength)) {
      setHashPreview(null);
      return;
    }
    let cancelled = false;
    apiFetch<{ success: true; data: { composition_hash: string } }>(
      '/api/v1/admin/brands/preview-hash',
      {
        method: 'POST',
        body: JSON.stringify({
          dosage_form: bForm,
          release_type: bRelease,
          ingredients: [
            {
              generic_id: bGenericId,
              strength_value: Number(bStrength),
              strength_unit: bUnit,
            },
          ],
        }),
      },
    )
      .then((res) => {
        if (!cancelled) setHashPreview(res.data.composition_hash);
      })
      .catch(() => {
        if (!cancelled) setHashPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, bForm, bRelease, bGenericId, bStrength, bUnit]);

  const handleAddGeneric = async (e: FormEvent) => {
    e.preventDefault();
    if (!gNameEn.trim() || !gNameBn.trim() || !gCategory.trim()) return;
    setSaving(true);
    try {
      await apiFetch('/api/v1/admin/generics', {
        method: 'POST',
        body: JSON.stringify({
          name_en: gNameEn.trim(),
          name_bn: gNameBn.trim(),
          category: gCategory.trim(),
          is_nti: gIsNti,
        }),
      });
      setGNameEn('');
      setGNameBn('');
      setGCategory('');
      setGIsNti(false);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('generics');
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleGenericNti = async (g: GenericItem) => {
    setSaving(true);
    try {
      await apiFetch(`/api/v1/admin/generics/${g.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_nti: !g.is_nti }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('generics');
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleAddBrand = async (e: FormEvent) => {
    e.preventDefault();
    if (!bGenericId || !Number(bPrice) || !Number(bStrength)) return;
    setSaving(true);
    try {
      await apiFetch('/api/v1/admin/brands', {
        method: 'POST',
        body: JSON.stringify({
          medicine_code: bCode.trim(),
          name_en: bNameEn.trim(),
          name_bn: bNameBn.trim(),
          company: bCompany.trim(),
          dosage_form: bForm,
          release_type: bRelease,
          unit_price: Number(bPrice),
          price_unit: bPriceUnit,
          ingredients: [
            {
              generic_id: bGenericId,
              strength_value: Number(bStrength),
              strength_unit: bUnit,
            },
          ],
        }),
      });
      setBCode('');
      setBNameEn('');
      setBNameBn('');
      setBCompany('');
      setBPrice('');
      setHashPreview(null);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('brands');
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateBrandPrice = async (brand: BrandItem) => {
    const raw = priceDrafts[brand.id];
    const nextPrice = Number(raw);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;
    setSaving(true);
    try {
      await apiFetch(`/api/v1/admin/brands/${brand.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ unit_price: nextPrice }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('brands');
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyBrandPrice = async (brand: BrandItem) => {
    setSaving(true);
    try {
      await apiFetch(`/api/v1/admin/brands/${brand.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ last_verified_at: new Date().toISOString() }),
      });
      setToast({
        message: bn ? 'দাম যাচাইকৃত হিসেবে চিহ্নিত হয়েছে।' : 'Price marked as verified.',
        tone: 'safe',
      });
      void loadTab('brands');
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleAddInteraction = async (e: FormEvent) => {
    e.preventDefault();
    if (!iGenA || !iGenB || iGenA === iGenB) return;
    setSaving(true);
    try {
      await apiFetch('/api/v1/admin/interactions', {
        method: 'POST',
        body: JSON.stringify({
          generic_a_id: iGenA,
          generic_b_id: iGenB,
          severity: iSeverity,
          warning_bn: iWarnBn.trim(),
          warning_en: iWarnEn.trim() || null,
          recommendation_bn: iRecBn.trim(),
          review_status: 'draft',
        }),
      });
      setIGenA('');
      setIGenB('');
      setIWarnBn('');
      setIWarnEn('');
      setIRecBn('');
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('interactions');
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRuleStatus = async (rule: InteractionItem) => {
    const nextStatus = rule.review_status === 'draft' ? 'verified' : 'draft';
    try {
      await apiFetch(`/api/v1/admin/interactions/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ review_status: nextStatus }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('interactions');
    } catch (err) {
      showError(err);
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      await apiFetch(`/api/v1/admin/interactions/${id}`, { method: 'DELETE' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('interactions');
    } catch (err) {
      showError(err);
    }
  };

  const handleToggleUserStatus = async (u: AdminUserItem) => {
    try {
      await apiFetch(`/api/v1/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('users');
    } catch (err) {
      showError(err);
    }
  };

  const handleUnlockUser = async (u: AdminUserItem) => {
    try {
      await apiFetch(`/api/v1/admin/users/${u.id}/unlock`, { method: 'PATCH' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('users');
    } catch (err) {
      showError(err);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || tempPassword.length < 6) return;
    setSaving(true);
    try {
      await apiFetch(`/api/v1/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ temporary_password: tempPassword }),
      });
      setResetTarget(null);
      setTempPassword('');
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('users');
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredGenerics = generics.filter((g) => {
    if (genericFilter === 'nti' && !g.is_nti) return false;
    if (!q) return true;
    return (
      g.name_en.toLowerCase().includes(q) ||
      g.name_bn.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q)
    );
  });
  const filteredBrands = brands.filter((b) => {
    if (brandFilter === 'verified' && !b.last_verified_at) return false;
    if (brandFilter === 'draft' && b.last_verified_at) return false;
    if (!q) return true;
    return (
      b.name_en.toLowerCase().includes(q) ||
      b.name_bn.toLowerCase().includes(q) ||
      b.company.toLowerCase().includes(q) ||
      b.medicine_code.toLowerCase().includes(q)
    );
  });
  const filteredInteractions = interactions.filter((r) => {
    if (ruleFilter === 'draft' && r.review_status !== 'draft') return false;
    if (ruleFilter === 'verified' && r.review_status !== 'verified') return false;
    if (ruleFilter === 'RED' && r.severity !== 'RED') return false;
    if (ruleFilter === 'YELLOW' && r.severity !== 'YELLOW') return false;
    if (!q) return true;
    return (
      r.generic_a.name_en.toLowerCase().includes(q) ||
      r.generic_b.name_en.toLowerCase().includes(q) ||
      r.warning_bn.toLowerCase().includes(q) ||
      (r.warning_en ?? '').toLowerCase().includes(q)
    );
  });
  const filteredUsers = users.filter((u) => {
    const isLocked = u.locked_until !== null && new Date(u.locked_until) > new Date();
    if (userFilter === 'active' && !u.is_active) return false;
    if (userFilter === 'inactive' && u.is_active) return false;
    if (userFilter === 'locked' && !isLocked) return false;
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ key: TabKey; label: string; Icon: typeof Pill }> = [
    { key: 'generics', label: t(lang, 'tabGenerics'), Icon: Pill },
    { key: 'brands', label: t(lang, 'tabBrands'), Icon: Pill },
    { key: 'interactions', label: t(lang, 'tabInteractions'), Icon: AlertTriangle },
    { key: 'users', label: t(lang, 'tabUsers'), Icon: Users },
  ];

  return (
    <div className="space-y-6">
      <ScrollReveal>
        <section className="space-y-4 rounded-2xl border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--tint-indigo-border)] bg-[var(--card)] text-[var(--primary)] shadow-sm">
              <Shield className="h-6 w-6" />
            </span>
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-[var(--ink)]">{t(lang, 'catalogTitle')}</h1>
              <p className="text-base text-[var(--muted)]">{t(lang, 'catalogSubtitle')}</p>
            </div>
          </div>
          <p className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-sm font-medium text-[var(--muted)]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
            <span>{t(lang, 'catalogPrivacyNote')}</span>
          </p>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5 sm:grid-cols-4">
            {tabs.map(({ key, label, Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTab(key);
                    setSearchQuery('');
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-200 ${
                    active
                      ? 'bg-[var(--primary)] text-white shadow-sm'
                      : 'text-[var(--ink)] hover:bg-[var(--tint-indigo)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm"
            >
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={error}
          retryLabel={t(lang, 'retry')}
          onRetry={() => void loadTab(tab)}
        />
      ) : tab === 'generics' ? (
        <div className="space-y-5">
          <ScrollReveal delay={40}>
            <section className="space-y-4 rounded-2xl border border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-5 shadow-sm">
              <h2 className="text-[20px] font-bold text-[var(--ink)]">
                {t(lang, 'addGenericTitle')}
              </h2>
              <form
                onSubmit={handleAddGeneric}
                className="grid grid-cols-1 gap-3 md:grid-cols-4 md:items-end"
              >
                <Input
                  id="g-name-en"
                  label={t(lang, 'nameEnLabel')}
                  value={gNameEn}
                  onChange={(e) => setGNameEn(e.target.value)}
                  required
                />
                <Input
                  id="g-name-bn"
                  label={t(lang, 'nameBnLabel')}
                  value={gNameBn}
                  onChange={(e) => setGNameBn(e.target.value)}
                  required
                />
                <Input
                  id="g-cat"
                  label={t(lang, 'categoryLabel')}
                  value={gCategory}
                  onChange={(e) => setGCategory(e.target.value)}
                  required
                />
                <div className="flex flex-col gap-2">
                  <label className="flex min-h-[40px] items-center gap-2 text-sm font-medium text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={gIsNti}
                      onChange={(e) => setGIsNti(e.target.checked)}
                      className="h-5 w-5"
                    />
                    <span>{t(lang, 'ntiCheckboxLabel')}</span>
                  </label>
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={saving}
                    className="transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t(lang, 'saveBtn')}</span>
                  </Button>
                </div>
              </form>
            </section>
          </ScrollReveal>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={bn ? 'জেনেরিক খুঁজুন...' : 'Search generics...'}
                aria-label={bn ? 'জেনেরিক খুঁজুন' : 'Search generics'}
                className="min-h-[44px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--navbar)] py-2 pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['all', 'nti'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGenericFilter(f)}
                  className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all duration-200 ${
                    genericFilter === f
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--navbar)] text-[var(--ink)] hover:bg-[var(--tint-amber)]'
                  }`}
                >
                  {f === 'all' ? (bn ? 'সব' : 'All') : 'NTI'}
                </button>
              ))}
            </div>
          </div>

          {filteredGenerics.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
              <EmptyState message={t(lang, 'emptyTabData')} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredGenerics.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--tint-indigo-border)] hover:shadow-md"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] text-[var(--primary)]">
                      <Pill className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-[20px] font-bold text-[var(--ink)]">
                        {g.name_en} / {g.name_bn}
                      </p>
                      <p className="text-sm font-medium text-[var(--muted)]">
                        {g.category} · {g.brand_ingredient_count} brands
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {g.is_nti && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] px-2.5 py-1 text-sm font-semibold text-[var(--warn)]">
                        <AlertTriangle className="h-4 w-4" />
                        <span>{t(lang, 'ntiBadge')}</span>
                      </span>
                    )}
                    <Button
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void handleToggleGenericNti(g)}
                    >
                      {g.is_nti ? (bn ? 'NTI সরান' : 'Unset NTI') : bn ? 'NTI করুন' : 'Mark NTI'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'brands' ? (
        <div className="space-y-5">
          <ScrollReveal delay={40}>
            <section className="space-y-4 rounded-2xl border border-[var(--tint-teal-border)] bg-[var(--tint-teal)] p-5 shadow-sm">
              <h2 className="text-[20px] font-bold text-[var(--ink)]">
                {bn ? 'নতুন ব্র্যান্ড যোগ করুন' : 'Add New Brand'}
              </h2>
              <form
                onSubmit={handleAddBrand}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
              >
                <Input
                  id="b-code"
                  label="Medicine Code"
                  placeholder="BD-PAR-500-NEW"
                  value={bCode}
                  onChange={(e) => setBCode(e.target.value)}
                  required
                />
                <Input
                  id="b-name-en"
                  label={t(lang, 'nameEnLabel')}
                  value={bNameEn}
                  onChange={(e) => setBNameEn(e.target.value)}
                  required
                />
                <Input
                  id="b-name-bn"
                  label={t(lang, 'nameBnLabel')}
                  value={bNameBn}
                  onChange={(e) => setBNameBn(e.target.value)}
                  required
                />
                <Input
                  id="b-company"
                  label={t(lang, 'companyLabel')}
                  value={bCompany}
                  onChange={(e) => setBCompany(e.target.value)}
                  required
                />
                <div className="flex min-w-0 flex-col gap-1.5">
                  <label htmlFor="b-generic" className="text-sm font-medium text-[var(--ink)]">
                    {t(lang, 'genericLabel')}
                  </label>
                  <select
                    id="b-generic"
                    value={bGenericId}
                    onChange={(e) => setBGenericId(e.target.value)}
                    required
                    className="min-h-[48px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                  >
                    <option value="">{bn ? 'জেনেরিক বেছে নিন' : 'Select generic'}</option>
                    {generics.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name_en} ({g.name_bn})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <Input
                      id="b-str"
                      type="number"
                      step="any"
                      min="0.01"
                      label={bn ? 'মাত্রা' : 'Strength'}
                      value={bStrength}
                      onChange={(e) => setBStrength(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="b-unit" className="text-sm font-medium text-[var(--ink)]">
                      {bn ? 'একক' : 'Unit'}
                    </label>
                    <select
                      id="b-unit"
                      value={bUnit}
                      onChange={(e) => setBUnit(e.target.value as typeof bUnit)}
                      className="min-h-[48px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-2 text-base text-[var(--ink)]"
                    >
                      {['mg', 'mcg', 'g', 'IU', 'ml'].map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-2">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="b-form" className="text-sm font-medium text-[var(--ink)]">
                      {bn ? 'ফর্ম' : 'Form'}
                    </label>
                    <select
                      id="b-form"
                      value={bForm}
                      onChange={(e) => setBForm(e.target.value as typeof bForm)}
                      className="min-h-[48px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-2 text-base text-[var(--ink)]"
                    >
                      {['tablet', 'capsule', 'sachet', 'syrup', 'inhaler', 'injection', 'drops'].map(
                        (f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="b-rel" className="text-sm font-medium text-[var(--ink)]">
                      {bn ? 'রিলিজ' : 'Release'}
                    </label>
                    <select
                      id="b-rel"
                      value={bRelease}
                      onChange={(e) => setBRelease(e.target.value as typeof bRelease)}
                      className="min-h-[48px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-2 text-base text-[var(--ink)]"
                    >
                      {['IR', 'SR', 'XR', 'MR', 'ER', 'DR'].map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <Input
                      id="b-price"
                      type="number"
                      step="0.01"
                      min="0.01"
                      label={t(lang, 'priceLabel')}
                      value={bPrice}
                      onChange={(e) => setBPrice(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="b-punit" className="text-sm font-medium text-[var(--ink)]">
                      {bn ? 'দাম একক' : 'Price unit'}
                    </label>
                    <select
                      id="b-punit"
                      value={bPriceUnit}
                      onChange={(e) => setBPriceUnit(e.target.value as typeof bPriceUnit)}
                      className="min-h-[48px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-2 text-base text-[var(--ink)]"
                    >
                      {['piece', 'sachet', 'bottle', 'device'].map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
                  {hashPreview ? (
                    <p className="flex min-w-0 items-center gap-2 rounded-lg border border-[var(--tint-indigo-border)] bg-[var(--card)] px-3 py-2 text-xs font-medium text-[var(--muted)]">
                      <Hash className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                      <span className="truncate font-mono">composition_hash: {hashPreview}</span>
                    </p>
                  ) : (
                    <span />
                  )}
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={saving}
                    className="transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{bn ? 'ব্র্যান্ড যোগ করুন' : 'Create Brand'}</span>
                  </Button>
                </div>
              </form>
            </section>
          </ScrollReveal>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={bn ? 'ব্র্যান্ড, কোম্পানি বা কোড খুঁজুন...' : 'Search brands, company or code...'}
                aria-label={bn ? 'ব্র্যান্ড খুঁজুন' : 'Search brands'}
                className="min-h-[44px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--navbar)] py-2 pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['all', 'verified', 'draft'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setBrandFilter(f)}
                  className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all duration-200 ${
                    brandFilter === f
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--navbar)] text-[var(--ink)] hover:bg-[var(--tint-emerald)]'
                  }`}
                >
                  {f === 'all'
                    ? bn
                      ? 'সব'
                      : 'All'
                    : f === 'verified'
                      ? t(lang, 'verifiedBadge')
                      : t(lang, 'draftBadge')}
                </button>
              ))}
            </div>
          </div>

          {filteredBrands.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
              <EmptyState message={t(lang, 'emptyTabData')} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {filteredBrands.map((b) => (
                <div
                  key={b.id}
                  className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--tint-emerald-border)] hover:shadow-md"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-[20px] font-bold text-[var(--ink)]">
                        {b.name_en} / {b.name_bn}
                      </p>
                      <p className="text-sm font-medium text-[var(--muted)]">
                        {b.medicine_code} · {b.company} · {b.dosage_form} · {b.release_type}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${
                          b.last_verified_at
                            ? 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)]'
                            : 'border-[var(--tint-amber-border)] bg-[var(--tint-amber)] text-[var(--warn)]'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {b.last_verified_at ? t(lang, 'verifiedBadge') : t(lang, 'draftBadge')}
                        </span>
                      </span>
                      {b.active_schedule_count > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--tint-rose-border)] bg-[var(--tint-rose)] px-2.5 py-0.5 text-xs font-semibold text-[var(--danger)]">
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {t(lang, 'activeInUseBadge')} ({b.active_schedule_count})
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  <Disclaimer variant="price" lastVerifiedAt={b.last_verified_at} />

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <Input
                        id={`price-${b.id}`}
                        type="number"
                        step="0.01"
                        min="0.01"
                        label={t(lang, 'priceLabel')}
                        value={priceDrafts[b.id] ?? String(b.unit_price)}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                      />
                    </div>
                    <Button
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void handleUpdateBrandPrice(b)}
                    >
                      {t(lang, 'updatePriceBtn')}
                    </Button>
                    <Button
                      variant="primary"
                      disabled={saving}
                      onClick={() => void handleVerifyBrandPrice(b)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{bn ? 'দাম যাচাই' : 'Verify Price'}</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'interactions' ? (
        <div className="space-y-5">
          <ScrollReveal delay={40}>
            <section className="space-y-4 rounded-2xl border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] p-5 shadow-sm">
              <h2 className="text-[20px] font-bold text-[var(--ink)]">
                {bn ? 'নতুন ইন্টারঅ্যাকশন রুল যোগ করুন' : 'Create Interaction Rule'}
              </h2>
              <form onSubmit={handleAddInteraction} className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="i-gen-a" className="text-sm font-medium text-[var(--ink)]">
                    {bn ? 'জেনেরিক A' : 'Generic A'}
                  </label>
                  <select
                    id="i-gen-a"
                    value={iGenA}
                    onChange={(e) => setIGenA(e.target.value)}
                    required
                    className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                  >
                    <option value="">{bn ? 'বেছে নিন' : 'Select'}</option>
                    {generics.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="i-gen-b" className="text-sm font-medium text-[var(--ink)]">
                    {bn ? 'জেনেরিক B' : 'Generic B'}
                  </label>
                  <select
                    id="i-gen-b"
                    value={iGenB}
                    onChange={(e) => setIGenB(e.target.value)}
                    required
                    className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                  >
                    <option value="">{bn ? 'বেছে নিন' : 'Select'}</option>
                    {generics.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="i-sev" className="text-sm font-medium text-[var(--ink)]">
                    {bn ? 'ঝুঁকির মাত্রা' : 'Severity'}
                  </label>
                  <select
                    id="i-sev"
                    value={iSeverity}
                    onChange={(e) => setISeverity(e.target.value as 'YELLOW' | 'RED')}
                    className="min-h-[48px] rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                  >
                    <option value="YELLOW">{t(lang, 'severityYellow')}</option>
                    <option value="RED">{t(lang, 'severityRed')}</option>
                  </select>
                </div>
                <Input
                  id="i-warn-bn"
                  label={bn ? 'সতর্কবার্তা (বাংলা)' : 'Warning (Bangla)'}
                  value={iWarnBn}
                  onChange={(e) => setIWarnBn(e.target.value)}
                  required
                  minLength={5}
                />
                <Input
                  id="i-warn-en"
                  label={bn ? 'সতর্কবার্তা (English, ঐচ্ছিক)' : 'Warning (English, optional)'}
                  value={iWarnEn}
                  onChange={(e) => setIWarnEn(e.target.value)}
                />
                <Input
                  id="i-rec-bn"
                  label={bn ? 'পরামর্শ (বাংলা)' : 'Recommendation (Bangla)'}
                  value={iRecBn}
                  onChange={(e) => setIRecBn(e.target.value)}
                  required
                  minLength={5}
                />
                <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-3">
                  <Disclaimer variant="card" />
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={saving || !iGenA || iGenA === iGenB}
                    className="transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{bn ? 'রুল যোগ করুন (draft)' : 'Create Rule (draft)'}</span>
                  </Button>
                </div>
              </form>
            </section>
          </ScrollReveal>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={bn ? 'জেনেরিক বা সতর্কবার্তা খুঁজুন...' : 'Search interactions...'}
                aria-label={bn ? 'ইন্টারঅ্যাকশন খুঁজুন' : 'Search interactions'}
                className="min-h-[44px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--navbar)] py-2 pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['all', 'draft', 'verified', 'RED', 'YELLOW'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setRuleFilter(f)}
                  className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all duration-200 ${
                    ruleFilter === f
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--navbar)] text-[var(--ink)] hover:bg-[var(--tint-amber)]'
                  }`}
                >
                  {f === 'all'
                    ? bn
                      ? 'সব'
                      : 'All'
                    : f === 'draft'
                      ? t(lang, 'draftBadge')
                      : f === 'verified'
                        ? t(lang, 'verifiedBadge')
                        : f === 'RED'
                          ? t(lang, 'severityRed')
                          : t(lang, 'severityYellow')}
                </button>
              ))}
            </div>
          </div>

          {filteredInteractions.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
              <EmptyState message={t(lang, 'emptyTabData')} />
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInteractions.map((r) => (
                <div
                  key={r.id}
                  className={`space-y-3 rounded-2xl border border-l-4 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    r.severity === 'RED'
                      ? 'border-[var(--tint-rose-border)] border-l-[var(--danger)] bg-[var(--tint-rose)]'
                      : 'border-[var(--tint-amber-border)] border-l-[var(--warn)] bg-[var(--tint-amber)]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[20px] font-bold text-[var(--ink)]">
                      {r.generic_a.name_en} + {r.generic_b.name_en}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border bg-[var(--card)] px-2.5 py-1 text-sm font-semibold ${
                          r.severity === 'RED'
                            ? 'border-[var(--danger)] text-[var(--danger)]'
                            : 'border-[var(--warn)] text-[var(--warn)]'
                        }`}
                      >
                        <AlertTriangle className="h-4 w-4" />
                        <span>
                          {r.severity === 'RED' ? t(lang, 'severityRed') : t(lang, 'severityYellow')}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-sm font-semibold ${
                          r.review_status === 'verified'
                            ? 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)]'
                            : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--muted)]'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {r.review_status === 'verified'
                            ? t(lang, 'verifiedBadge')
                            : t(lang, 'draftBadge')}
                        </span>
                      </span>
                    </div>
                  </div>
                  <p className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-base text-[var(--ink)]">
                    {bn ? r.warning_bn : r.warning_en || r.warning_bn}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => void handleToggleRuleStatus(r)}>
                      {t(lang, 'verifyToggleBtn')}
                    </Button>
                    <Button variant="danger" onClick={() => void handleDeleteRule(r.id)}>
                      <Trash2 className="h-4 w-4" />
                      <span>{t(lang, 'deleteBtn')}</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 shadow-sm">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={bn ? 'নাম, ফোন বা রোল খুঁজুন...' : 'Search users...'}
                aria-label={bn ? 'ব্যবহারকারী খুঁজুন' : 'Search users'}
                className="min-h-[44px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--navbar)] py-2 pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {(['all', 'active', 'inactive', 'locked'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setUserFilter(f)}
                  className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all duration-200 ${
                    userFilter === f
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--navbar)] text-[var(--ink)] hover:bg-[var(--tint-teal)]'
                  }`}
                >
                  {f === 'all'
                    ? bn
                      ? 'সব'
                      : 'All'
                    : f === 'active'
                      ? t(lang, 'activeBadge')
                      : f === 'inactive'
                        ? t(lang, 'inactiveBadge')
                        : t(lang, 'lockedBadge')}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
              <EmptyState message={t(lang, 'emptyTabData')} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredUsers.map((u) => {
                const isLocked = u.locked_until !== null && new Date(u.locked_until) > new Date();
                const roleTint =
                  u.role === 'ADMIN'
                    ? 'border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] text-[var(--primary)]'
                    : u.role === 'CAREGIVER'
                      ? 'border-[var(--tint-teal-border)] bg-[var(--tint-teal)] text-[var(--ink)]'
                      : 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)]';
                return (
                  <div
                    key={u.id}
                    className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--tint-teal-border)] hover:shadow-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-[20px] font-bold text-[var(--ink)]">
                          {u.name}
                        </p>
                        <p className="text-sm font-medium text-[var(--muted)]">{u.phone}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${roleTint}`}
                        >
                          {u.role}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${
                            u.is_active
                              ? 'border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--safe)]'
                              : 'border-[var(--tint-rose-border)] bg-[var(--tint-rose)] text-[var(--danger)]'
                          }`}
                        >
                          {u.is_active ? t(lang, 'activeBadge') : t(lang, 'inactiveBadge')}
                        </span>
                        {isLocked && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--tint-amber-border)] bg-[var(--tint-amber)] px-2.5 py-0.5 text-xs font-semibold text-[var(--warn)]">
                            <Lock className="h-3.5 w-3.5" />
                            <span>{t(lang, 'lockedBadge')}</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => void handleToggleUserStatus(u)}>
                        {u.is_active ? t(lang, 'deactivateBtn') : t(lang, 'activateBtn')}
                      </Button>
                      {isLocked && (
                        <Button variant="secondary" onClick={() => void handleUnlockUser(u)}>
                          <Unlock className="h-4 w-4" />
                          <span>{t(lang, 'unlockBtn')}</span>
                        </Button>
                      )}
                      <Button
                        variant="accent"
                        onClick={() => {
                          setResetTarget(u);
                          setTempPassword('');
                        }}
                      >
                        <KeyRound className="h-4 w-4" />
                        <span>{t(lang, 'resetPwBtn')}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {resetTarget && (
        <Modal
          open={Boolean(resetTarget)}
          title={`${t(lang, 'resetPwBtn')}: ${resetTarget.name}`}
          onClose={() => setResetTarget(null)}
        >
          <div className="space-y-4">
            <Input
              id="temp-pw-input"
              type="password"
              label={t(lang, 'tempPwLabel')}
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setResetTarget(null)}>
                {t(lang, 'cancelBtn')}
              </Button>
              <Button
                variant="danger"
                disabled={saving || tempPassword.length < 6}
                onClick={() => void handleResetPassword()}
              >
                {t(lang, 'confirmResetBtn')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {toast && (
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md xl:bottom-6 xl:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

export function CatalogManager() {
  const { lang } = useApp();
  return (
    <AuthGate
      allowedRoles={['ADMIN']}
      title={t(lang, 'adminAccessTitle')}
      description={t(lang, 'adminAccessDesc')}
    >
      <CatalogManagerInner />
    </AuthGate>
  );
}
