import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';

export default function RegisterPage() {
  return (
    <Card className="mx-auto max-w-md space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">নিবন্ধন</h1>
      <EmptyState message="Phase 1-এ নিবন্ধন ফর্ম যুক্ত হবে।" />
    </Card>
  );
}
