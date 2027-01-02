'use client';

import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';

type ToastTone = 'safe' | 'warn' | 'danger';

interface ToastProps {
  tone?: ToastTone;
  message: string;
  onClose?: () => void;
}

export function Toast({ tone = 'safe', message, onClose }: ToastProps) {
  const styles: Record<ToastTone, { color: string; Icon: typeof Info }> = {
    safe: { color: 'text-[var(--safe)] border-[var(--safe)]', Icon: CheckCircle2 },
    warn: { color: 'text-[var(--warn)] border-[var(--warn)]', Icon: AlertTriangle },
    danger: { color: 'text-[var(--danger)] border-[var(--danger)]', Icon: AlertTriangle },
  };
  const { color, Icon } = styles[tone];
  return (
    <div
      role="status"
      className={`flex items-center gap-2.5 rounded-xl border bg-[var(--card)] px-4 py-3 text-base font-medium sm:text-sm ${color}`}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <span className="flex-1 text-[var(--ink)]">{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-lg px-2 text-lg font-bold text-[var(--muted)] transition-colors hover:bg-[var(--navbar)] hover:text-[var(--ink)] active:bg-[var(--canvas)]"
        >
          ×
        </button>
      )}
    </div>
  );
}
