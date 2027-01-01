'use client';

import { useEffect, useState } from 'react';
import { API_URL, getStoredToken } from '@/lib/api';
import { useApp } from '@/lib/app-context';

interface AuthImageProps {
  path: string;
  alt: string;
  className?: string;
}

export function AuthImage({ path, alt, className = '' }: AuthImageProps) {
  const { lang } = useApp();
  const bn = lang === 'bn';
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    const controller = new AbortController();

    async function load() {
      try {
        const token = getStoredToken();
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`${API_URL}${path}`, {
          headers,
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Image load failed');
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }

    void load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  if (failed) {
    return (
      <div className="flex min-h-[120px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--navbar)] p-4 text-sm text-[var(--muted)]">
        {bn ? 'ছবিটি লোড করা যায়নি' : 'Could not load image'}
      </div>
    );
  }

  if (!src) {
    return <div className="min-h-[120px] animate-pulse rounded-lg bg-[var(--border)]" />;
  }

  return <img src={src} alt={alt} className={`rounded-lg border border-[var(--border)] object-contain ${className}`} />;
}
