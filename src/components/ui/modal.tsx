'use client';

import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  size?: 'md' | 'lg' | 'xl';
  children: ReactNode;
}

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
};

export function Modal({ open, title, onClose, size = 'md', children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`ch-sheet-in max-h-[88dvh] w-full ${sizeClasses[size]} overflow-y-auto rounded-t-3xl border border-b-0 border-[var(--border)] bg-[var(--card)] px-4 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-h-[90dvh] sm:rounded-2xl sm:border-b sm:p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-2.5 h-1.5 w-12 rounded-full bg-[var(--border-strong)] sm:hidden"
        />
        <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--card)] px-4 pt-1 pb-3 sm:static sm:mx-0 sm:border-b-0 sm:p-0">
          <h2 className="min-w-0 flex-1 text-lg leading-snug font-bold text-[var(--ink)] sm:text-xl">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--navbar)] hover:text-[var(--primary)] active:bg-[var(--canvas)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
