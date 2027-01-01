'use client';

import { pillColorClasses } from '@/lib/patient-format';

export function PillVisual({
  colorLabel,
  large = false,
}: {
  colorLabel: string | null | undefined;
  large?: boolean;
}) {
  if (!colorLabel) return null;
  const s = colorLabel.toLowerCase();
  const isOblong =
    s.includes('লম্বা') || s.includes('ক্যাপসুল') || s.includes('oval') || s.includes('oblong');
  const swatchCls = pillColorClasses(colorLabel);
  const sizeCls = large
    ? isOblong
      ? 'h-5 w-9 rounded-full'
      : 'h-6 w-6 rounded-full'
    : isOblong
      ? 'h-3.5 w-6 rounded-full'
      : 'h-4 w-4 rounded-full';

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-[var(--canvas)] px-3 py-1 text-sm font-semibold text-[var(--ink)]">
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 border-2 shadow-inner ${sizeCls} ${swatchCls}`}
      />
      <span>{colorLabel}</span>
    </span>
  );
}
