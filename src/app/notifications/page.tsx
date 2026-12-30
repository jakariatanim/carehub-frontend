import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';

export default function NotificationsPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">অ্যালার্ট সেন্টার</h1>
      <EmptyState message="সাগর-এর পরবর্তী Phase-এ এই পেজটি পূর্ণ হবে।" />
    </Card>
  );
}
