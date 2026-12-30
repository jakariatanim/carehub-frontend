import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';

export default function PatientHistoryPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">হিস্ট্রি ও Vitals</h1>
      <EmptyState message="Phase 5-এ হিস্ট্রি ও Vitals পেজ পূর্ণ করা হবে।" />
    </Card>
  );
}
