'use client';

import { Info } from 'lucide-react';
import { t } from '@/i18n';
import { useApp } from '@/lib/app-context';

type DisclaimerVariant = 'price' | 'card' | 'footer';

export function Disclaimer({
  variant,
  lastVerifiedAt,
  className = '',
}: {
  variant: DisclaimerVariant;
  lastVerifiedAt?: string | null;
  className?: string;
}) {
  const { lang } = useApp();

  let text: string;
  if (variant === 'price') {
    if (lastVerifiedAt) {
      const dateStr = lastVerifiedAt.slice(0, 10);
      text =
        lang === 'bn'
          ? `দাম আনুমানিক (সর্বশেষ যাচাই: ${dateStr})। ফার্মেসিভেদে সামান্য ভিন্ন হতে পারে।`
          : `Estimated price (last verified: ${dateStr}). Actual pharmacy price may vary slightly.`;
    } else {
      text = t(lang, 'disclaimerPriceDemo');
    }
  } else if (variant === 'card') {
    text = t(lang, 'disclaimerCard');
  } else {
    text = t(lang, 'disclaimerFooter');
  }

  return (
    <p className={`flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--navbar)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--muted)] ${className}`}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted)]" strokeWidth={1.5} />
      <span>{text}</span>
    </p>
  );
}
