import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';

export default function PatientTodayPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">আজকের ওষুধ</h1>
      <EmptyState message="Phase 4-এ আজকের ওষুধ পেজ পূর্ণ করা হবে।" />
    </Card>
  );
}
