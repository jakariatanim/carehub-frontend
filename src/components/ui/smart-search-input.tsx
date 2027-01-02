'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { smartMatchScore } from '@/lib/smart-search';

export interface SmartSuggestionItem {
  id: string;
  label: string;
  sublabel?: string;
  value?: string;
  searchFields?: Array<string | null | undefined>;
}

interface SmartSearchInputProps {
  value: string;
  onChange: (next: string) => void;
  suggestions: SmartSuggestionItem[];
  placeholder: string;
  ariaLabel: string;
  bn?: boolean;
  className?: string;
  inputClassName?: string;
  maxSuggestions?: number;
  onSelectSuggestion?: (item: SmartSuggestionItem) => void;
}

/**
 * Shared CareHub typo-tolerant Bengali + English search input with a compact,
 * scrollable suggestion box. Uses a single clean border (no double focus ring).
 */
export function SmartSearchInput({
  value,
  onChange,
  suggestions,
  placeholder,
  ariaLabel,
  bn = true,
  className = '',
  inputClassName = '',
  maxSuggestions = 20,
  onSelectSuggestion,
}: SmartSearchInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const { ranked, hasFuzzy } = useMemo(() => {
    const q = value.trim();
    if (!q) return { ranked: [] as Array<{ item: SmartSuggestionItem; score: number }>, hasFuzzy: false };

    const seen = new Set<string>();
    const hits: Array<{ item: SmartSuggestionItem; score: number }> = [];

    for (const item of suggestions) {
      const dedupeKey = (item.value ?? item.label).trim().toLowerCase();
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      const fields = [item.label, item.sublabel, item.value, ...(item.searchFields ?? [])];
      const score = smartMatchScore(q, fields);
      if (score >= 24) {
        seen.add(dedupeKey);
        hits.push({ item, score });
      }
    }

    hits.sort((a, b) => b.score - a.score);
    const sliced = hits.slice(0, maxSuggestions);
    return {
      ranked: sliced,
      hasFuzzy: sliced.some((h) => h.score < 72),
    };
  }, [value, suggestions, maxSuggestions]);

  const showBox = open && value.trim().length >= 1 && ranked.length > 0;

  const commitSelection = (item: SmartSuggestionItem) => {
    const nextVal = item.value ?? item.label;
    onChange(nextVal);
    onSelectSuggestion?.(item);
    setOpen(false);
    setActiveIdx(-1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      setActiveIdx(-1);
      return;
    }
    if (!showBox) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % ranked.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? ranked.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIdx >= 0 && ranked[activeIdx]) {
      e.preventDefault();
      commitSelection(ranked[activeIdx].item);
    }
  };

  return (
    <div className={`relative min-w-0 ${className}`}>
      <div className="relative flex min-h-[48px] w-full items-center rounded-full border border-[var(--input-border)] bg-[var(--card)] transition-colors duration-150 focus-within:border-2 focus-within:border-[var(--primary)]">
        <Search
          className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[var(--muted)]"
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showBox}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoComplete="off"
          value={value}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 160)}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIdx(-1);
          }}
          placeholder={placeholder}
          className={`min-h-[46px] min-w-0 flex-1 bg-transparent px-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus-visible:outline-none ${inputClassName}`}
        />
        {value && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onChange('');
              setOpen(false);
              setActiveIdx(-1);
              inputRef.current?.focus();
            }}
            aria-label={bn ? 'খোঁজা মুছুন' : 'Clear search'}
            className="mr-1.5 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--navbar)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" strokeWidth={1.85} />
          </button>
        )}
      </div>

      {showBox && (
        <div className="absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--card)]">
          {hasFuzzy && (
            <p className="border-b border-[var(--border)] bg-[var(--tint-indigo)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary)]">
              {bn ? 'কাছাকাছি বানানের সাজেশন' : 'Closest spelling suggestions'}
            </p>
          )}
          <ul
            role="listbox"
            aria-label={bn ? 'সাজেশন' : 'Suggestions'}
            className="max-h-[216px] divide-y divide-[var(--border)] overflow-y-auto"
          >
            {ranked.map(({ item }, idx) => {
              const highlighted = idx === activeIdx;
              return (
                <li key={item.id} role="option" aria-selected={highlighted}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitSelection(item);
                    }}
                    className={`flex min-h-[44px] w-full cursor-pointer flex-col items-start justify-center px-4 py-2 text-left transition-colors ${
                      highlighted
                        ? 'bg-[var(--tint-indigo)] text-[var(--primary)]'
                        : 'text-[var(--ink)] hover:bg-[var(--tint-indigo)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <span className="w-full truncate text-sm font-semibold">{item.label}</span>
                    {item.sublabel && (
                      <span className="w-full truncate text-xs font-medium text-[var(--muted)]">
                        {item.sublabel}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
