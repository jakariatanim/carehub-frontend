'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Hash,
  KeyRound,
  Layers,
  Lock,
  Pencil,
  Pill,
  Plus,
  Search,
  Shield,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { fmtNum } from '@/lib/patient-format';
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

type TabKey = 'generics' | 'brands' | 'interactions' | 'users';
type GenericFilter = 'all' | 'nti' | 'empty';
type BrandFilter = 'all' | 'verified' | 'draft' | 'missing-pill';
type RuleFilter = 'all' | 'draft' | 'verified' | 'RED' | 'YELLOW';
type UserFilter = 'all' | 'active' | 'inactive' | 'locked';

const PAGE_STEP = 20;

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
  pill_color: string | null;
  pill_shape: string | null;
  composition_hash: string;
  last_verified_at: string | null;
  is_active: boolean;
  active_schedule_count: number;
  ingredients?: Array<{
    generic_id: string;
    name_en: string;
    name_bn: string;
  }>;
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

interface TabCounts {
  generics: number;
  brands: number;
  interactions: number;
  users: number;
}

function fmtBdt(val: number, bn: boolean): string {
  try {
    return `৳${new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(val)}`;
  } catch {
    return `৳${val}`;
  }
}

const selectCls =
  'min-h-[48px] w-full rounded-xl border border-[var(--input-border)] bg-[var(--card)] px-3 text-sm font-medium text-[var(--ink)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--tint-indigo)]';

const softCard =
  'overflow-hidden rounded-3xl bg-[var(--card)] shadow-[0_8px_28px_rgba(15,23,42,0.05)]';

