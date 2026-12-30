import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Disclaimer } from '@/components/ui/disclaimer';

export default function HomePage() {
  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <h1 className="text-2xl font-bold text-[var(--primary)]">CareHub — পরিবারের ওষুধ ও স্বাস্থ্য যত্ন</h1>
        <p className="text-base text-[var(--muted)]">
          ওষুধের সময় মনে রাখা, ইন্টারঅ্যাকশন সতর্কতা, সাশ্রয়ী বাংলাদেশি বিকল্প ও কেয়ারগিভার সাপোর্ট—সব এক জায়গায়।
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/register"><Button variant="accent">শুরু করুন</Button></Link>
          <Link href="/login"><Button variant="secondary">লগইন</Button></Link>
        </div>
        <Disclaimer variant="card" />
      </Card>
    </div>
  );
}
