import type { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, id, className = '', ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-[var(--ink)]">
          {label}
        </label>
      )}
      <input
        id={id}
        {...props}
        className={`min-h-[48px] w-full rounded-lg border border-[var(--input-border)] bg-[var(--card)] px-3 py-2 text-base text-[var(--ink)] placeholder:text-[var(--muted)] transition-colors duration-150 focus-visible:border-[var(--focus)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] ${className}`}
      />
      {error && <p className="text-sm font-medium text-[var(--danger)]">{error}</p>}
    </div>
  );
}
