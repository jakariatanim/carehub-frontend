'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  Pill,
  Plus,
  Shield,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { t, type Lang } from '@/i18n';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty';
import { ErrorState } from '@/components/ui/error';
import { Modal } from '@/components/ui/modal';
import { Toast } from '@/components/ui/toast';
import { Disclaimer } from '@/components/ui/disclaimer';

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

function readLang(): Lang {
  if (typeof window === 'undefined') return 'bn';
  return window.localStorage.getItem('carehub_lang') === 'en' ? 'en' : 'bn';
}

export function CatalogManager() {
  const [lang, setLang] = useState<Lang>('bn');
  const [tab, setTab] = useState<TabKey>('generics');
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'warn' | 'danger' } | null>(null);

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

  // Price edit state
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  // Password reset modal
  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [tempPassword, setTempPassword] = useState('');

  useEffect(() => {
    setLang(readLang());
    const sync = () => setLang(readLang());
    window.addEventListener('storage', sync);
    window.addEventListener('click', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('click', sync);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const showError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setForbidden(true);
        return;
      }
      const msg =
        err instanceof ApiError
          ? lang === 'bn'
            ? err.messageBn
            : err.messageEn
          : t(lang, 'errorGeneric');
      setToast({ message: msg, tone: 'danger' });
      setError(msg);
    },
    [lang],
  );

  const loadTab = useCallback(
    async (activeTab: TabKey) => {
      setLoading(true);
      setError(null);
      setForbidden(false);
      try {
        if (activeTab === 'generics') {
          const res = await apiFetch<{ success: true; data: { items: GenericItem[] } }>(
            '/api/v1/admin/generics',
          );
          setGenerics(res.data.items);
        } else if (activeTab === 'brands') {
          const res = await apiFetch<{ success: true; data: { items: BrandItem[] } }>(
            '/api/v1/admin/brands',
          );
          setBrands(res.data.items);
        } else if (activeTab === 'interactions') {
          const res = await apiFetch<{ success: true; data: { items: InteractionItem[] } }>(
            '/api/v1/admin/interactions',
          );
          setInteractions(res.data.items);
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
    [showError],
  );

  useEffect(() => {
    void loadTab(tab);
  }, [tab, loadTab]);

  const handleAddGeneric = async (e: React.FormEvent) => {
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

  const tabs: Array<{ key: TabKey; label: string; Icon: typeof Pill }> = [
    { key: 'generics', label: t(lang, 'tabGenerics'), Icon: Pill },
    { key: 'brands', label: t(lang, 'tabBrands'), Icon: Pill },
    { key: 'interactions', label: t(lang, 'tabInteractions'), Icon: AlertTriangle },
    { key: 'users', label: t(lang, 'tabUsers'), Icon: Users },
  ];

  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--ink)]">
          <Shield className="h-6 w-6 shrink-0 text-[var(--primary)]" />
          <span>{t(lang, 'catalogTitle')}</span>
        </h1>
        <p className="text-base text-[var(--muted)]">{t(lang, 'catalogSubtitle')}</p>
        <p className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] px-3 py-2 text-sm text-[var(--muted)]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
          <span>{t(lang, 'catalogPrivacyNote')}</span>
        </p>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tabs.map(({ key, label, Icon }) => (
            <Button
              key={key}
              variant={tab === key ? 'primary' : 'secondary'}
              onClick={() => setTab(key)}
              className="w-full"
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </Button>
          ))}
        </div>
      </Card>

      {forbidden ? (
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <Lock className="mt-1 h-6 w-6 shrink-0 text-[var(--primary)]" />
            <div className="space-y-1">
              <h2 className="text-[20px] font-bold text-[var(--ink)]">
                {t(lang, 'adminAccessTitle')}
              </h2>
              <p className="text-base text-[var(--muted)]">{t(lang, 'adminAccessDesc')}</p>
            </div>
          </div>
          <Link href="/login" className="inline-block">
            <Button variant="accent">{t(lang, 'goToLogin')}</Button>
          </Link>
        </Card>
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <Card key={n} className="space-y-2">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={error}
          retryLabel={t(lang, 'retry')}
          onRetry={() => void loadTab(tab)}
        />
      ) : tab === 'generics' ? (
        <div className="space-y-4">
          <Card className="space-y-4">
            <h2 className="text-[20px] font-bold text-[var(--ink)]">{t(lang, 'addGenericTitle')}</h2>
            <form onSubmit={handleAddGeneric} className="grid grid-cols-1 gap-3 md:grid-cols-4 md:items-end">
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
                <label className="flex min-h-[40px] items-center gap-2 text-sm text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={gIsNti}
                    onChange={(e) => setGIsNti(e.target.checked)}
                    className="h-5 w-5"
                  />
                  <span>{t(lang, 'ntiCheckboxLabel')}</span>
                </label>
                <Button type="submit" variant="accent" disabled={saving}>
                  <Plus className="h-4 w-4" />
                  <span>{t(lang, 'saveBtn')}</span>
                </Button>
              </div>
            </form>
          </Card>

          {generics.length === 0 ? (
            <Card>
              <EmptyState message={t(lang, 'emptyTabData')} />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {generics.map((g) => (
                <Card key={g.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-[20px] font-bold text-[var(--ink)]">
                      {g.name_en} / {g.name_bn}
                    </p>
                    <p className="text-sm text-[var(--muted)]">
                      {g.category} · {g.brand_ingredient_count} brands
                    </p>
                  </div>
                  {g.is_nti && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--warn)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--warn)]">
                      <AlertTriangle className="h-4 w-4" />
                      <span>{t(lang, 'ntiBadge')}</span>
                    </span>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'brands' ? (
        <div className="space-y-4">
          <Disclaimer variant="price" />
          {brands.length === 0 ? (
            <Card>
              <EmptyState message={t(lang, 'emptyTabData')} />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {brands.map((b) => (
                <Card key={b.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-[20px] font-bold text-[var(--ink)]">
                        {b.name_en} / {b.name_bn}
                      </p>
                      <p className="text-sm text-[var(--muted)]">
                        {b.medicine_code} · {b.company} · {b.dosage_form} · {b.release_type}
                      </p>
                    </div>
                    {b.active_schedule_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--warn)] bg-[var(--navbar)] px-2.5 py-1 text-xs font-semibold text-[var(--warn)]">
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {t(lang, 'activeInUseBadge')} ({b.active_schedule_count})
                        </span>
                      </span>
                    )}
                  </div>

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
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'interactions' ? (
        <div className="space-y-3">
          {interactions.length === 0 ? (
            <Card>
              <EmptyState message={t(lang, 'emptyTabData')} />
            </Card>
          ) : (
            interactions.map((r) => (
              <Card key={r.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-[20px] font-bold text-[var(--ink)]">
                    {r.generic_a.name_en} + {r.generic_b.name_en}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold ${
                        r.severity === 'RED'
                          ? 'border-[var(--danger)] text-[var(--danger)]'
                          : 'border-[var(--warn)] text-[var(--warn)]'
                      }`}
                    >
                      <AlertTriangle className="h-4 w-4" />
                      <span>{r.severity === 'RED' ? t(lang, 'severityRed') : t(lang, 'severityYellow')}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold ${
                        r.review_status === 'verified'
                          ? 'border-[var(--safe)] text-[var(--safe)]'
                          : 'border-[var(--border-strong)] text-[var(--muted)]'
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
                <p className="text-base text-[var(--ink)]">{r.warning_bn}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => void handleToggleRuleStatus(r)}>
                    {t(lang, 'verifyToggleBtn')}
                  </Button>
                  <Button variant="danger" onClick={() => void handleDeleteRule(r.id)}>
                    <Trash2 className="h-4 w-4" />
                    <span>{t(lang, 'deleteBtn')}</span>
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {users.length === 0 ? (
            <Card>
              <EmptyState message={t(lang, 'emptyTabData')} />
            </Card>
          ) : (
            users.map((u) => {
              const isLocked = u.locked_until !== null && new Date(u.locked_until) > new Date();
              return (
                <Card key={u.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-[20px] font-bold text-[var(--ink)]">{u.name}</p>
                      <p className="text-sm text-[var(--muted)]">
                        {u.phone} · {u.role}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold ${
                          u.is_active
                            ? 'border-[var(--safe)] text-[var(--safe)]'
                            : 'border-[var(--danger)] text-[var(--danger)]'
                        }`}
                      >
                        {u.is_active ? t(lang, 'activeBadge') : t(lang, 'inactiveBadge')}
                      </span>
                      {isLocked && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--warn)] bg-[var(--navbar)] px-2.5 py-1 text-sm font-semibold text-[var(--warn)]">
                          <Lock className="h-4 w-4" />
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
                </Card>
              );
            })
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
        <div className="fixed right-4 bottom-20 left-4 z-40 mx-auto max-w-md md:bottom-6 md:left-auto">
          <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}
