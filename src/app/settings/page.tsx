import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';

export default function SettingsPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">সেটিংস ও কেয়ার সার্কেল</h1>
      <EmptyState message="Phase 2-এ সেটিংস পেজ পূর্ণ করা হবে।" />
    </Card>
  );
}
