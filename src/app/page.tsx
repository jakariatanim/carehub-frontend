import Link from 'next/link';
import { BellRing, ShieldCheck, Wallet, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Disclaimer } from '@/components/ui/disclaimer';

export default function HomePage() {
  const features = [
    {
      Icon: BellRing,
      title: 'সময়মতো ওষুধের অ্যালার্ম',
      desc: 'সকাল, দুপুর, রাত ও প্রয়োজনভিত্তিক (PRN) ওষুধের সহজ রিমাইন্ডার এবং ২০-মিনিট ডাবল-ট্যাপ সুরক্ষা।',
    },
    {
      Icon: ShieldCheck,
      title: 'ইন্টারঅ্যাকশন ও অ্যালার্জি সতর্কতা',
      desc: 'একাধিক ওষুধের ক্ষতিকর বিক্রিয়া, ডুপ্লিকেট জেনেরিক এবং অ্যালার্জির ঝুঁকি আগেই জানিয়ে দেয়।',
    },
    {
      Icon: Wallet,
      title: 'সাশ্রয়ী বাংলাদেশি বিকল্প',
      desc: 'একই জেনেরিক, মাত্রা ও ফর্মের সাশ্রয়ী বিকল্প খুঁজে মাসিক-বার্ষিক আনুমানিক সাশ্রয় দেখায়।',
    },
    {
      Icon: Users,
      title: 'পরিবার ও কেয়ারগিভার সার্কেল',
      desc: 'দূরে থেকেও প্রিয়জনের ওষুধ খাওয়ার অবস্থা ও জরুরি মিসড-ডোজ অ্যালার্ট সহজে দেখুন।',
    },
  ];

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-6 sm:p-8">
        <div className="max-w-2xl space-y-3">
          <p className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--navbar)] px-3 py-1 text-sm font-semibold text-[var(--primary)]">
            CareHub — বাংলাদেশের পরিবারের জন্য
          </p>
          <h1 className="text-2xl font-bold leading-snug text-[var(--ink)] sm:text-3xl">
            পরিবারের ওষুধের সময়, নিরাপত্তা ও সাশ্রয়—সব এক জায়গায়
          </h1>
          <p className="text-base leading-relaxed text-[var(--muted)]">
            বয়স্ক বাবা-মায়ের ওষুধ মনে রাখা, ভুল ডোজ বা ইন্টারঅ্যাকশন এড়ানো এবং নিরাপদ সাশ্রয়ী বিকল্প জানতে CareHub ব্যবহার করুন।
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/register">
            <Button variant="accent">নতুন অ্যাকাউন্ট খুলুন</Button>
          </Link>
          <Link href="/login">
            <Button variant="secondary">লগইন করুন</Button>
          </Link>
        </div>

        <Disclaimer variant="card" />
      </Card>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {features.map(({ Icon, title, desc }) => (
          <Card key={title} className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--navbar)] text-[var(--primary)]">
              <Icon className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[var(--ink)]">{title}</h2>
              <p className="text-base text-[var(--muted)]">{desc}</p>
            </div>
          </Card>
        ))}
      </section>
    </div>
  );
}
