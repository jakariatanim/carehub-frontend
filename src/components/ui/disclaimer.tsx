import { Info } from 'lucide-react';

type DisclaimerVariant = 'price' | 'card' | 'footer';

const textByVariant: Record<DisclaimerVariant, string> = {
  price: 'ডেমো দাম, যাচাই হয়নি। ফার্মেসিভেদে সামান্য ভিন্ন হতে পারে।',
  card: 'এটি সাধারণ সচেতনতামূলক তথ্য। চিকিৎসকের পরামর্শ ছাড়া কোনো ওষুধ বদলাবেন বা বন্ধ করবেন না।',
  footer:
    'CareHub কোনো চিকিৎসক, ফার্মেসি বা চিকিৎসার বিকল্প নয়। এখানে থাকা ওষুধের দাম, জেনেরিক বিকল্প ও ইন্টারঅ্যাকশন তথ্য কেবল সাধারণ সচেতনতার জন্য দেওয়া হয়েছে। চিকিৎসকের পরামর্শ ছাড়া কোনো ওষুধ শুরু, পরিবর্তন বা বন্ধ করবেন না। জরুরি শারীরিক সমস্যায় নিকটস্থ হাসপাতাল বা রেজিস্টার্ড চিকিৎসকের সাথে যোগাযোগ করুন।',
};

export function Disclaimer({ variant, lastVerifiedAt }: { variant: DisclaimerVariant; lastVerifiedAt?: string | null }) {
  const text =
    variant === 'price' && lastVerifiedAt
      ? `দাম আনুমানিক (সর্বশেষ যাচাই: ${lastVerifiedAt})। ফার্মেসিভেদে সামান্য ভিন্ন হতে পারে।`
      : textByVariant[variant];

  return (
    <p className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] px-3 py-2 text-sm text-[var(--muted)]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
      <span>{text}</span>
    </p>
  );
}
