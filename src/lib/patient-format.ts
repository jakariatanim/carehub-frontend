export function fmtNum(val: number, bn: boolean): string {
  try {
    return new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US').format(val);
  } catch {
    return String(val);
  }
}

export function fmtUnit(unit: string, bn: boolean): string {
  if (!bn) return unit;
  const u = unit.trim().toLowerCase();
  const map: Record<string, string> = {
    tablet: 'ট্যাবলেট',
    tab: 'ট্যাবলেট',
    capsule: 'ক্যাপসুল',
    cap: 'ক্যাপসুল',
    syrup: 'সিরাপ',
    sachet: 'স্যাসেট',
    drops: 'ড্রপস',
    drop: 'ড্রপ',
    inhaler: 'ইনহেলার',
    injection: 'ইনজেকশন',
    puff: 'পাফ',
    ml: 'মি.লি.',
    piece: 'টি',
  };
  return map[u] ?? unit;
}

/**
 * Strips Bengali/English strength tokens (e.g. "৫০ মি.গ্রা.", "50mg", "৫/৪০")
 * from a Bengali medicine name so it renders cleanly inside parentheses.
 */
export function stripStrengthBn(nameBn: string): string {
  return nameBn
    .replace(
      /\s*\d+([./]\d+)?\s*(mg|mcg|g|ml|iu|%|মি\.গ্রা\.|এমজি|মিলিগ্রাম|মাইক্রোগ্রাম|মি\.লি\.|গ্রাম|আইইউ|মিলি)\.?/gi,
      '',
    )
    .replace(
      /\s*[০-৯]+([./][০-৯]+)?\s*(মি\.গ্রা\.|এমজি|মিলিগ্রাম|মাইক্রোগ্রাম|মি\.লি\.|গ্রাম|আইইউ|মিলি|mg|mcg|g|ml|iu)\.?/gi,
      '',
    )
    .replace(/\s+[০-৯0-9]+([./][০-৯0-9]+)?\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/[-–—·,]+$/g, '')
    .trim();
}

/**
 * Site-wide medicine display format:
 * English name (with strength) first, followed by Bengali name in parentheses (without strength).
 * Example: "A-Fenac 50mg (এ-ফেনাক)"
 */
export function formatMedicineName(nameEn?: string | null, nameBn?: string | null): string {
  const en = (nameEn ?? '').trim();
  const bnClean = stripStrengthBn(nameBn ?? '');
  if (en && bnClean && bnClean.toLowerCase() !== en.toLowerCase()) {
    return `${en} (${bnClean})`;
  }
  return en || bnClean;
}

export function friendlyZone(tz: string, bn: boolean): string {
  if (tz === 'Asia/Dhaka') return bn ? 'ঢাকা' : 'Dhaka';
  if (tz === 'Asia/Riyadh') return bn ? 'রিয়াদ' : 'Riyadh';
  if (tz === 'Asia/Dubai') return bn ? 'দুবাই' : 'Dubai';
  if (tz === 'Europe/London') return bn ? 'লন্ডন' : 'London';
  if (tz === 'America/New_York') return bn ? 'নিউইয়র্ক' : 'New York';
  return tz.split('/').pop()?.replace(/_/g, ' ') || tz;
}

export function getLocalHour(iso: string, tz: string): number {
  try {
    const hourStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      hour12: false,
    }).format(new Date(iso));
    const h = Number(hourStr);
    return Number.isFinite(h) ? (h === 24 ? 0 : h) : 8;
  } catch {
    return 8;
  }
}

export function formatLocalTime(iso: string, tz: string, lang: 'bn' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

export function formatClock24ToLabel(hhmm: string, bn: boolean): string {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return hhmm;
  const h = Number(m[1]);
  const min = m[2];
  if (!Number.isFinite(h) || h < 0 || h > 23) return hhmm;
  if (!bn) {
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${min} ${suffix}`;
  }
  const period =
    h >= 5 && h < 12 ? 'সকাল' : h >= 12 && h < 16 ? 'দুপুর' : h >= 16 && h < 20 ? 'বিকেল' : 'রাত';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const bnDigits = (s: string) =>
    s.replace(/\d/g, (d) => ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'][Number(d)]);
  return `${period} ${bnDigits(String(h12))}:${bnDigits(min)}`;
}

export function formatDisplayDate(dateStr: string, bn: boolean): string {
  try {
    const d = new Date(`${dateStr}T12:00:00Z`);
    return new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(d);
  } catch {
    return dateStr;
  }
}

export function pillColorClasses(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('গোলাপি') || s.includes('pink')) return 'bg-rose-200 border-rose-400';
  if (s.includes('লাল') || s.includes('red') || s.includes('মেরুন'))
    return 'bg-red-300 border-red-500';
  if (s.includes('হলুদ') || s.includes('yellow') || s.includes('সোনালি'))
    return 'bg-amber-200 border-amber-400';
  if (s.includes('কমলা') || s.includes('orange')) return 'bg-orange-200 border-orange-400';
  if (s.includes('সবুজ') || s.includes('green')) return 'bg-emerald-200 border-emerald-500';
  if (s.includes('নীল') || s.includes('blue')) return 'bg-sky-200 border-sky-400';
  if (s.includes('বেগুনি') || s.includes('purple') || s.includes('violet'))
    return 'bg-indigo-200 border-indigo-400';
  if (s.includes('বাদামি') || s.includes('brown')) return 'bg-amber-300 border-amber-600';
  if (s.includes('সাদা') || s.includes('white')) return 'bg-white border-slate-400';
  return 'bg-slate-200 border-slate-400';
}
