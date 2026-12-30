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
      className={`flex items-center gap-2 rounded-lg border bg-[var(--card)] px-4 py-3 text-sm font-medium ${color}`}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <span className="flex-1 text-[var(--ink)]">{message}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="min-h-[36px] px-2 text-sm text-[var(--muted)]">
          ×
        </button>
      )}
    </div>
  );
}
