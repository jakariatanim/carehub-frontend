'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Pencil, Shield, UserPlus } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch, ApiError } from '@/lib/api';

export type AdminPermission =
  | 'catalog_view'
  | 'catalog_edit'
  | 'interactions_manage'
  | 'users_view'
  | 'users_manage'
  | 'audit_view'
  | 'team_manage';

export type AdminSubRole =
  | 'SUPER_ADMIN'
  | 'CATALOG_MANAGER'
  | 'MODERATOR'
  | 'SUPPORT_AGENT'
  | 'CUSTOM';

interface AdminMember {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  isActive: boolean;
  adminSubRole: AdminSubRole | null;
  adminPermissions: AdminPermission[];
  mustChangePassword: boolean;
  createdAt: string;
}

const ALL_PERMISSIONS: Array<{
  key: AdminPermission;
  labelBn: string;
  labelEn: string;
  descBn: string;
  descEn: string;
}> = [
  {
    key: 'catalog_view',
    labelBn: 'ক্যাটালগ দেখা',
    labelEn: 'View Catalog',
    descBn: 'জেনেরিক ও ব্র্যান্ড তালিকা দেখতে পারবে',
    descEn: 'View generics and brands lists',
  },
  {
    key: 'catalog_edit',
    labelBn: 'ক্যাটালগ যোগ ও এডিট',
    labelEn: 'Edit Catalog',
    descBn: 'নতুন ওষুধ যোগ, দাম এডিট ও যাচাই করতে পারবে',
    descEn: 'Add, edit, and verify medicines',
  },
  {
    key: 'interactions_manage',
    labelBn: 'ইন্টারঅ্যাকশন রুল পরিচালনা',
    labelEn: 'Manage Interaction Rules',
    descBn: 'ড্রাগ ইন্টারঅ্যাকশন রুল তৈরি, এডিট ও যাচাই করতে পারবে',
    descEn: 'Create, edit, verify, and delete interaction rules',
  },
  {
    key: 'users_view',
    labelBn: 'ইউজার তালিকা দেখা',
    labelEn: 'View Users',
    descBn: 'রোগী ও কেয়ারগিভারদের তালিকা দেখতে পারবে',
    descEn: 'View patient and caregiver accounts',
  },
  {
    key: 'users_manage',
    labelBn: 'ইউজার সাপোর্ট',
    labelEn: 'Manage Users',
    descBn: 'অ্যাকাউন্ট আনলক, নিষ্ক্রিয় ও পাসওয়ার্ড রিসেট করতে পারবে',
    descEn: 'Unlock, deactivate, and reset user passwords',
  },
  {
    key: 'audit_view',
    labelBn: 'অডিট লগ দেখা',
    labelEn: 'View Audit Logs',
    descBn: 'কে কখন কী পরিবর্তন করেছে তা দেখতে পারবে',
    descEn: 'View system change audit logs',
  },
  {
    key: 'team_manage',
    labelBn: 'টিম ও এক্সেস নিয়ন্ত্রণ',
    labelEn: 'Manage Admin Team',
    descBn: 'নতুন অ্যাডমিন/মডারেটর যোগ ও এক্সেস বদলাতে পারবে',
    descEn: 'Add moderators and edit admin permissions',
  },
];

const ROLE_PRESETS: Array<{
  key: Exclude<AdminSubRole, 'CUSTOM'>;
  labelBn: string;
  labelEn: string;
  badgeCls: string;
  permissions: AdminPermission[];
}> = [
  {
    key: 'SUPER_ADMIN',
    labelBn: 'সুপার অ্যাডমিন (ওনার)',
    labelEn: 'Super Admin',
    badgeCls: 'bg-[var(--tint-indigo)] text-[var(--primary)]',
    permissions: [
      'catalog_view',
      'catalog_edit',
      'interactions_manage',
      'users_view',
      'users_manage',
      'audit_view',
      'team_manage',
    ],
  },
  {
    key: 'CATALOG_MANAGER',
    labelBn: 'ক্যাটালগ ম্যানেজার',
    labelEn: 'Catalog Manager',
    badgeCls: 'bg-[var(--tint-emerald)] text-[var(--safe)]',
    permissions: ['catalog_view', 'catalog_edit'],
  },
  {
    key: 'MODERATOR',
    labelBn: 'মডারেটর / রিভিউয়ার',
    labelEn: 'Moderator',
    badgeCls: 'bg-[var(--tint-amber)] text-[var(--warn)]',
    permissions: ['catalog_view', 'interactions_manage', 'audit_view'],
  },
  {
    key: 'SUPPORT_AGENT',
    labelBn: 'সাপোর্ট এজেন্ট',
    labelEn: 'Support Agent',
    badgeCls: 'bg-[var(--navbar)] text-[var(--ink)]',
    permissions: ['users_view', 'users_manage'],
  },
];

