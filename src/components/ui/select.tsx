'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

/**
 * Reusable accessible dropdown rendered in a document.body portal so web fonts
 * (Bornomala + Inter) always apply identically and parent overflow-hidden never clips it.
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
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 6;
    const margin = 12;
    const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(272, openUp ? spaceAbove : spaceBelow));

    const minMenuWidth = fullWidth ? rect.width : Math.max(rect.width, 210);
    const maxAllowedWidth = window.innerWidth - margin * 2;
    const width = Math.min(minMenuWidth, maxAllowedWidth);
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));

    if (openUp) {
      setMenuPos({
        bottom: window.innerHeight - rect.top + gap,
        left,
        width,
        maxHeight,
      });
    } else {
      setMenuPos({
        top: rect.bottom + gap,
        left,
        width,
        maxHeight,
      });
    }
  }, [fullWidth]);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        updatePosition();
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => updatePosition();

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePosition]);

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
        className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-full border bg-[var(--card)] px-4 text-left text-base font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)] focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${
          open ? 'border-[var(--primary)] ring-2 ring-[var(--tint-indigo)]' : 'border-[var(--input-border)]'
        } ${fullWidth ? 'w-full' : 'min-w-[165px]'}`}
      >
        <span className="truncate">{selected?.label ?? placeholder ?? ''}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--primary)]' : ''
          }`}
          strokeWidth={2}
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <ul
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: menuPos.top,
              bottom: menuPos.bottom,
              left: menuPos.left,
              width: menuPos.width,
              maxHeight: menuPos.maxHeight,
            }}
            className="z-[120] overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--card)] p-1.5 shadow-xl ring-1 ring-black/5"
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
                    className={`flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-base transition-colors sm:text-sm ${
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
          </ul>,
          document.body,
        )}
    </div>
  );
}
