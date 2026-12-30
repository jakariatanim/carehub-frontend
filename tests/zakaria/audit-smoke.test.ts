import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('CareHub audit smoke invariants', () => {
  it('AppShell includes desktop navigation, mobile bottom nav, and More drawer', () => {
    const shell = read('src/components/ui/app-shell.tsx');
    expect(shell).toContain('Primary Navigation');
    expect(shell).toContain('Bottom Navigation');
    expect(shell).toContain('moreOpen');
    expect(shell).toContain('/patient/prescriptions');
    expect(shell).toContain('/patient/summary-card');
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
    expect(detail).toContain('d.schedule?.nameBn');
    expect(detail).toContain('d.schedule?.nameEn');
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
});
