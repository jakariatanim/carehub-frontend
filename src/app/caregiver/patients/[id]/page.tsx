import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';

export default function CaregiverPatientDetailPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">রোগীর বিস্তারিত</h1>
      <EmptyState message="সাগর-এর পরবর্তী Phase-এ এই পেজটি পূর্ণ হবে।" />
    </Card>
  );
}
