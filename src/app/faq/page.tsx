'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronDown,
  HelpCircle,
  Mail,
  MessageCircle,
} from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { Card } from '@/components/ui/card';

type FaqCategory = 'ALL' | 'USAGE' | 'FAMILY' | 'MEDICINES';

interface FaqItem {
  category: Exclude<FaqCategory, 'ALL'>;
  qBn: string;
  aBn: string;
  qEn: string;
  aEn: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    category: 'USAGE',
    qBn: 'CareHub কি সত্যিই বিনামূল্যে ও বিজ্ঞাপনমুক্ত?',
    aBn: 'হ্যাঁ। CareHub সাধারণ মানুষের জন্য পুরোপুরি বিনামূল্যে ব্যবহার করা যাবে এবং এতে কোনো বিজ্ঞাপন বা গোপন ট্র্যাকার নেই।',
    qEn: 'Is CareHub really free and ad-free?',
    aEn: 'Yes. CareHub is free to use with zero ads and zero third-party trackers.',
  },
  {
    category: 'USAGE',
    qBn: 'ব্রাউজার বন্ধ থাকলে কি ওষুধের অ্যালার্ম বাজবে?',
    aBn: 'না। ব্রাউজার ট্যাব খোলা থাকলে অফলাইন অ্যালার্ম টোন বাজবে। নির্ধারিত সময়ে ডোজ বাদ পড়লে অনুমোদিত কেয়ারগিভার অ্যাপের ভেতরে ও অ্যালার্ট সেন্টারে সতর্কবার্তা পাবেন।',
    qEn: 'Will alarms ring when the browser tab is closed?',
    aEn: 'No. The offline alarm tone plays while the browser tab stays open. If a dose is missed, linked caregivers receive an alert inside the app.',
  },
  {
    category: 'FAMILY',
    qBn: 'বাবা-মায়ের স্মার্টফোন না থাকলে কী করব?',
    aBn: 'কেয়ারগিভার হিসেবে অ্যাকাউন্ট খুলে আপনি নিজেই বাবা-মায়ের প্রোফাইল তৈরি করতে পারবেন এবং আপনার ফোন থেকেই ওষুধের সময়সূচি ও রিফিলের হিসাব রাখতে পারবেন।',
    qEn: 'What if my parents do not use a smartphone?',
    aEn: 'Sign up as a caregiver and create their profile directly so you can manage schedules and refills from your own phone.',
  },
  {
    category: 'USAGE',
    qBn: 'ভুল করে পরপর দুবার “খেয়েছি” চাপলে কী হবে?',
    aBn: '২০ মিনিটের মধ্যে একই ডোজে দ্বিতীয়বার চাপলে CareHub আপনাকে সতর্কবার্তা দেখাবে—যাতে ভুলে ডাবল ডোজ নেওয়ার ঝুঁকি কমে।',
    qEn: 'What happens if I tap “Taken” twice by mistake?',
    aEn: 'A 20-minute safety guard warns you immediately if you try to log the same dose again quickly, helping prevent accidental double dosing.',
  },
  {
    category: 'USAGE',
    qBn: 'প্রেসক্রিপশনের ছবি আপলোড করলে কত বড় ছবি নেয়?',
    aBn: 'ছবি আপলোডের সময় অ্যাপটি নিজেই ছবি ছোট (কমপ্রেস) করে নেয়। সার্ভারে সর্বোচ্চ ৫০০ KB নিরাপদ ছবি সংরক্ষণ করা হয় এবং তা কেবল আপনি ও আপনার অনুমোদিত কেয়ারগিভারই দেখতে পান।',
    qEn: 'How are prescription photos handled and protected?',
    aEn: 'Photos are compressed before upload, capped at 500 KB on the server, and served privately only to you and your linked caregivers.',
  },
  {
    category: 'USAGE',
    qBn: 'ডাক্তারকে দেখানোর জন্য A4 ভিজিট কার্ড কীভাবে পাব?',
    aBn: 'রোগীর ড্যাশবোর্ডে “ভিজিট কার্ড” পেজে গেলে বর্তমান ওষুধ, অ্যালার্জি ও রক্তচাপ-সুগারের সংক্ষিপ্ত তালিকা তৈরি হয়—এক ক্লিকেই পরিষ্কার A4 আকারে প্রিন্ট বা PDF সেভ করা যায়।',
    qEn: 'How do I get the printable A4 doctor visit card?',
    aEn: 'Open the Visit Card page from the patient dashboard to generate a clean A4 summary of active medicines, allergies, and recent BP/sugar logs ready for printing.',
  },
  {
    category: 'USAGE',
    qBn: 'বয়স্কদের পড়তে কষ্ট হলে লেখা বড় করা যাবে কি?',
    aBn: 'হ্যাঁ। ওপরের নেভবারে থাকা A− / AA / A+ বাটনে ক্লিক করে আপনি পুরো অ্যাপের লেখা ৩ ধাপে বড় বা ছোট করতে পারবেন এবং বাং | EN দিয়ে ভাষা বদলাতে পারবেন।',
    qEn: 'Can older users enlarge the text size?',
    aEn: 'Yes. Use the A− / AA / A+ control in the top header to increase text size in 3 comfortable steps, and switch anytime between Bangla and English.',
  },
  {
    category: 'FAMILY',
    qBn: 'পরিবারের অন্য সদস্যকে কীভাবে কেয়ারগিভার হিসেবে যুক্ত করব?',
    aBn: 'সেটিংস থেকে একটি ৬-সংখ্যার ইনভাইট কোড তৈরি করে শেয়ার করুন। ওই কোড দিয়ে আপনার পরিবারের সদস্য সহজেই আপনার সাথে যুক্ত হতে পারবেন।',
    qEn: 'How do I invite a family member as a caregiver?',
    aEn: 'Generate a 6-digit invite code from Settings and share it with your trusted family member so they can link their account securely.',
  },
  {
    category: 'FAMILY',
    qBn: 'বিদেশ থেকে কি বাংলাদেশের বাবা-মায়ের ওষুধ দেখা যাবে?',
    aBn: 'হ্যাঁ। কেয়ারগিভার ড্যাশবোর্ডে ঢাকার সময় (Asia/Dhaka) এবং আপনার নিজের অবস্থানের সময় পাশাপাশি দেখানো হয়—ফলে সময়ের কোনো বিভ্রান্তি হয় না।',
    qEn: 'Can I monitor parents in Bangladesh from abroad?',
    aEn: 'Yes. CareHub displays both Asia/Dhaka time and your local timezone side by side so missed doses and schedules stay clear.',
  },
  {
    category: 'FAMILY',
    qBn: 'চাইলেই কি কোনো কেয়ারগিভারের অ্যাক্সেস বন্ধ করা যাবে?',
    aBn: 'অবশ্যই। রোগী বা প্রাইমারি কেয়ারগিভার যেকোনো মুহূর্তে সেটিংস থেকে সংযোগ বাতিল (Revoke) করতে পারবেন। সংযোগ বাতিল হলেই ওই ব্যক্তি আর স্বাস্থ্যতথ্য দেখতে পাবেন না।',
    qEn: 'Can I revoke a caregiver’s access anytime?',
    aEn: 'Yes. Patients or primary caregivers can immediately revoke a link from Settings, cutting off access to health records right away.',
  },
  {
    category: 'FAMILY',
    qBn: 'CareHub-এর অ্যাডমিন কি আমার প্রেসক্রিপশন দেখতে পান?',
    aBn: 'না। রোগীর প্রেসক্রিপশন, ওষুধ, অ্যালার্জি ও রক্তচাপ-সুগারের তথ্য সিস্টেম অ্যাডমিনের কাছে সম্পূর্ণ বন্ধ (403 blocked)। অ্যাডমিন শুধু ওষুধের ক্যাটালগ ও সিস্টেম সচল থাকা দেখেন।',
    qEn: 'Can system admins view my prescriptions or health data?',
    aEn: 'No. Health data is strictly blocked for admins (403). Admins only manage the general medicine catalog and system health.',
  },
  {
    category: 'FAMILY',
    qBn: 'পাসওয়ার্ড ভুলে গেলে বা রিসেট করলে কী হয়?',
    aBn: 'পাসওয়ার্ড বা PIN রিসেট করলে নিরাপত্তার জন্য পুরোনো সব লগইন সেশন বন্ধ হয়ে যায় এবং নতুন পাসওয়ার্ড সেট না করা পর্যন্ত অন্য পেজে প্রবেশ করা যায় না।',
    qEn: 'What happens when a password or PIN is reset?',
    aEn: 'Old login sessions are revoked immediately for security, and a fresh password change is required before accessing account pages again.',
  },
  {
    category: 'MEDICINES',
    qBn: '“ওষুধ ও সাশ্রয়” পেজ দেখতে লগইন লাগে কেন?',
    aBn: 'আপনার নিরাপত্তা ও API সুরক্ষার জন্য ওষুধ সার্চ ও তুলনা ফিচারটি লগইন করা ব্যবহারকারীদের জন্য রাখা হয়েছে। লগআউট অবস্থায় ক্লিক করলে লগইনের পর আপনাকে সরাসরি ওই পেজেই ফিরিয়ে আনা হবে।',
    qEn: 'Why does the Medicines & Savings page require login?',
    aEn: 'Medicine search and alternative comparisons are protected for signed-in users. After logging in, you are redirected straight back to the page you opened.',
  },
  {
    category: 'MEDICINES',
    qBn: 'অ্যাপে দেখানো ওষুধের দাম কি একদম ফিক্সড?',
    aBn: 'না। এখানে দেখানো দাম আনুমানিক (অনেক ক্ষেত্রে ডেমো দাম)। ফার্মেসি ও জেলা ভেদে আসল দাম সামান্য কম-বেশি হতে পারে, এবং ডাক্তারের পরামর্শ ছাড়া ব্র্যান্ড বদলাবেন না।',
    qEn: 'Are the medicine prices shown in CareHub exact?',
    aEn: 'No. Displayed prices are estimated (some marked as demo values) and may vary by pharmacy. Always confirm with your doctor before switching brands.',
  },
  {
    category: 'MEDICINES',
    qBn: 'ওষুধের ইন্টারঅ্যাকশন সতর্কতা থাকলে কী করব?',
    aBn: 'সম্ভাব্য বিক্রিয়া বা অ্যালার্জি সতর্কতা দেখালে নিজে থেকে ওষুধ বন্ধ করবেন না—A4 ভিজিট কার্ডটি প্রিন্ট করে দ্রুত আপনার চিকিৎসকের সাথে কথা বলুন। জরুরি অবস্থায় ৯৯৯ বা নিকটস্থ হাসপাতালে যোগাযোগ করুন।',
    qEn: 'What should I do if I see a drug interaction warning?',
    aEn: 'Do not stop any medicine on your own. Print your A4 visit card and consult your doctor promptly—or call 999 / go to the nearest hospital in an emergency.',
  },
];

