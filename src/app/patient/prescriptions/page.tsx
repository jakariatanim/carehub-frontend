import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';

export default function PatientPrescriptionsPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">প্রেসক্রিপশন ও শিডিউল</h1>
      <EmptyState message="Phase 3-এ প্রেসক্রিপশন উইজার্ড যুক্ত হবে।" />
    </Card>
  );
}