function getRoleMeta(subRole: AdminSubRole | null | undefined, bn: boolean) {
  const effective = subRole ?? 'SUPER_ADMIN';
  const found = ROLE_PRESETS.find((r) => r.key === effective);
  if (found) {
    return { label: bn ? found.labelBn : found.labelEn, badgeCls: found.badgeCls };
  }
  return {
    label: bn ? 'কাস্টম রোল' : 'Custom Role',
    badgeCls: 'bg-[var(--navbar)] text-[var(--muted)]',
  };
}

function getEffectivePermissions(member: AdminMember): AdminPermission[] {
  if (!member.adminSubRole || member.adminSubRole === 'SUPER_ADMIN') {
    if (member.adminPermissions.length === 0) {
      return ALL_PERMISSIONS.map((p) => p.key);
    }
  }
  return member.adminPermissions;
}

export function AdminTeamSection({
  currentUserId,
  bn,
  onToast,
}: {
  currentUserId: string;
  bn: boolean;
  onToast: (t: { tone: 'safe' | 'warn' | 'danger'; message: string }) => void;
}) {
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  // Add modal
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [newRole, setNewRole] = useState<AdminSubRole>('MODERATOR');
  const [newPerms, setNewPerms] = useState<AdminPermission[]>(
    ROLE_PRESETS.find((r) => r.key === 'MODERATOR')!.permissions,
  );
  const [submitting, setSubmitting] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState<AdminMember | null>(null);
  const [editRole, setEditRole] = useState<AdminSubRole>('MODERATOR');
  const [editPerms, setEditPerms] = useState<AdminPermission[]>([]);
  const [editActive, setEditActive] = useState(true);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ success: true; data: { members: AdminMember[] } }>(
        '/api/v1/settings/admin-team',
      );
      setMembers(res.data.members);
      setForbidden(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setForbidden(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  if (forbidden) return null;

  const applyPreset = (
    presetKey: Exclude<AdminSubRole, 'CUSTOM'>,
    setRole: (r: AdminSubRole) => void,
    setPerms: (p: AdminPermission[]) => void,
  ) => {
    const found = ROLE_PRESETS.find((r) => r.key === presetKey);
    if (!found) return;
    setRole(presetKey);
    setPerms([...found.permissions]);
  };

  const togglePerm = (
    perm: AdminPermission,
    current: AdminPermission[],
    setPerms: (p: AdminPermission[]) => void,
    setRole: (r: AdminSubRole) => void,
  ) => {
    const next = current.includes(perm)
      ? current.filter((p) => p !== perm)
      : [...current, perm];
    setPerms(next);
    const exactPreset = ROLE_PRESETS.find(
      (r) =>
        r.permissions.length === next.length &&
        r.permissions.every((rp) => next.includes(rp)),
    );
    setRole(exactPreset ? exactPreset.key : 'CUSTOM');
  };

  const openAddModal = () => {
    setNewName('');
    setNewPhone('');
    setNewEmail('');
    setNewPassword('');
    setShowNewPw(false);
    applyPreset('MODERATOR', setNewRole, setNewPerms);
    setAddOpen(true);
  };

  const openEditModal = (member: AdminMember) => {
    setEditTarget(member);
    setEditRole(member.adminSubRole ?? 'SUPER_ADMIN');
    setEditPerms(getEffectivePermissions(member));
    setEditActive(member.isActive);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (newPerms.length === 0) {
      onToast({
        tone: 'danger',
        message: bn ? 'কমপক্ষে ১টি এক্সেস টিক দিন।' : 'Select at least 1 permission.',
      });
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/settings/admin-team', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          phone: newPhone.trim(),
          email: newEmail.trim(),
          password: newPassword,
          adminSubRole: newRole,
          adminPermissions: newPerms,
        }),
      });
      setAddOpen(false);
      onToast({
        tone: 'safe',
        message: bn
          ? 'নতুন অ্যাডমিন/মডারেটর সফলভাবে যোগ হয়েছে!'
          : 'Admin/moderator added successfully!',
      });
      await loadTeam();
    } catch (err) {
      onToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'যোগ করা যায়নি।'
              : 'Could not add team member.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (editPerms.length === 0) {
      onToast({
        tone: 'danger',
        message: bn ? 'কমপক্ষে ১টি এক্সেস টিক দিন।' : 'Select at least 1 permission.',
      });
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/v1/settings/admin-team/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          adminSubRole: editRole,
          adminPermissions: editPerms,
          isActive: editActive,
        }),
      });
      setEditTarget(null);
      onToast({
        tone: 'safe',
        message: bn ? 'এক্সেস সফলভাবে আপডেট হয়েছে!' : 'Permissions updated successfully!',
      });
      await loadTeam();
    } catch (err) {
      onToast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? bn
              ? err.messageBn
              : err.messageEn
            : bn
              ? 'আপডেট করা যায়নি।'
              : 'Could not update member.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const renderPermissionPicker = (
    selectedRole: AdminSubRole,
    selectedPerms: AdminPermission[],
    setRole: (r: AdminSubRole) => void,
    setPerms: (p: AdminPermission[]) => void,
    disableSelfTeamManage = false,
  ) => (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {bn ? 'রোল নির্বাচন করুন (ডিফল্ট এক্সেস)' : 'Choose a role preset'}
        </p>
        <div className="flex flex-wrap gap-2">
          {ROLE_PRESETS.map((preset) => {
            const active = selectedRole === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.key, setRole, setPerms)}
                className={`min-h-[42px] cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-accent)]'
                    : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--primary)]'
                }`}
              >
                {bn ? preset.labelBn : preset.labelEn}
              </button>
            );
          })}
          {selectedRole === 'CUSTOM' && (
            <span className="inline-flex min-h-[42px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--navbar)] px-4 text-sm font-semibold text-[var(--muted)]">
              {bn ? 'কাস্টম রোল' : 'Custom'}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {bn ? 'কোন কোন এক্সেস পাবে (টিক দিন)' : 'Permissions (check to allow)'}
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ALL_PERMISSIONS.map((perm) => {
            const checked = selectedPerms.includes(perm.key);
            const locked = disableSelfTeamManage && perm.key === 'team_manage';
            return (
              <button
                key={perm.key}
                type="button"
                disabled={locked}
                onClick={() => togglePerm(perm.key, selectedPerms, setPerms, setRole)}
                className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  checked
                    ? 'border-[var(--primary)] bg-[var(--tint-indigo)]'
                    : 'border-[var(--border)] bg-[var(--card)] hover:bg-[var(--navbar)]'
                }`}
              >
                <span
                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    checked
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border-strong)] bg-[var(--card)]'
                  }`}
                >
                  {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-[var(--ink)]">
                    {bn ? perm.labelBn : perm.labelEn}
                  </span>
                  <span className="block text-xs text-[var(--muted)]">
                    {bn ? perm.descBn : perm.descEn}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--jewel-indigo)] text-[var(--on-accent)]">
              <Shield className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[var(--ink)]">
                {bn ? 'অ্যাডমিন টিম ও এক্সেস নিয়ন্ত্রণ' : 'Admin Team & Access Control'}
              </h2>
              <p className="text-sm text-[var(--muted)]">
                {bn
                  ? 'নতুন মডারেটর, ক্যাটালগ ম্যানেজার বা সাপোর্ট এজেন্ট যোগ করুন এবং কার কতটুকু এক্সেস থাকবে তা নিয়ন্ত্রণ করুন।'
                  : 'Add moderators, catalog managers, or support agents and control their exact permissions.'}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="accent"
            className="min-h-[48px] rounded-full px-5"
            onClick={openAddModal}
          >
            <UserPlus className="h-4 w-4" strokeWidth={2} />
            <span>{bn ? 'নতুন সদস্য যোগ করুন' : 'Add Admin Member'}</span>
          </Button>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)]">
            {members.map((member) => {
              const roleMeta = getRoleMeta(member.adminSubRole, bn);
              const perms = getEffectivePermissions(member);
              const isSelf = member.id === currentUserId;
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-[var(--ink)]">{member.name}</p>
                      {isSelf && (
                        <span className="rounded-full bg-[var(--tint-emerald)] px-2.5 py-0.5 text-xs font-semibold text-[var(--safe)]">
                          {bn ? 'নিজ' : 'You'}
                        </span>
                      )}
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeCls}`}>
                        {roleMeta.label}
                      </span>
                      {!member.isActive && (
                        <span className="rounded-full bg-[var(--tint-rose)] px-2.5 py-0.5 text-xs font-semibold text-[var(--danger)]">
                          {bn ? 'নিষ্ক্রিয়' : 'Inactive'}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[var(--muted)]">
                      {member.email || (bn ? 'ইমেইল নেই' : 'No email')} · {member.phone} ·{' '}
                      {bn ? `${perms.length}টি এক্সেস` : `${perms.length} permissions`}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-[42px] rounded-full px-4 text-sm"
                    onClick={() => openEditModal(member)}
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{bn ? 'এক্সেস এডিট' : 'Edit Access'}</span>
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Add Admin / Moderator Modal */}
      <Modal
        open={addOpen}
        title={bn ? 'নতুন অ্যাডমিন / মডারেটর যোগ করুন' : 'Add Admin / Moderator'}
        onClose={() => setAddOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              id="admin-new-name"
              label={bn ? 'নাম *' : 'Name *'}
              placeholder={bn ? 'যেমন: রাকিব হাসান' : 'e.g. Rakib Hasan'}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <Input
              id="admin-new-phone"
              label={bn ? 'ফোন নম্বর *' : 'Phone *'}
              placeholder="017XXXXXXXX"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              required
            />
            <Input
              id="admin-new-email"
              type="email"
              label={bn ? 'ইমেইল *' : 'Email *'}
              placeholder="moderator@carehub.com"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-new-pw" className="text-sm font-medium text-[var(--ink)]">
                {bn ? 'অস্থায়ী পাসওয়ার্ড *' : 'Temporary Password *'}
              </label>
              <div className="flex gap-2">
                <input
                  id="admin-new-pw"
                  type={showNewPw ? 'text' : 'password'}
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="min-h-[48px] min-w-0 flex-1 rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 text-base text-[var(--ink)]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--canvas)] px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]"
                >
                  {showNewPw ? (bn ? 'লুকান' : 'Hide') : bn ? 'দেখুন' : 'Show'}
                </button>
              </div>
            </div>
          </div>

          {renderPermissionPicker(newRole, newPerms, setNewRole, setNewPerms)}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full px-5"
              onClick={() => setAddOpen(false)}
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className="rounded-full px-6"
              disabled={submitting}
            >
              {submitting ? (bn ? 'যোগ হচ্ছে...' : 'Adding...') : bn ? 'যোগ করুন' : 'Create Member'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Permissions Modal */}
      <Modal
        open={Boolean(editTarget)}
        title={
          editTarget
            ? bn
              ? `${editTarget.name} — এক্সেস নিয়ন্ত্রণ`
              : `${editTarget.name} — Edit Access`
            : ''
        }
        onClose={() => setEditTarget(null)}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          {renderPermissionPicker(
            editRole,
            editPerms,
            setEditRole,
            setEditPerms,
            editTarget?.id === currentUserId,
          )}

          {editTarget?.id !== currentUserId && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--navbar)] px-4 py-3 text-sm font-semibold text-[var(--ink)]">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span>
                {bn ? 'অ্যাকাউন্ট সক্রিয় রাখুন (বন্ধ করলে লগআউট হয়ে যাবে)' : 'Account active'}
              </span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="rounded-full px-5"
              onClick={() => setEditTarget(null)}
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className="rounded-full px-6"
              disabled={submitting}
            >
              {submitting ? (bn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : bn ? 'সংরক্ষণ করুন' : 'Save Access'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
