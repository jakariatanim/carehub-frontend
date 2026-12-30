'use client';

import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'accent' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const variantClasses: Record<Variant, string> = {
  primary: 'bg-[var(--primary)] text-white hover:opacity-95',
  accent: 'bg-[var(--accent)] text-[var(--on-accent)] font-semibold hover:opacity-95',
  secondary: 'bg-[var(--card)] text-[var(--ink)] border border-[var(--border-strong)] hover:bg-[var(--navbar)]',
  danger: 'bg-[var(--danger)] text-white hover:opacity-95',
  ghost: 'bg-transparent text-[var(--primary)] hover:bg-[var(--navbar)]',
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-medium transition focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${className}`}
    />
  );
}