function CatalogManagerInner() {
  const { user, lang } = useApp();
  const bn = lang === 'bn';
  const langRef = useRef(lang);
  langRef.current = lang;

  const userId = user?.id ?? null;
  const userRole = user?.role ?? null;
  const mustChangePw = Boolean(user?.mustChangePassword);

  const [tab, setTab] = useState<TabKey>('generics');
  const [counts, setCounts] = useState<TabCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'safe' | 'warn' | 'danger' } | null>(
    null,
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const [generics, setGenerics] = useState<GenericItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [interactions, setInteractions] = useState<InteractionItem[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);

  // Add Generic form
  const [gNameEn, setGNameEn] = useState('');
  const [gNameBn, setGNameBn] = useState('');
  const [gCategory, setGCategory] = useState('');
  const [gIsNti, setGIsNti] = useState(false);

  // Edit Generic inline state
  const [editGenericId, setEditGenericId] = useState<string | null>(null);
  const [egNameEn, setEgNameEn] = useState('');
  const [egNameBn, setEgNameBn] = useState('');
  const [egCategory, setEgCategory] = useState('');
  const [egIsNti, setEgIsNti] = useState(false);

  // Add Brand form + live composition_hash preview
  const [bCode, setBCode] = useState('');
  const [bNameEn, setBNameEn] = useState('');
  const [bNameBn, setBNameBn] = useState('');
  const [bCompany, setBCompany] = useState('');
  const [bForm, setBForm] = useState<
    'tablet' | 'capsule' | 'sachet' | 'syrup' | 'inhaler' | 'injection' | 'drops'
  >('tablet');
  const [bRelease, setBRelease] = useState<'IR' | 'SR' | 'XR' | 'MR' | 'ER' | 'DR'>('IR');
  const [bPrice, setBPrice] = useState('');
  const [bPriceUnit, setBPriceUnit] = useState<'piece' | 'sachet' | 'bottle' | 'device'>('piece');
  const [bGenericId, setBGenericId] = useState('');
  const [bStrength, setBStrength] = useState('500');
  const [bUnit, setBUnit] = useState<'mg' | 'mcg' | 'g' | 'IU' | 'ml'>('mg');
  const [hashPreview, setHashPreview] = useState<string | null>(null);

  // Edit Brand inline state
  const [editBrandId, setEditBrandId] = useState<string | null>(null);
  const [ebNameEn, setEbNameEn] = useState('');
  const [ebNameBn, setEbNameBn] = useState('');
  const [ebCompany, setEbCompany] = useState('');
  const [ebPrice, setEbPrice] = useState('');
  const [ebPillColor, setEbPillColor] = useState('');
  const [ebPillShape, setEbPillShape] = useState('');
  const [ebIsActive, setEbIsActive] = useState(true);

  // Add Interaction form
  const [iGenA, setIGenA] = useState('');
  const [iGenB, setIGenB] = useState('');
  const [iSeverity, setISeverity] = useState<'YELLOW' | 'RED'>('YELLOW');
  const [iWarnBn, setIWarnBn] = useState('');
  const [iWarnEn, setIWarnEn] = useState('');
  const [iRecBn, setIRecBn] = useState('');

  // Edit Interaction inline state
  const [editRuleId, setEditRuleId] = useState<string | null>(null);
  const [erSeverity, setErSeverity] = useState<'YELLOW' | 'RED'>('YELLOW');
  const [erWarnBn, setErWarnBn] = useState('');
  const [erWarnEn, setErWarnEn] = useState('');
  const [erRecBn, setErRecBn] = useState('');

  // Confirm delete rule & deactivate user modals
  const [deleteTarget, setDeleteTarget] = useState<InteractionItem | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUserItem | null>(null);

  // Password reset modal
  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [showTempPw, setShowTempPw] = useState(false);

  // Client-side search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [genericFilter, setGenericFilter] = useState<GenericFilter>('all');
  const [brandFilter, setBrandFilter] = useState<BrandFilter>('all');
  const [ruleFilter, setRuleFilter] = useState<RuleFilter>('all');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'PATIENT' | 'CAREGIVER' | 'ADMIN'>('all');
  const [hideDemoUsers, setHideDemoUsers] = useState(false);

  // Read deep-link query params once on mount (build-safe without Suspense bailout)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get('tab');
    const qFilter = params.get('filter');
    if (qTab === 'generics' || qTab === 'brands' || qTab === 'interactions' || qTab === 'users') {
      setTab(qTab);
    }
    if (qTab === 'generics' && (qFilter === 'all' || qFilter === 'nti' || qFilter === 'empty')) {
      setGenericFilter(qFilter);
    } else if (
      qTab === 'brands' &&
      (qFilter === 'all' || qFilter === 'verified' || qFilter === 'draft' || qFilter === 'missing-pill')
    ) {
      setBrandFilter(qFilter);
    } else if (
      qTab === 'interactions' &&
      (qFilter === 'all' ||
        qFilter === 'draft' ||
        qFilter === 'verified' ||
        qFilter === 'RED' ||
        qFilter === 'YELLOW')
    ) {
      setRuleFilter(qFilter);
    } else if (
      qTab === 'users' &&
      (qFilter === 'all' || qFilter === 'active' || qFilter === 'inactive' || qFilter === 'locked')
    ) {
      setUserFilter(qFilter);
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Action errors only show Toast — never wipe the loaded table with full-page ErrorState
  const showActionError = useCallback((err: unknown) => {
    const l = langRef.current;
    const msg =
      err instanceof ApiError
        ? l === 'bn'
          ? err.messageBn
          : err.messageEn
        : t(l, 'errorGeneric');
    setToast({ message: msg, tone: 'danger' });
  }, []);

  const loadCounts = useCallback(async () => {
    if (!userId || userRole !== 'ADMIN' || mustChangePw) return;
    try {
      const res = await apiFetch<{
        success: true;
        data: {
          users: { total: number };
          catalog: { generics: number; brands: number; interactions: number };
        };
      }>('/api/v1/admin/overview');
      setCounts({
        generics: res.data.catalog.generics,
        brands: res.data.catalog.brands,
        interactions: res.data.catalog.interactions,
        users: res.data.users.total,
      });
    } catch {
      // Non-critical: tab counts fall back to loaded array lengths
    }
  }, [userId, userRole, mustChangePw]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const loadTab = useCallback(
    async (activeTab: TabKey, silent = false) => {
      if (!userId || userRole !== 'ADMIN' || mustChangePw) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);

      try {
        if (activeTab === 'generics') {
          const res = await apiFetch<{ success: true; data: { items: GenericItem[] } }>(
            '/api/v1/admin/generics',
            { signal: controller.signal },
          );
          setGenerics(res.data.items);
          setCounts((prev) => (prev ? { ...prev, generics: res.data.items.length } : prev));
        } else if (activeTab === 'brands') {
          const [bRes, gRes] = await Promise.all([
            apiFetch<{ success: true; data: { items: BrandItem[] } }>('/api/v1/admin/brands', {
              signal: controller.signal,
            }),
            apiFetch<{ success: true; data: { items: GenericItem[] } }>('/api/v1/admin/generics', {
              signal: controller.signal,
            }),
          ]);
          setBrands(bRes.data.items);
          setGenerics(gRes.data.items);
          setCounts((prev) =>
            prev
              ? { ...prev, brands: bRes.data.items.length, generics: gRes.data.items.length }
              : prev,
          );
        } else if (activeTab === 'interactions') {
          const [iRes, gRes] = await Promise.all([
            apiFetch<{ success: true; data: { items: InteractionItem[] } }>(
              '/api/v1/admin/interactions',
              { signal: controller.signal },
            ),
            apiFetch<{ success: true; data: { items: GenericItem[] } }>('/api/v1/admin/generics', {
              signal: controller.signal,
            }),
          ]);
          setInteractions(iRes.data.items);
          setGenerics(gRes.data.items);
          setCounts((prev) =>
            prev
              ? {
                  ...prev,
                  interactions: iRes.data.items.length,
                  generics: gRes.data.items.length,
                }
              : prev,
          );
        } else {
          const res = await apiFetch<{ success: true; data: { items: AdminUserItem[] } }>(
            '/api/v1/admin/users',
            { signal: controller.signal },
          );
          setUsers(res.data.items);
          setCounts((prev) => (prev ? { ...prev, users: res.data.items.length } : prev));
        }
      } catch (err) {
        const l = langRef.current;
        const msg =
          err instanceof DOMException && err.name === 'AbortError'
            ? l === 'bn'
              ? 'সার্ভার থেকে সাড়া পেতে বেশি সময় লাগছে। আবার চেষ্টা করুন।'
              : 'Request timed out. Please try again.'
            : err instanceof ApiError
              ? l === 'bn'
                ? err.messageBn
                : err.messageEn
              : t(l, 'errorGeneric');
        if (silent) setToast({ message: msg, tone: 'danger' });
        else setError(msg);
      } finally {
        window.clearTimeout(timer);
        if (!silent) setLoading(false);
      }
    },
    [userId, userRole, mustChangePw],
  );

  useEffect(() => {
    void loadTab(tab);
  }, [tab, loadTab]);

  // Live composition_hash preview when brand form ingredient changes
  useEffect(() => {
    if (tab !== 'brands' || !showAddForm || !bGenericId || !Number(bStrength)) {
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
  }, [tab, showAddForm, bForm, bRelease, bGenericId, bStrength, bUnit]);

  const roleLabel = (role: AdminUserItem['role']) => {
    if (role === 'ADMIN') return t(lang, 'roleAdmin');
    if (role === 'CAREGIVER') return t(lang, 'roleCaregiver');
    return t(lang, 'rolePatient');
  };

  const formLabel = (form: string) => {
    const map: Record<string, string> = {
      tablet: t(lang, 'formTablet'),
      capsule: t(lang, 'formCapsule'),
      sachet: t(lang, 'formSachet'),
      syrup: t(lang, 'formSyrup'),
      inhaler: t(lang, 'formInhaler'),
      injection: t(lang, 'formInjection'),
      drops: t(lang, 'formDrops'),
    };
    return map[form] ?? form;
  };

  const priceUnitLabel = (unit: string) => {
    const map: Record<string, string> = {
      piece: t(lang, 'unitPiece'),
      sachet: t(lang, 'unitSachet'),
      bottle: t(lang, 'unitBottle'),
      device: t(lang, 'unitDevice'),
    };
    return map[unit] ?? unit;
  };

  // ---------------- Generic handlers ----------------
  const handleAddGeneric = async (e: FormEvent) => {
    e.preventDefault();
    if (!gNameEn.trim() || !gNameBn.trim() || !gCategory.trim() || busyKey) return;
    setBusyKey('add-generic');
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
      setShowAddForm(false);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('generics', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const startEditGeneric = (g: GenericItem) => {
    if (editGenericId === g.id) {
      setEditGenericId(null);
      return;
    }
    setEditGenericId(g.id);
    setEgNameEn(g.name_en);
    setEgNameBn(g.name_bn);
    setEgCategory(g.category);
    setEgIsNti(g.is_nti);
  };

  const handleSaveGeneric = async (id: string) => {
    if (busyKey) return;
    if (!egNameEn.trim() || !egNameBn.trim() || !egCategory.trim()) {
      setToast({
        message: bn
          ? 'ইংরেজি নাম, বাংলা নাম ও ক্যাটাগরি—সবগুলো পূরণ করুন।'
          : 'English name, Bangla name, and category are all required.',
        tone: 'warn',
      });
      return;
    }
    setBusyKey(`edit-g:${id}`);
    try {
      await apiFetch(`/api/v1/admin/generics/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name_en: egNameEn.trim(),
          name_bn: egNameBn.trim(),
          category: egCategory.trim(),
          is_nti: egIsNti,
        }),
      });
      setEditGenericId(null);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('generics', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  // ---------------- Brand handlers ----------------
  const handleAddBrand = async (e: FormEvent) => {
    e.preventDefault();
    if (!bGenericId || !Number(bPrice) || !Number(bStrength) || busyKey) return;
    setBusyKey('add-brand');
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
      setShowAddForm(false);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('brands', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const startEditBrand = (b: BrandItem) => {
    if (editBrandId === b.id) {
      setEditBrandId(null);
      return;
    }
    setEditBrandId(b.id);
    setEbNameEn(b.name_en);
    setEbNameBn(b.name_bn);
    setEbCompany(b.company);
    setEbPrice(String(b.unit_price));
    setEbPillColor(b.pill_color ?? '');
    setEbPillShape(b.pill_shape ?? '');
    setEbIsActive(b.is_active);
  };

  const handleSaveBrand = async (brand: BrandItem, verifyPrice = false) => {
    if (busyKey) return;
    const nextPrice = Number(ebPrice);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setToast({
        message: bn
          ? 'সঠিক দাম দিন (০-এর চেয়ে বেশি)।'
          : 'Enter a valid price greater than 0.',
        tone: 'warn',
      });
      return;
    }
    setBusyKey(`edit-b:${brand.id}`);
    try {
      await apiFetch(`/api/v1/admin/brands/${brand.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name_en: ebNameEn.trim() || brand.name_en,
          name_bn: ebNameBn.trim() || brand.name_bn,
          company: ebCompany.trim() || brand.company,
          unit_price: nextPrice,
          pill_color: ebPillColor.trim() || null,
          pill_shape: ebPillShape.trim() || null,
          is_active: ebIsActive,
          ...(verifyPrice ? { last_verified_at: new Date().toISOString() } : {}),
        }),
      });
      setEditBrandId(null);
      setToast({
        message: verifyPrice
          ? bn
            ? 'দাম ও তথ্য যাচাইকৃত হিসেবে সংরক্ষিত হয়েছে।'
            : 'Saved and marked price as verified.'
          : t(lang, 'savedToast'),
        tone: 'safe',
      });
      void loadTab('brands', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickVerifyPrice = async (brand: BrandItem) => {
    if (busyKey) return;
    setBusyKey(`verify-b:${brand.id}`);
    try {
      await apiFetch(`/api/v1/admin/brands/${brand.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ last_verified_at: new Date().toISOString() }),
      });
      setToast({
        message: bn ? 'দাম যাচাইকৃত হিসেবে চিহ্নিত হয়েছে।' : 'Price marked as verified.',
        tone: 'safe',
      });
      void loadTab('brands', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  // ---------------- Interaction handlers ----------------
  const handleAddInteraction = async (e: FormEvent) => {
    e.preventDefault();
    if (!iGenA || !iGenB || iGenA === iGenB || busyKey) return;
    setBusyKey('add-rule');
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
      setShowAddForm(false);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('interactions', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleRuleStatus = async (rule: InteractionItem) => {
    if (busyKey) return;
    setBusyKey(`rule-status:${rule.id}`);
    const nextStatus = rule.review_status === 'draft' ? 'verified' : 'draft';
    try {
      await apiFetch(`/api/v1/admin/interactions/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ review_status: nextStatus }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('interactions', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const startEditRule = (rule: InteractionItem) => {
    if (editRuleId === rule.id) {
      setEditRuleId(null);
      return;
    }
    setEditRuleId(rule.id);
    setErSeverity(rule.severity);
    setErWarnBn(rule.warning_bn);
    setErWarnEn(rule.warning_en ?? '');
    setErRecBn(rule.recommendation_bn);
  };

  const handleSaveRule = async (id: string) => {
    if (busyKey) return;
    if (erWarnBn.trim().length < 5 || erRecBn.trim().length < 5) {
      setToast({
        message: bn
          ? 'বাংলা সতর্কবার্তা ও পরামর্শ কমপক্ষে ৫ অক্ষরের হতে হবে।'
          : 'Bangla warning and recommendation must be at least 5 characters.',
        tone: 'warn',
      });
      return;
    }
    setBusyKey(`edit-r:${id}`);
    try {
      await apiFetch(`/api/v1/admin/interactions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          severity: erSeverity,
          warning_bn: erWarnBn.trim(),
          warning_en: erWarnEn.trim() || null,
          recommendation_bn: erRecBn.trim(),
        }),
      });
      setEditRuleId(null);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('interactions', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDeleteRule = async () => {
    if (!deleteTarget || busyKey) return;
    setBusyKey(`del-rule:${deleteTarget.id}`);
    try {
      await apiFetch(`/api/v1/admin/interactions/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('interactions', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  // ---------------- User handlers ----------------
  const handleToggleUserStatus = async (u: AdminUserItem) => {
    if (busyKey) return;
    setBusyKey(`u-status:${u.id}`);
    try {
      await apiFetch(`/api/v1/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('users', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnlockUser = async (u: AdminUserItem) => {
    if (busyKey) return;
    setBusyKey(`u-unlock:${u.id}`);
    try {
      await apiFetch(`/api/v1/admin/users/${u.id}/unlock`, { method: 'PATCH' });
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('users', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || tempPassword.length < 6 || busyKey) return;
    setBusyKey(`u-reset:${resetTarget.id}`);
    try {
      await apiFetch(`/api/v1/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ temporary_password: tempPassword }),
      });
      setResetTarget(null);
      setTempPassword('');
      setShowTempPw(false);
      setToast({ message: t(lang, 'savedToast'), tone: 'safe' });
      void loadTab('users', true);
    } catch (err) {
      showActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  // ---------------- Filters & smooth paging ----------------
  const q = searchQuery.trim().toLowerCase();
  const filteredGenerics = generics.filter((g) => {
    if (genericFilter === 'nti' && !g.is_nti) return false;
    if (genericFilter === 'empty' && g.brand_ingredient_count > 0) return false;
    if (!q) return true;
    return (
      g.name_en.toLowerCase().includes(q) ||
      g.name_bn.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q)
    );
  });
  const filteredBrands = brands.filter((b) => {
    if (brandFilter === 'verified' && !b.last_verified_at) return false;
    if (brandFilter === 'draft' && (b.last_verified_at || !b.is_active)) return false;
    if (brandFilter === 'missing-pill' && (!b.is_active || (b.pill_color && b.pill_shape))) {
      return false;
    }
    if (!q) return true;
    const genericHit = (b.ingredients ?? []).some(
      (ing) => ing.name_en.toLowerCase().includes(q) || ing.name_bn.toLowerCase().includes(q),
    );
    return (
      b.name_en.toLowerCase().includes(q) ||
      b.name_bn.toLowerCase().includes(q) ||
      b.company.toLowerCase().includes(q) ||
      b.medicine_code.toLowerCase().includes(q) ||
      genericHit
    );
  });
  const filteredInteractions = interactions.filter((r) => {
    if (ruleFilter === 'draft' && (r.review_status !== 'draft' || !r.is_active)) return false;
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
    if (hideDemoUsers && u.is_test_data) return false;
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (userFilter === 'active' && !u.is_active) return false;
    if (userFilter === 'inactive' && u.is_active) return false;
    if (userFilter === 'locked' && !isLocked) return false;
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      roleLabel(u.role).toLowerCase().includes(q)
    );
  });

  const visibleGenerics = filteredGenerics.slice(0, visibleLimit);
  const visibleBrands = filteredBrands.slice(0, visibleLimit);
  const visibleInteractions = filteredInteractions.slice(0, visibleLimit);
  const visibleUsers = filteredUsers.slice(0, visibleLimit);

  const jewelTabs: Array<{
    key: TabKey;
    label: string;
    count: number | null;
    bg: string;
    Icon: typeof Pill;
  }> = [
    {
      key: 'generics',
      label: t(lang, 'tabGenerics'),
      count: counts?.generics ?? null,
      bg: 'bg-[var(--jewel-indigo)]',
      Icon: Layers,
    },
    {
      key: 'brands',
      label: t(lang, 'tabBrands'),
      count: counts?.brands ?? null,
      bg: 'bg-[var(--jewel-emerald)]',
      Icon: Pill,
    },
    {
      key: 'interactions',
      label: t(lang, 'tabInteractions'),
      count: counts?.interactions ?? null,
      bg: 'bg-[var(--jewel-amber)]',
      Icon: AlertTriangle,
    },
    {
      key: 'users',
      label: t(lang, 'tabUsers'),
      count: counts?.users ?? null,
      bg: 'bg-[var(--jewel-teal)]',
      Icon: Users,
    },
  ];

  const activePillCls = 'bg-[var(--jewel-indigo)] text-white';
  const idlePillCls = 'bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--tint-indigo)]';

  const switchTab = (next: TabKey) => {
    setTab(next);
    setSearchQuery('');
    setShowAddForm(false);
    setEditGenericId(null);
    setEditBrandId(null);
    setEditRuleId(null);
    setVisibleLimit(PAGE_STEP);
  };

  const renderShowMore = (total: number) => {
    if (total <= visibleLimit) return null;
    const remaining = total - visibleLimit;
    return (
      <div className="border-t border-[var(--border)] px-6 py-3.5 text-center">
        <button
          type="button"
          onClick={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
          className="cursor-pointer rounded-full bg-[var(--tint-indigo)] px-5 py-2 text-sm font-semibold text-[var(--primary)] transition-opacity hover:opacity-85"
        >
          {bn
            ? `আরও দেখুন (${fmtNum(remaining, bn)}টি বাকি)`
            : `Show more (${fmtNum(remaining, bn)} remaining)`}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Airy CareHub homepage & caregiver-matched hero band */}
      <section className="rounded-3xl bg-[var(--tint-indigo)] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white">
                <Shield className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="rounded-full bg-[var(--card)] px-3.5 py-1 text-sm font-semibold text-[var(--primary)]">
                {t(lang, 'navCatalog')}
              </span>
            </div>
            <div className="space-y-1">
              <h1 className="text-[26px] leading-tight font-bold text-[var(--ink)] sm:text-[32px]">
                {t(lang, 'catalogTitle')}
              </h1>
              <p className="max-w-xl text-sm text-[var(--muted)] sm:text-[15px]">
                {t(lang, 'catalogSubtitle')}
              </p>
              <p className="flex items-center gap-1.5 pt-1 text-sm font-medium text-[var(--muted)]">
                <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{t(lang, 'catalogPrivacyNote')}</span>
              </p>
            </div>
          </div>

          <Link
            href="/admin"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--card)] px-5 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--navbar)]"
          >
            <ArrowLeft className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.75} />
            <span>{t(lang, 'navAdmin')}</span>
          </Link>
        </div>

        {/* 4 clickable jewel-toned tab tiles matching caregiver KPI bar */}
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {jewelTabs.map(({ key, label, count, bg, Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => switchTab(key)}
                className={`cursor-pointer rounded-2xl px-3.5 py-3.5 text-left text-white transition-opacity duration-150 sm:px-5 sm:py-4 ${bg} ${
                  active
                    ? 'ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--tint-indigo)]'
                    : 'opacity-85 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm leading-snug font-medium text-white/85">{label}</p>
                  <Icon className="h-4 w-4 shrink-0 text-white/85" strokeWidth={1.75} />
                </div>
                <p className="mt-2 text-[28px] leading-none font-bold tabular-nums">
                  {count !== null ? fmtNum(count, bn) : '—'}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`${softCard} space-y-2 p-6`}>
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-1/2" />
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
        <div className="space-y-4">
          {showAddForm && (
            <section className={`${softCard} p-6`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-white">
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <h2 className="text-[17px] font-bold text-[var(--ink)]">
                    {t(lang, 'addGenericTitle')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label={t(lang, 'closeFormBtn')}
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--canvas)] text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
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
                  <label className="flex min-h-[48px] items-center gap-2 text-sm text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={gIsNti}
                      onChange={(e) => setGIsNti(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--primary)]"
                    />
                    <span>{t(lang, 'ntiCheckboxLabel')}</span>
                  </label>
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={busyKey === 'add-generic'}
                    className="min-h-[48px] rounded-full"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>{t(lang, 'saveBtn')}</span>
                  </Button>
                </div>
              </form>
            </section>
          )}

          <section className={softCard}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
              <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  placeholder={bn ? 'জেনেরিক খুঁজুন' : 'Search generics'}
                  aria-label={bn ? 'জেনেরিক খুঁজুন' : 'Search generics'}
                  className="min-h-[48px] w-full rounded-full border border-[var(--input-border)] bg-[var(--canvas)] py-2 pr-4 pl-10 text-base text-[var(--ink)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--primary)] sm:text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'nti', 'empty'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setGenericFilter(f);
                      setVisibleLimit(PAGE_STEP);
                    }}
                    className={`min-h-[48px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                      genericFilter === f ? activePillCls : idlePillCls
                    }`}
                  >
                    {f === 'all'
                      ? t(lang, 'allFilterLabel')
                      : f === 'nti'
                        ? 'NTI'
                        : t(lang, 'emptyGenericsFilter')}
                  </button>
                ))}
                <Button
                  variant={showAddForm ? 'secondary' : 'accent'}
                  className="min-h-[48px] rounded-full px-4 text-sm"
                  onClick={() => setShowAddForm((v) => !v)}
                >
                  {showAddForm ? (
                    <>
                      <X className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t(lang, 'closeFormBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t(lang, 'addNewBtn')}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            {filteredGenerics.length === 0 ? (
              <div className="p-5 sm:p-8">
                <EmptyState message={t(lang, 'emptyTabData')} />
              </div>
            ) : (
              <>
                <div className="divide-y divide-[var(--border)]">
                  {visibleGenerics.map((g) => {
                    const isEditing = editGenericId === g.id;
                    return (
                      <div key={g.id} className="px-6 py-4 transition-colors hover:bg-[var(--navbar)]">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                                g.is_nti ? 'bg-[var(--jewel-amber)]' : 'bg-[var(--jewel-indigo)]'
                              }`}
                            >
                              <Layers className="h-4 w-4" strokeWidth={1.75} />
                            </span>
                            <div className="min-w-0">
                              <p className="break-words text-sm font-bold text-[var(--ink)] sm:text-base">
                                {g.name_en}{' '}
                                <span className="font-medium text-[var(--muted)]">
                                  · {g.name_bn}
                                </span>
                              </p>
                              <p className="mt-0.5 text-sm text-[var(--muted)] tabular-nums">
                                {g.category} · {fmtNum(g.brand_ingredient_count, bn)}{' '}
                                {bn ? 'টি ব্র্যান্ড' : 'brands'}
                                {g.is_nti ? ` · ${t(lang, 'ntiBadge')}` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => startEditGeneric(g)}
                            className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--canvas)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--tint-indigo)]"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>{isEditing ? t(lang, 'cancelBtn') : t(lang, 'editBtn')}</span>
                          </button>
                        </div>

                        {isEditing && (
                          <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl bg-[var(--tint-indigo)]/50 p-4 md:grid-cols-4 md:items-end">
                            <Input
                              id={`eg-en-${g.id}`}
                              label={t(lang, 'nameEnLabel')}
                              value={egNameEn}
                              onChange={(e) => setEgNameEn(e.target.value)}
                            />
                            <Input
                              id={`eg-bn-${g.id}`}
                              label={t(lang, 'nameBnLabel')}
                              value={egNameBn}
                              onChange={(e) => setEgNameBn(e.target.value)}
                            />
                            <Input
                              id={`eg-cat-${g.id}`}
                              label={t(lang, 'categoryLabel')}
                              value={egCategory}
                              onChange={(e) => setEgCategory(e.target.value)}
                            />
                            <div className="flex flex-col gap-2">
                              <label className="flex min-h-[48px] items-center gap-2 text-sm text-[var(--ink)]">
                                <input
                                  type="checkbox"
                                  checked={egIsNti}
                                  onChange={(e) => setEgIsNti(e.target.checked)}
                                  className="h-4 w-4 rounded accent-[var(--primary)]"
                                />
                                <span>{t(lang, 'ntiCheckboxLabel')}</span>
                              </label>
                              <Button
                                variant="accent"
                                className="min-h-[48px] rounded-full text-sm"
                                disabled={busyKey !== null}
                                onClick={() => void handleSaveGeneric(g.id)}
                              >
                                {t(lang, 'saveBtn')}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {renderShowMore(filteredGenerics.length)}
              </>
            )}
          </section>
        </div>
      ) : tab === 'brands' ? (
        <div className="space-y-4">
          {showAddForm && (
            <section className={`${softCard} p-6`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-emerald)] text-white">
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <h2 className="text-[17px] font-bold text-[var(--ink)]">
                    {bn ? 'নতুন ব্র্যান্ড যোগ করুন' : 'Add New Brand'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label={t(lang, 'closeFormBtn')}
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--canvas)] text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
              <form
                onSubmit={handleAddBrand}
                className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
              >
                <Input
                  id="b-code"
                  label={t(lang, 'medicineCodeLabel')}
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
                    className={selectCls}
                  >
                    <option value="">{bn ? 'জেনেরিক বেছে নিন' : 'Select generic'}</option>
                    {generics.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name_en} ({g.name_bn})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-2">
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
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="b-unit" className="text-sm font-medium text-[var(--ink)]">
                      {bn ? 'একক' : 'Unit'}
                    </label>
                    <select
                      id="b-unit"
                      value={bUnit}
                      onChange={(e) => setBUnit(e.target.value as typeof bUnit)}
                      className={selectCls}
                    >
                      {['mg', 'mcg', 'g', 'IU', 'ml'].map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-2">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="b-form" className="text-sm font-medium text-[var(--ink)]">
                      {bn ? 'ধরন' : 'Form'}
                    </label>
                    <select
                      id="b-form"
                      value={bForm}
                      onChange={(e) => setBForm(e.target.value as typeof bForm)}
                      className={selectCls}
                    >
                      {['tablet', 'capsule', 'sachet', 'syrup', 'inhaler', 'injection', 'drops'].map(
                        (f) => (
                          <option key={f} value={f}>
                            {formLabel(f)}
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
                      className={selectCls}
                    >
                      {['IR', 'SR', 'XR', 'MR', 'ER', 'DR'].map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-2">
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
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="b-punit" className="text-sm font-medium text-[var(--ink)]">
                      {bn ? 'দাম একক' : 'Price unit'}
                    </label>
                    <select
                      id="b-punit"
                      value={bPriceUnit}
                      onChange={(e) => setBPriceUnit(e.target.value as typeof bPriceUnit)}
                      className={selectCls}
                    >
                      {['piece', 'sachet', 'bottle', 'device'].map((u) => (
                        <option key={u} value={u}>
                          {priceUnitLabel(u)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:col-span-2 lg:col-span-4">
                  {hashPreview ? (
                    <p className="flex min-w-0 items-center gap-1.5 text-sm text-[var(--muted)]">
                      <Hash className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                      <span className="truncate font-mono">{hashPreview}</span>
                    </p>
                  ) : (
                    <span />
                  )}
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={busyKey === 'add-brand'}
                    className="min-h-[48px] rounded-full px-5"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>{t(lang, 'saveBtn')}</span>
                  </Button>
                </div>
              </form>
            </section>
          )}

          <section className={softCard}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
              <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  placeholder={
                    bn ? 'ব্র্যান্ড বা জেনেরিক খুঁজুন' : 'Search brand or generic'
                  }
                  aria-label={bn ? 'ব্র্যান্ড খুঁজুন' : 'Search brands'}
                  className="min-h-[48px] w-full rounded-full border border-[var(--input-border)] bg-[var(--canvas)] py-2 pr-4 pl-10 text-base text-[var(--ink)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--primary)] sm:text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'verified', 'draft', 'missing-pill'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setBrandFilter(f);
                      setVisibleLimit(PAGE_STEP);
                    }}
                    className={`min-h-[48px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                      brandFilter === f ? activePillCls : idlePillCls
                    }`}
                  >
                    {f === 'all'
                      ? t(lang, 'allFilterLabel')
                      : f === 'verified'
                        ? t(lang, 'verifiedBadge')
                        : f === 'draft'
                          ? t(lang, 'draftBadge')
                          : t(lang, 'missingPillFilter')}
                  </button>
                ))}
                <Button
                  variant={showAddForm ? 'secondary' : 'accent'}
                  className="min-h-[48px] rounded-full px-4 text-sm"
                  onClick={() => setShowAddForm((v) => !v)}
                >
                  {showAddForm ? (
                    <>
                      <X className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t(lang, 'closeFormBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t(lang, 'addNewBtn')}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            {filteredBrands.length === 0 ? (
              <div className="p-5 sm:p-8">
                <EmptyState message={t(lang, 'emptyTabData')} />
              </div>
            ) : (
              <>
                <div className="divide-y divide-[var(--border)]">
                  {visibleBrands.map((b) => {
                    const isEditing = editBrandId === b.id;
                    const missingPill = !b.pill_color || !b.pill_shape;
                    return (
                      <div key={b.id} className="px-6 py-4 transition-colors hover:bg-[var(--navbar)]">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                                b.last_verified_at
                                  ? 'bg-[var(--jewel-emerald)]'
                                  : 'bg-[var(--jewel-amber)]'
                              }`}
                            >
                              <Pill className="h-4 w-4" strokeWidth={1.75} />
                            </span>
                            <div className="min-w-0">
                              <p className="break-words text-sm font-bold text-[var(--ink)] sm:text-base">
                                {b.name_en}{' '}
                                <span className="font-medium text-[var(--muted)]">
                                  · {b.name_bn}
                                </span>
                              </p>
                              <p className="mt-0.5 text-sm text-[var(--muted)] tabular-nums">
                                {b.company} · {formLabel(b.dosage_form)} · {b.release_type}
                                {b.active_schedule_count > 0
                                  ? ` · ${t(lang, 'activeInUseBadge')} (${fmtNum(b.active_schedule_count, bn)})`
                                  : ''}
                                {missingPill ? ` · ${t(lang, 'missingPillFilter')}` : ''}
                                {!b.is_active ? ` · ${t(lang, 'inactiveBadge')}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <div className="text-right tabular-nums">
                              <p className="text-sm font-bold text-[var(--ink)]">
                                {fmtBdt(b.unit_price, bn)}{' '}
                                <span className="text-sm font-normal text-[var(--muted)]">
                                  / {priceUnitLabel(b.price_unit)}
                                </span>
                              </p>
                              <p className="flex items-center justify-end gap-1.5 text-sm text-[var(--muted)]">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    b.last_verified_at ? 'bg-[var(--safe)]' : 'bg-[var(--warn)]'
                                  }`}
                                />
                                <span>
                                  {b.last_verified_at
                                    ? t(lang, 'verifiedBadge')
                                    : t(lang, 'draftBadge')}
                                </span>
                              </p>
                            </div>

                            {b.is_active && !b.last_verified_at && !isEditing && (
                              <Button
                                variant="secondary"
                                className="min-h-[48px] rounded-full px-4 text-sm"
                                disabled={busyKey !== null}
                                onClick={() => void handleQuickVerifyPrice(b)}
                              >
                                {bn ? 'যাচাই' : 'Verify'}
                              </Button>
                            )}

                            <button
                              type="button"
                              onClick={() => startEditBrand(b)}
                              className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--canvas)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--tint-indigo)]"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>{isEditing ? t(lang, 'cancelBtn') : t(lang, 'editBtn')}</span>
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="mt-4 space-y-3 rounded-2xl bg-[var(--tint-emerald)]/55 p-4">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              <Input
                                id={`eb-en-${b.id}`}
                                label={t(lang, 'nameEnLabel')}
                                value={ebNameEn}
                                onChange={(e) => setEbNameEn(e.target.value)}
                              />
                              <Input
                                id={`eb-bn-${b.id}`}
                                label={t(lang, 'nameBnLabel')}
                                value={ebNameBn}
                                onChange={(e) => setEbNameBn(e.target.value)}
                              />
                              <Input
                                id={`eb-co-${b.id}`}
                                label={t(lang, 'companyLabel')}
                                value={ebCompany}
                                onChange={(e) => setEbCompany(e.target.value)}
                              />
                              <Input
                                id={`eb-price-${b.id}`}
                                type="number"
                                step="0.01"
                                min="0.01"
                                label={t(lang, 'priceLabel')}
                                value={ebPrice}
                                onChange={(e) => setEbPrice(e.target.value)}
                              />
                              <Input
                                id={`eb-color-${b.id}`}
                                label={t(lang, 'pillColorLabel')}
                                value={ebPillColor}
                                onChange={(e) => setEbPillColor(e.target.value)}
                              />
                              <Input
                                id={`eb-shape-${b.id}`}
                                label={t(lang, 'pillShapeLabel')}
                                value={ebPillShape}
                                onChange={(e) => setEbPillShape(e.target.value)}
                              />
                              <label className="flex min-h-[48px] items-center gap-2 self-end text-sm text-[var(--ink)]">
                                <input
                                  type="checkbox"
                                  checked={ebIsActive}
                                  onChange={(e) => setEbIsActive(e.target.checked)}
                                  className="h-4 w-4 rounded accent-[var(--primary)]"
                                />
                                <span>{t(lang, 'activeBadge')}</span>
                              </label>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <p className="font-mono text-sm text-[var(--muted)]">
                                {b.medicine_code}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  variant="secondary"
                                  className="min-h-[48px] rounded-full px-4 text-sm"
                                  disabled={busyKey !== null}
                                  onClick={() => void handleSaveBrand(b, false)}
                                >
                                  {t(lang, 'saveBtn')}
                                </Button>
                                <Button
                                  variant="accent"
                                  className="min-h-[48px] rounded-full px-4 text-sm"
                                  disabled={busyKey !== null}
                                  onClick={() => void handleSaveBrand(b, true)}
                                >
                                  {bn ? 'সংরক্ষণ ও যাচাই' : 'Save & Verify'}
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {renderShowMore(filteredBrands.length)}
              </>
            )}
          </section>

          <Disclaimer variant="price" />
        </div>
      ) : tab === 'interactions' ? (
        <div className="space-y-4">
          {showAddForm && (
            <section className={`${softCard} p-6`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-amber)] text-white">
                    <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <h2 className="text-[17px] font-bold text-[var(--ink)]">
                    {bn ? 'নতুন ইন্টারঅ্যাকশন রুল যোগ করুন' : 'Create Interaction Rule'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label={t(lang, 'closeFormBtn')}
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--canvas)] text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
              <form onSubmit={handleAddInteraction} className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="i-gen-a" className="text-sm font-medium text-[var(--ink)]">
                    {bn ? 'জেনেরিক ১' : 'Generic A'}
                  </label>
                  <select
                    id="i-gen-a"
                    value={iGenA}
                    onChange={(e) => setIGenA(e.target.value)}
                    required
                    className={selectCls}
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
                    {bn ? 'জেনেরিক ২' : 'Generic B'}
                  </label>
                  <select
                    id="i-gen-b"
                    value={iGenB}
                    onChange={(e) => setIGenB(e.target.value)}
                    required
                    className={selectCls}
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
                    className={selectCls}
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
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 md:col-span-3">
                  <Disclaimer variant="card" />
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={busyKey === 'add-rule' || !iGenA || iGenA === iGenB}
                    className="min-h-[48px] rounded-full px-5"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>{t(lang, 'saveBtn')}</span>
                  </Button>
                </div>
              </form>
            </section>
          )}

          <section className={softCard}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
              <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  placeholder={bn ? 'জেনেরিক বা সতর্কবার্তা খুঁজুন' : 'Search interactions'}
                  aria-label={bn ? 'ইন্টারঅ্যাকশন খুঁজুন' : 'Search interactions'}
                  className="min-h-[48px] w-full rounded-full border border-[var(--input-border)] bg-[var(--canvas)] py-2 pr-4 pl-10 text-base text-[var(--ink)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--primary)] sm:text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'draft', 'verified', 'RED', 'YELLOW'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setRuleFilter(f);
                      setVisibleLimit(PAGE_STEP);
                    }}
                    className={`min-h-[48px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                      ruleFilter === f ? activePillCls : idlePillCls
                    }`}
                  >
                    {f === 'all'
                      ? t(lang, 'allFilterLabel')
                      : f === 'draft'
                        ? t(lang, 'draftBadge')
                        : f === 'verified'
                          ? t(lang, 'verifiedBadge')
                          : f === 'RED'
                            ? t(lang, 'severityRed')
                            : t(lang, 'severityYellow')}
                  </button>
                ))}
                <Button
                  variant={showAddForm ? 'secondary' : 'accent'}
                  className="min-h-[48px] rounded-full px-4 text-sm"
                  onClick={() => setShowAddForm((v) => !v)}
                >
                  {showAddForm ? (
                    <>
                      <X className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t(lang, 'closeFormBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t(lang, 'addNewBtn')}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            {filteredInteractions.length === 0 ? (
              <div className="p-5 sm:p-8">
                <EmptyState message={t(lang, 'emptyTabData')} />
              </div>
            ) : (
              <>
                <div className="divide-y divide-[var(--border)]">
                  {visibleInteractions.map((r) => {
                    const isEditing = editRuleId === r.id;
                    return (
                      <div
                        key={r.id}
                        className="space-y-2.5 px-6 py-4 transition-colors hover:bg-[var(--navbar)]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
                                r.severity === 'RED'
                                  ? 'bg-[var(--jewel-rose)]'
                                  : 'bg-[var(--jewel-amber)]'
                              }`}
                            >
                              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
                            </span>
                            <div className="min-w-0">
                              <p className="break-words text-sm font-bold text-[var(--ink)] sm:text-base">
                                {r.generic_a.name_en} + {r.generic_b.name_en}
                              </p>
                              <p className="mt-0.5 text-sm text-[var(--muted)]">
                                {r.severity === 'RED'
                                  ? t(lang, 'severityRed')
                                  : t(lang, 'severityYellow')}{' '}
                                ·{' '}
                                {r.review_status === 'verified'
                                  ? t(lang, 'verifiedBadge')
                                  : t(lang, 'draftBadge')}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEditRule(r)}
                              className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full bg-[var(--canvas)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--tint-indigo)]"
                            >
                              <Pencil className="h-4 w-4" strokeWidth={1.75} />
                              <span>{isEditing ? t(lang, 'cancelBtn') : t(lang, 'editBtn')}</span>
                            </button>
                            <Button
                              variant="secondary"
                              className="min-h-[48px] rounded-full px-4 text-sm"
                              disabled={busyKey !== null}
                              onClick={() => void handleToggleRuleStatus(r)}
                            >
                              {r.review_status === 'draft'
                                ? t(lang, 'verifyRuleBtn')
                                : t(lang, 'moveToDraftBtn')}
                            </Button>
                            <Button
                              variant="danger"
                              className="min-h-[48px] rounded-full px-4 text-sm"
                              disabled={busyKey !== null}
                              onClick={() => setDeleteTarget(r)}
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>{t(lang, 'deleteBtn')}</span>
                            </Button>
                          </div>
                        </div>

                        <p className="text-sm leading-relaxed text-[var(--ink)] sm:pl-12">
                          {bn ? r.warning_bn : r.warning_en || r.warning_bn}
                        </p>

                        {isEditing && (
                          <div className="mt-3 space-y-3 rounded-2xl bg-[var(--tint-amber)]/55 p-4">
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                              <div className="flex flex-col gap-1.5">
                                <label
                                  htmlFor={`er-sev-${r.id}`}
                                  className="text-sm font-medium text-[var(--ink)]"
                                >
                                  {bn ? 'ঝুঁকির মাত্রা' : 'Severity'}
                                </label>
                                <select
                                  id={`er-sev-${r.id}`}
                                  value={erSeverity}
                                  onChange={(e) =>
                                    setErSeverity(e.target.value as 'YELLOW' | 'RED')
                                  }
                                  className={selectCls}
                                >
                                  <option value="YELLOW">{t(lang, 'severityYellow')}</option>
                                  <option value="RED">{t(lang, 'severityRed')}</option>
                                </select>
                              </div>
                              <Input
                                id={`er-w-en-${r.id}`}
                                label={
                                  bn ? 'সতর্কবার্তা (English, ঐচ্ছিক)' : 'Warning (English, optional)'
                                }
                                value={erWarnEn}
                                onChange={(e) => setErWarnEn(e.target.value)}
                              />
                              <Input
                                id={`er-w-bn-${r.id}`}
                                label={bn ? 'সতর্কবার্তা (বাংলা)' : 'Warning (Bangla)'}
                                value={erWarnBn}
                                onChange={(e) => setErWarnBn(e.target.value)}
                              />
                              <Input
                                id={`er-rec-${r.id}`}
                                label={bn ? 'পরামর্শ (বাংলা)' : 'Recommendation (Bangla)'}
                                value={erRecBn}
                                onChange={(e) => setErRecBn(e.target.value)}
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="secondary"
                                className="min-h-[48px] rounded-full px-4 text-sm"
                                onClick={() => setEditRuleId(null)}
                              >
                                {t(lang, 'cancelBtn')}
                              </Button>
                              <Button
                                variant="accent"
                                className="min-h-[48px] rounded-full px-4 text-sm"
                                disabled={busyKey !== null}
                                onClick={() => void handleSaveRule(r.id)}
                              >
                                {t(lang, 'saveBtn')}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {renderShowMore(filteredInteractions.length)}
              </>
            )}
          </section>
        </div>
      ) : (
        <section className={softCard}>
          <div className="space-y-3 border-b border-[var(--border)] px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  placeholder={bn ? 'নাম বা ফোন নম্বর খুঁজুন' : 'Search users'}
                  aria-label={bn ? 'ব্যবহারকারী খুঁজুন' : 'Search users'}
                  className="min-h-[48px] w-full rounded-full border border-[var(--input-border)] bg-[var(--canvas)] py-2 pr-4 pl-10 text-base text-[var(--ink)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--primary)] sm:text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {(['all', 'active', 'inactive', 'locked'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setUserFilter(f);
                      setVisibleLimit(PAGE_STEP);
                    }}
                    className={`min-h-[48px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                      userFilter === f ? activePillCls : idlePillCls
                    }`}
                  >
                    {f === 'all'
                      ? t(lang, 'allFilterLabel')
                      : f === 'active'
                        ? t(lang, 'activeBadge')
                        : f === 'inactive'
                          ? t(lang, 'inactiveBadge')
                          : t(lang, 'lockedBadge')}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(['all', 'PATIENT', 'CAREGIVER', 'ADMIN'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRoleFilter(r);
                      setVisibleLimit(PAGE_STEP);
                    }}
                    className={`min-h-[48px] cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                      roleFilter === r
                        ? 'bg-[var(--jewel-teal)] text-white'
                        : 'bg-[var(--navbar)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {r === 'all' ? (bn ? 'সব রোল' : 'All roles') : roleLabel(r)}
                  </button>
                ))}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[var(--muted)]">
                <input
                  type="checkbox"
                  checked={hideDemoUsers}
                  onChange={(e) => {
                    setHideDemoUsers(e.target.checked);
                    setVisibleLimit(PAGE_STEP);
                  }}
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                <span>{bn ? 'ডেমো লুকান' : 'Hide demo'}</span>
              </label>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="p-5 sm:p-8">
              <EmptyState message={t(lang, 'emptyTabData')} />
            </div>
          ) : (
            <>
              <div className="divide-y divide-[var(--border)]">
                {visibleUsers.map((u) => {
                  const isLocked = u.locked_until !== null && new Date(u.locked_until) > new Date();
                  const avatarBg =
                    u.role === 'ADMIN'
                      ? 'bg-[var(--jewel-indigo)]'
                      : u.role === 'CAREGIVER'
                        ? 'bg-[var(--jewel-teal)]'
                        : 'bg-[var(--jewel-emerald)]';
                  return (
                    <div
                      key={u.id}
                      className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-[var(--navbar)] lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white ${avatarBg}`}
                        >
                          {(u.name.trim()[0] ?? '?').toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--ink)]">
                            <span className="break-words">{u.name}</span>
                            {u.id === userId && (
                              <span className="rounded-full bg-[var(--tint-emerald)] px-2.5 py-0.5 text-sm font-semibold text-[var(--safe)]">
                                {bn ? 'নিজ' : 'You'}
                              </span>
                            )}
                            {u.is_test_data && (
                              <span className="rounded-full bg-[var(--tint-indigo)] px-2.5 py-0.5 text-sm font-semibold text-[var(--primary)]">
                                {t(lang, 'demoBadge')}
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-[var(--muted)] tabular-nums">
                            <span>{u.phone}</span>
                            <span>·</span>
                            <span>{roleLabel(u.role)}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  isLocked
                                    ? 'bg-[var(--warn)]'
                                    : u.is_active
                                      ? 'bg-[var(--safe)]'
                                      : 'bg-[var(--danger)]'
                                }`}
                              />
                              <span>
                                {isLocked
                                  ? t(lang, 'lockedBadge')
                                  : u.is_active
                                    ? t(lang, 'activeBadge')
                                    : t(lang, 'inactiveBadge')}
                              </span>
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          className="min-h-[48px] rounded-full px-4 text-sm"
                          disabled={busyKey !== null || (u.id === userId && u.is_active)}
                          onClick={() => {
                            if (u.is_active) setDeactivateTarget(u);
                            else void handleToggleUserStatus(u);
                          }}
                        >
                          {u.is_active ? t(lang, 'deactivateBtn') : t(lang, 'activateBtn')}
                        </Button>
                        {isLocked && (
                          <Button
                            variant="secondary"
                            className="min-h-[48px] rounded-full px-4 text-sm"
                            disabled={busyKey !== null}
                            onClick={() => void handleUnlockUser(u)}
                          >
                            <Unlock className="h-4 w-4" strokeWidth={1.75} />
                            <span>{t(lang, 'unlockBtn')}</span>
                          </Button>
                        )}
                        <Button
                          variant="accent"
                          className="min-h-[48px] rounded-full px-4 text-sm"
                          disabled={busyKey !== null}
                          onClick={() => {
                            setResetTarget(u);
                            setTempPassword('');
                            setShowTempPw(false);
                          }}
                        >
                          <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>{t(lang, 'resetPwBtn')}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {renderShowMore(filteredUsers.length)}
            </>
          )}
        </section>
      )}

      {/* Delete Rule Confirmation Modal */}
      {deleteTarget && (
        <Modal
          open={Boolean(deleteTarget)}
          title={t(lang, 'confirmDeleteTitle')}
          onClose={() => setDeleteTarget(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted)]">
              <strong className="font-semibold text-[var(--ink)]">
                {deleteTarget.generic_a.name_en} + {deleteTarget.generic_b.name_en}
              </strong>{' '}
              — {t(lang, 'confirmDeleteBody')}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                className="min-h-[48px] rounded-full px-4"
                onClick={() => setDeleteTarget(null)}
              >
                {t(lang, 'cancelBtn')}
              </Button>
              <Button
                variant="danger"
                className="min-h-[48px] rounded-full px-4"
                disabled={busyKey !== null}
                onClick={() => void handleConfirmDeleteRule()}
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                <span>{t(lang, 'deleteBtn')}</span>
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Deactivate User Confirmation Modal */}
      {deactivateTarget && (
        <Modal
          open={Boolean(deactivateTarget)}
          title={bn ? 'ইউজার নিষ্ক্রিয় করবেন?' : 'Deactivate user?'}
          onClose={() => setDeactivateTarget(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted)]">
              <strong className="font-semibold text-[var(--ink)]">{deactivateTarget.name}</strong>{' '}
              ({deactivateTarget.phone}) —{' '}
              {bn
                ? 'এই অ্যাকাউন্টটি নিষ্ক্রিয় করলে তিনি আর লগইন করতে পারবেন না।'
                : 'This user will be signed out and unable to log in until reactivated.'}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                className="min-h-[48px] rounded-full px-4"
                onClick={() => setDeactivateTarget(null)}
              >
                {t(lang, 'cancelBtn')}
              </Button>
              <Button
                variant="danger"
                className="min-h-[48px] rounded-full px-4"
                disabled={busyKey !== null}
                onClick={() => {
                  const target = deactivateTarget;
                  setDeactivateTarget(null);
                  void handleToggleUserStatus(target);
                }}
              >
                {t(lang, 'deactivateBtn')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Password Reset Modal with Show/Hide toggle */}
      {resetTarget && (
        <Modal
          open={Boolean(resetTarget)}
          title={`${t(lang, 'resetPwBtn')}: ${resetTarget.name}`}
          onClose={() => {
            setResetTarget(null);
            setShowTempPw(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleResetPassword();
            }}
            className="space-y-4"
          >
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  id="temp-pw-input"
                  type={showTempPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={6}
                  required
                  label={t(lang, 'tempPwLabel')}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowTempPw((v) => !v)}
                aria-pressed={showTempPw}
                className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--input-border)] bg-[var(--navbar)] px-4 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--tint-indigo)]"
              >
                {showTempPw ? t(lang, 'hidePw') : t(lang, 'showPw')}
              </button>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                className="min-h-[48px] rounded-full px-4"
                onClick={() => {
                  setResetTarget(null);
                  setShowTempPw(false);
                }}
              >
                {t(lang, 'cancelBtn')}
              </Button>
              <Button
                type="submit"
                variant="danger"
                className="min-h-[48px] rounded-full px-4"
                disabled={busyKey !== null || tempPassword.length < 6}
              >
                {t(lang, 'confirmResetBtn')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {toast && (
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto max-w-md lg:bottom-6 lg:left-auto">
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
