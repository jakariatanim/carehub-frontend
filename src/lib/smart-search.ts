/**
 * Shared Bengali + English typo-tolerant smart search & suggestion helper.
 * Handles:
 *  - Bengali spelling variants (য়/য়, ড়/ড়, ি/ী, ু/ূ, স/শ/ষ, জ/য, ন/ণ, ত/ট)
 *  - English lowercase, whitespace, punctuation, and repeated letters
 *  - Common Bengali <-> English phonetic / symptom aliases
 *  - Levenshtein edit-distance fuzzy scoring for typos
 */

export function normalizeSmartText(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFC')
    .toLowerCase()
    // Bengali nukta & spelling normalizations
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/[শষ]/g, 'স')
    .replace(/য/g, 'জ')
    .replace(/ণ/g, 'ন')
    .replace(/ট/g, 'ত')
    .replace(/ঢ/g, 'ড')
    .replace(/থ/g, 'ত')
    .replace(/ঘ/g, 'গ')
    .replace(/ভ/g, 'ব')
    .replace(/ফ/g, 'প')
    .replace(/খ/g, 'ক')
    .replace(/ঝ/g, 'জ')
    .replace(/ছ/g, 'চ')
    // Remove punctuation/dashes, collapse spaces & repeated letters (e.g. "sergggel" -> "sergel")
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseRepeats(s: string): string {
  return s.replace(/(.)\1+/g, '$1');
}

// Common Bangladeshi medicine & symptom cross-language aliases
const PHONETIC_ALIASES: Array<[string, string[]]> = [
  ['napa', ['নাপা', 'paracetamol', 'প্যারাসিটামল', 'জ্বর', 'fever', 'ব্যথা', 'pain']],
  ['sergel', ['সার্জেল', 'esomeprazole', 'ইসোমিপ্রাজল', 'গ্যাস্ট্রিক', 'gastric']],
  ['maxpro', ['ম্যাক্সপ্রো', 'esomeprazole', 'ইসোমিপ্রাজল', 'গ্যাস্ট্রিক']],
  ['seclo', ['সেকলো', 'omeprazole', 'ওমিপ্রাজল', 'গ্যাস্ট্রিক']],
  ['losectil', ['লসেকটিল', 'omeprazole', 'ওমিপ্রাজল']],
  ['pantonix', ['প্যান্টোনিক্স', 'pantoprazole', 'প্যান্টোপ্রাজল', 'গ্যাস্ট্রিক']],
  ['finix', ['ফিনিক্স', 'rabeprazole', 'র‍্যাবিপ্রাজল']],
  ['amdocal', ['অ্যামডোক্যাল', 'এমডোক্যাল', 'amlodipine', 'অ্যামলোডিপিন', 'প্রেশার', 'pressure', 'bp']],
  ['camlo', ['ক্যামলো', 'amlodipine', 'প্রেশার']],
  ['telma', ['টেলমা', 'telmisartan', 'টেলমিসার্টান', 'প্রেশার', 'bp']],
  ['osartil', ['ওসার্টিল', 'losartan', 'লোসার্টান', 'প্রেশার']],
  ['angilock', ['অ্যাঞ্জিলক', 'losartan', 'লোসার্টান']],
  ['comet', ['কমেট', 'metformin', 'মেটফরমিন', 'ডায়াবেটিস', 'diabetes', 'sugar', 'সুগার']],
  ['rosuva', ['রোসুভা', 'রসুভা', 'rosuvastatin', 'রোসুভাস্ট্যাটিন', 'কোলেস্টেরল', 'cholesterol']],
  ['atova', ['অ্যাটোভা', 'atorvastatin', 'অ্যাটরভাস্ট্যাটিন', 'কোলেস্টেরল']],
  ['clopid', ['ক্লোপিড', 'clopidogrel', 'ক্লোপিডোগ্রেল', 'হার্ট', 'cardiac']],
  ['ecosprin', ['ইকোস্প্রিন', 'aspirin', 'অ্যাসপিরিন', 'হার্ট']],
  ['omidon', ['ওমিডন', 'domperidone', 'ডমপেরিডন', 'বমি']],
  ['motigut', ['মোটিগাট', 'domperidone', 'বমি']],
  ['alatrol', ['অ্যালাট্রল', 'cetirizine', 'অ্যালার্জি', 'allergy']],
  ['fexo', ['ফেক্সো', 'fexofenadine', 'অ্যালার্জি', 'allergy']],
  ['monas', ['মোনাস', 'montelukast', 'শ্বাসকষ্ট', 'asthma', 'হাঁপানি']],
  ['ace', ['এইস', 'paracetamol', 'জ্বর', 'fever']],
  ['napa extra', ['নাপা এক্সট্রা', 'paracetamol', 'মাথাব্যথা']],
  ['azithro', ['অ্যাজিথ্রো', 'azithromycin', 'অ্যান্টিবায়োটিক', 'antibiotic']],
];

