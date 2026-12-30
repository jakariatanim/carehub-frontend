'use client';

import { AlertCircle } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { Button } from './button';

export function ErrorState({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  const { lang } = useApp();
  const label = retryLabel || (lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry');
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-[var(--danger)] bg-[var(--card)] p-4">
      <div className="flex items-center gap-2 font-medium text-[var(--danger)]">
        <AlertCircle className="h-5 w-5 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {label}
        </Button>
      )}
    </div>
  );
}
