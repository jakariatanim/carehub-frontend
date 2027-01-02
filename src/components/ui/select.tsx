'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  fullWidth?: boolean;
}

/**
 * Reusable accessible dropdown rendered in regular HTML DOM so web fonts
 * (Bornomala + Inter) always apply identically across Firefox, Chrome, Edge, and Safari.
 */
export function CustomSelect({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder,
  className = '',
  disabled = false,
  fullWidth = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && rootRef.current) {
        const rect = rootRef.current.getBoundingClientRect();
        // Check nearest scrollable modal/dialog or viewport bottom edge
        const dialog = rootRef.current.closest('[role="dialog"] > div');
        const bottomEdge = dialog
          ? dialog.getBoundingClientRect().bottom
          : window.innerHeight;
        const spaceBelow = bottomEdge - rect.bottom;
        const topEdge = dialog ? dialog.getBoundingClientRect().top : 0;
        const spaceAbove = rect.top - topEdge;
        setOpenUp(spaceBelow < 220 && spaceAbove > spaceBelow);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block'} ${className}`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={toggleOpen}
        className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-full border border-[var(--input-border)] bg-[var(--card)] px-4 text-left text-base font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${
          fullWidth ? 'w-full' : 'min-w-[165px]'
        }`}
      >
        <span className="truncate">{selected?.label ?? placeholder ?? ''}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--primary)]' : ''
          }`}
          strokeWidth={2}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute z-50 max-h-56 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--card)] p-1.5 ${
            fullWidth ? 'right-0 left-0 min-w-0' : 'left-0 w-[min(90vw,280px)] sm:right-0 sm:left-auto sm:w-auto sm:min-w-[230px]'
          } ${openUp ? 'bottom-full mb-2' : 'mt-2'}`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-base transition-colors sm:text-sm ${
                    active
                      ? 'bg-[var(--tint-emerald)] font-bold text-[var(--safe)]'
                      : 'font-medium text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]'
                  }`}
                >
                  <span className="break-words">{opt.label}</span>
                  {active && <Check className="h-4 w-4 shrink-0 text-[var(--safe)]" strokeWidth={2.5} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
