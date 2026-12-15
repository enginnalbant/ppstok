import type { CodeDiffSegment } from '../../models';

export interface WeightedOcrMatchResult {
  cost: number;
  similarity: number; // 0..1
  substitutions: Array<{ from: string; to: string; cost: number; isOcrConfusion: boolean }>;
  isExact: boolean;
  hasHighRiskSubstitution: boolean;
}

const OCR_PAIR_COSTS: Readonly<Record<string, number>> = {
  '0:O': 0.18, 'O:0': 0.18,
  '1:I': 0.18, 'I:1': 0.18,
  '1:L': 0.20, 'L:1': 0.20,
  'I:L': 0.20, 'L:I': 0.20,
  '5:S': 0.35, 'S:5': 0.35,
  '8:B': 0.35, 'B:8': 0.35,
  '2:Z': 0.35, 'Z:2': 0.35,
  '6:G': 0.45, 'G:6': 0.45
};

const TR_FOLD_MAP: Readonly<Record<string, string>> = {
  'Ç': 'c', 'ç': 'c', 'Ğ': 'g', 'ğ': 'g', 'İ': 'i', 'I': 'i', 'ı': 'i',
  'Ö': 'o', 'ö': 'o', 'Ş': 's', 'ş': 's', 'Ü': 'u', 'ü': 'u'
};

/** Non-destructive Turkish-aware normalization for search and token comparison. */
export function normalizeTurkishSearchText(raw: string): string {
  const folded = Array.from((raw || '').normalize('NFKC'), ch => TR_FOLD_MAP[ch] ?? ch).join('');
  return folded
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Non-destructive canonical code normalization: preserves digits/letters/separators meaningfully. */
export function normalizeCodePreservingChars(raw: string): string {
  return (raw || '').normalize('NFKC').trim().toUpperCase().replace(/\s+/g, '');
}

/** Compact representation removing separators only (NEVER replacing O/0, S/5, B/8). */
export function compactCodePreservingChars(raw: string): string {
  return normalizeCodePreservingChars(raw).replace(/[-_./]+/g, '');
}

export function ocrSubstitutionCost(a: string, b: string): number {
  if (a === b) return 0;
  return OCR_PAIR_COSTS[`${a}:${b}`] ?? 1.0;
}

/**
 * Computes character-weighted edit distance between an OCR-observed code and a stored catalog code.
 * Never mutates either code destructively, so e.g. SB-100 and 58-100 remain distinct (cost 0.70, not exact).
 */
export function computeWeightedOcrCodeMatch(observedRaw: string, storedRaw: string): WeightedOcrMatchResult {
  const a = compactCodePreservingChars(observedRaw);
  const b = compactCodePreservingChars(storedRaw);
  if (!a || !b) {
    return { cost: Math.max(a.length, b.length), similarity: 0, substitutions: [], isExact: false, hasHighRiskSubstitution: false };
  }
  if (a === b) {
    return { cost: 0, similarity: 1, substitutions: [], isExact: true, hasHighRiskSubstitution: false };
  }

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const sub = dp[i - 1][j - 1] + ocrSubstitutionCost(a[i - 1], b[j - 1]);
      const del = dp[i - 1][j] + 1;
      const ins = dp[i][j - 1] + 1;
      dp[i][j] = Math.min(sub, del, ins);
    }
  }

  // Backtrack substitutions to flag digit-to-digit or multi-confusion high-risk edits
  const substitutions: WeightedOcrMatchResult['substitutions'] = [];
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    const chA = a[i - 1];
    const chB = b[j - 1];
    const sc = ocrSubstitutionCost(chA, chB);
    if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + sc)) < 1e-6) {
      if (chA !== chB) {
        substitutions.push({ from: chA, to: chB, cost: sc, isOcrConfusion: sc < 1 });
      }
      i--; j--;
    } else if (Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < 1e-6) {
      i--;
    } else {
      j--;
    }
  }

  const cost = Number(dp[m][n].toFixed(4));
  const maxLen = Math.max(m, n);
  const similarity = Math.max(0, Number((1 - cost / maxLen).toFixed(4)));
  const digitSwap = substitutions.some(s => /\d/.test(s.from) && /\d/.test(s.to) && s.from !== s.to);
  const hasHighRiskSubstitution = digitSwap || substitutions.length >= 2 || cost >= 1.0;

  return { cost, similarity, substitutions, isExact: false, hasHighRiskSubstitution };
}

/** Highlights exact character differences between two candidate codes (e.g. M8X25 vs M8X30 -> highlights 25 and 30). */
export function computeCodeDiffSegments(targetCode: string, peerCode: string): CodeDiffSegment[] {
  const target = targetCode || '';
  const peer = peerCode || '';
  if (!target) return [];
  if (!peer || target === peer) return [{ text: target, different: false }];

  let prefixLen = 0;
  const minLen = Math.min(target.length, peer.length);
  while (prefixLen < minLen && target[prefixLen] === peer[prefixLen]) prefixLen++;

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    target[target.length - 1 - suffixLen] === peer[peer.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  const segments: CodeDiffSegment[] = [];
  if (prefixLen > 0) segments.push({ text: target.slice(0, prefixLen), different: false });
  const mid = target.slice(prefixLen, target.length - suffixLen);
  if (mid) segments.push({ text: mid, different: true });
  if (suffixLen > 0) segments.push({ text: target.slice(target.length - suffixLen), different: false });
  return segments;
}