const WHATSAPP_URL = 'https://wa.me/8801738625136';
const GMAIL_COMPOSE_URL = 'https://mail.google.com/mail/?view=cm&fs=1&to=jakariatanim03@gmail.com';

export default function FaqPage() {
  const { lang } = useApp();
  const bn = lang === 'bn';
  const [category, setCategory] = useState<FaqCategory>('ALL');

  const categories: { id: FaqCategory; label: string }[] = [
    { id: 'ALL', label: bn ? 'সব প্রশ্ন' : 'All' },
    { id: 'USAGE', label: bn ? 'ব্যবহার ও রুটিন' : 'Usage & Routine' },
    { id: 'FAMILY', label: bn ? 'পরিবার ও নিরাপত্তা' : 'Family & Privacy' },
    { id: 'MEDICINES', label: bn ? 'ওষুধ ও খরচ' : 'Medicines & Cost' },
  ];

  const visibleItems =
    category === 'ALL' ? FAQ_ITEMS : FAQ_ITEMS.filter((item) => item.category === category);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 py-4 sm:py-6">
      {/* Header */}
      <div className="space-y-4">
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors duration-200 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{bn ? 'হোমপেজে ফিরুন' : 'Back to Home'}</span>
        </Link>

        <div className="space-y-2 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary)] text-white">
            <HelpCircle className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="ch-font-display text-3xl font-bold leading-tight text-[var(--ink)] sm:text-4xl">
            {bn ? 'সাধারণ প্রশ্নোত্তর ও সাপোর্ট' : 'Frequently Asked Questions'}
          </h1>
          <p className="mx-auto max-w-2xl text-base text-[var(--muted)] sm:text-lg">
            {bn
              ? 'CareHub ব্যবহার, পরিবার যুক্ত করা, নিরাপত্তা ও ওষুধের তথ্য নিয়ে সবচেয়ে জরুরি প্রশ্নগুলোর সহজ উত্তর।'
              : 'Clear answers about daily tracking, caregiver links, privacy, and medicine comparisons.'}
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label={bn ? 'প্রশ্নের ধরন' : 'FAQ categories'}
          className="flex flex-wrap justify-center gap-2 pt-2"
        >
          {categories.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`min-h-[48px] cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                    : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* FAQ Accordion List */}
      <div className="space-y-3">
        {visibleItems.map((item) => (
          <details
            key={item.qEn}
            className="group rounded-xl border border-[var(--border)] bg-[var(--card)] transition-colors open:border-[var(--primary)]"
          >
            <summary className="flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-base font-bold text-[var(--ink)] transition-colors hover:text-[var(--accent)] [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1 leading-snug">{bn ? item.qBn : item.qEn}</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-[var(--muted)] transition-transform duration-200 group-open:rotate-180 group-open:text-[var(--primary)]"
                aria-hidden="true"
              />
            </summary>
            <p className="border-t border-[var(--border)]/45 px-4 py-3.5 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
              {bn ? item.aBn : item.aEn}
            </p>
          </details>
        ))}
      </div>

      {/* Support & Contact Card (WhatsApp & Email) */}
      <Card className="space-y-5 border-[var(--border-strong)] bg-[var(--navbar)] p-6 text-center sm:p-8">
        <div className="mx-auto max-w-xl space-y-2">
          <h2 className="ch-font-display text-2xl font-bold text-[var(--ink)] sm:text-3xl">
            {bn ? 'আরও কিছু জানতে বা অভিযোগ জানাতে চান?' : 'Need help or want to report an issue?'}
          </h2>
          <p className="text-sm text-[var(--muted)] sm:text-base">
            {bn
              ? 'কোনো প্রশ্ন, পরামর্শ বা সমস্যার কথা সরাসরি আমাদের WhatsApp অথবা Email-এ পাঠান।'
              : 'Reach out directly on WhatsApp or Email to send us your question or feedback.'}
          </p>
        </div>

        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[var(--accent)] px-7 py-3 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0 sm:w-auto"
          >
            <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>

          <a
            href={GMAIL_COMPOSE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-[var(--primary)] px-7 py-3 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--accent)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0 sm:w-auto"
          >
            <Mail className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Email</span>
          </a>
        </div>
      </Card>
    </div>
  );
}
