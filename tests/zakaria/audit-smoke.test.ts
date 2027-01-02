import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('CareHub audit smoke invariants', () => {
  it('AppShell includes desktop navigation and role-based mobile bottom nav with Profile', () => {
    const shell = read('src/components/ui/app-shell.tsx');
    expect(shell).toContain('Primary Navigation');
    expect(shell).toContain('Bottom Navigation');
    expect(shell).toContain('/#features');
    expect(shell).toContain('/faq');
    expect(shell).toContain('/settings');
    expect(shell).toContain('/patient/prescriptions');
    expect(shell).toContain('/caregiver/dashboard');
    expect(shell).toContain('/admin/catalog');
    expect(shell).toContain('mustChangePassword');
  });

  it('useLiveEvents skips unauthenticated calls and stops retrying on 401/403', () => {
    const sse = read('src/lib/sse/useLiveEvents.ts');
    expect(sse).toContain('if (!getStoredToken()) return;');
    expect(sse).toContain('err.status === 401 || err.status === 403');
    expect(sse).toContain('cancelled = true;');
  });

  it('Caregiver patient detail reads flattened schedule.nameBn/nameEn from backend contract', () => {
    const detail = read('src/components/caregiver/patient-detail.tsx');
    expect(detail).toContain('formatMedicineName(d.schedule?.nameEn, d.schedule?.nameBn)');
    expect(detail).not.toContain('d.schedule?.brand?.nameBn');
  });

  it('All auth-only pages wrap inner views with AuthGate to prevent 401 spam', () => {
    const guarded = [
      'src/app/patient/today/page.tsx',
      'src/app/patient/prescriptions/page.tsx',
      'src/app/patient/history/page.tsx',
      'src/app/patient/summary-card/page.tsx',
      'src/app/settings/page.tsx',
      'src/components/medicines/medicines-explorer.tsx',
      'src/components/alerts/notifications-center.tsx',
      'src/components/caregiver/caregiver-dashboard.tsx',
      'src/components/caregiver/patient-detail.tsx',
      'src/components/admin/admin-ops.tsx',
      'src/components/admin/catalog-manager.tsx',
    ];
    for (const file of guarded) {
      expect(read(file), `${file} should use AuthGate`).toContain('AuthGate');
    }
  });

  it('Sagor components remove click-listener lang hack and use reactive useApp()', () => {
    const sagorFiles = [
      'src/components/medicines/medicines-explorer.tsx',
      'src/components/alerts/notifications-center.tsx',
      'src/components/caregiver/caregiver-dashboard.tsx',
      'src/components/caregiver/patient-detail.tsx',
      'src/components/admin/admin-ops.tsx',
      'src/components/admin/catalog-manager.tsx',
    ];
    for (const file of sagorFiles) {
      const src = read(file);
      expect(src, `${file} should use useApp`).toContain('useApp');
      expect(src, `${file} should not use click listener sync hack`).not.toContain(
        "addEventListener('click'",
      );
    }
  });

  it('Key plan workflows are wired across Patient, Caregiver, and Admin views', () => {
    const today = read('src/app/patient/today/page.tsx');
    expect(today).toContain("kind: 'prn'");
    expect(today).toContain('carehub_doses_');
    expect(today).toContain("payload.event === 'poll_tick'");

    const cgDash = read('src/components/caregiver/caregiver-dashboard.tsx');
    expect(cgDash).toContain('/api/v1/patients/assisted-create');
    expect(cgDash).toContain('handleCopyRefillList');

    const cgDetail = read('src/components/caregiver/patient-detail.tsx');
    expect(cgDetail).toContain('/reset-pin');
    expect(cgDetail).toContain('DOUBLE_TAP_GUARD');
    expect(cgDetail).toContain('/api/v1/patients/${patientId}/allergies');

    const catalog = read('src/components/admin/catalog-manager.tsx');
    expect(catalog).toContain('/api/v1/admin/brands/preview-hash');
    expect(catalog).toContain('last_verified_at');
    expect(catalog).toContain('/api/v1/admin/interactions');

    const appCtx = read('src/lib/app-context.tsx');
    expect(appCtx).toContain('user?.id, user?.mustChangePassword, refreshUnreadCount');
  });
});
