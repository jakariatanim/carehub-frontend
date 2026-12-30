import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={`rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 ${className}`}
    />
  );
}