export function expandQueryVariants(rawQuery: string): string[] {
  const qNorm = normalizeSmartText(rawQuery);
  if (!qNorm) return [];
  const variants = new Set<string>([qNorm, collapseRepeats(qNorm)]);

  for (const [key, list] of PHONETIC_ALIASES) {
    const all = [key, ...list].map(normalizeSmartText);
    const hit = all.some((term) => term === qNorm || term.includes(qNorm) || qNorm.includes(term));
    if (hit) {
      for (const term of all) {
        if (term) variants.add(term);
      }
    }
  }
  return [...variants];
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const maxLen = 40;
  const s1 = a.slice(0, maxLen);
  const s2 = b.slice(0, maxLen);
  const row = new Int32Array(s2.length + 1);
  for (let j = 0; j <= s2.length; j++) row[j] = j;

  for (let i = 1; i <= s1.length; i++) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= s2.length; j++) {
      const cur = row[j];
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = cur;
    }
  }
  return row[s2.length];
}

/**
 * Returns a relevance score (0 = no match, higher = better match).
 * Supports exact, prefix, substring, alias, and fuzzy edit-distance matching.
 */
export function smartMatchScore(query: string, candidateTexts: Array<string | null | undefined>): number {
  const variants = expandQueryVariants(query);
  if (variants.length === 0) return 1;

  const rawJoined = candidateTexts.filter(Boolean).join(' ');
  const target = normalizeSmartText(rawJoined);
  if (!target) return 0;

  const targetCollapsed = collapseRepeats(target);
  const targetTokens = target.split(' ').filter(Boolean);

  let best = 0;
  for (const v of variants) {
    const vCol = collapseRepeats(v);
    if (target === v) best = Math.max(best, 100);
    else if (target.startsWith(v)) best = Math.max(best, 90);
    else if (target.includes(v) || targetCollapsed.includes(vCol)) best = Math.max(best, 80);

    // Token-level exact / prefix / typo matching
    for (const tok of targetTokens) {
      if (tok === v) best = Math.max(best, 88);
      else if (tok.startsWith(v) || v.startsWith(tok)) best = Math.max(best, 72);
      else if (v.length >= 3 && tok.length >= 3) {
        const dist = levenshtein(vCol, collapseRepeats(tok));
        const maxAllowed = v.length <= 4 ? 1 : v.length <= 7 ? 2 : 3;
        if (dist <= maxAllowed) {
          best = Math.max(best, 60 - dist * 12);
        }
      }
    }
  }
  return best;
}

export function smartFilterAndRank<T>(
  items: T[],
  query: string,
  getFields: (item: T) => Array<string | null | undefined>,
  minScore = 24,
): T[] {
  const q = query.trim();
  if (!q) return items;
  return items
    .map((item) => ({ item, score: smartMatchScore(q, getFields(item)) }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}
