import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty';
import { Disclaimer } from '@/components/ui/disclaimer';

export default function MedicinesPage() {
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--ink)]">ওষুধ ও সাশ্রয়ী বিকল্প</h1>
      <EmptyState message="সাগর-এর পরবর্তী Phase-এ এই পেজটি পূর্ণ হবে।" />
      <Disclaimer variant="price" />
    </Card>
  );
}
