'use client';

import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'accent' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const variantClasses: Record<Variant, string> = {
  primary: 'bg-[var(--primary)] text-white hover:bg-[var(--secondary)] hover:-translate-y-0.5 active:translate-y-0',
  accent: 'bg-[var(--accent)] text-[var(--on-accent)] font-semibold hover:opacity-90 hover:-translate-y-0.5 active:translate-y-0',
  secondary: 'bg-[var(--card)] text-[var(--ink)] border border-[var(--border-strong)] hover:border-[var(--primary)] hover:text-[var(--primary)] hover:bg-[var(--navbar)] hover:-translate-y-0.5 active:translate-y-0',
  danger: 'bg-[var(--danger)] text-white hover:opacity-90 hover:-translate-y-0.5 active:translate-y-0',
  ghost: 'bg-transparent text-[var(--primary)] hover:bg-[var(--navbar)] hover:text-[var(--secondary)]',
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-medium transition-all duration-200 focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${className}`}
    />
  );
}
