import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';
import { Disclaimer } from '@/components/ui/disclaimer';

export default function PatientSummaryCardPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">ডাক্তার ভিজিট সামারি কার্ড</h1>
      <EmptyState message="Phase 5-এ A4 প্রিন্ট কার্ড পূর্ণ করা হবে।" />
      <Disclaimer variant="card" />
    </Card>
  );
}
