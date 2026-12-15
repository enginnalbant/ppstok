/**
 * Phase V: Catalog-Driven Stock-Code Grammar Discovery & Validation Engine.
 * Supports all observed catalog code formats (PP002540, PPOFS007, PPA211000000000,
 * PPM006, PPM016-02, 14-char PPxx+10, compound/hyphenated formats) without prefix-only assumptions.
 */
import type { CatalogSourceRecord } from '../ingestion/catalog-ingest.utils';

export type PatternClassification = 'observed' | 'verified' | 'ambiguous' | 'unclassified';

export interface CodeProfile {
  readonly length: number;
  /** A = letter, 9 = digit, other characters kept literally. */
  readonly shape: string;
  readonly prefix: string;
  readonly suffix: string;
  readonly separators: readonly string[];
  readonly alphaSegments: number;
  readonly numericSegments: number;
  readonly key: string;
}

export interface CodePattern {
  readonly profile: CodeProfile;
  readonly count: number;
  readonly examples: string[];
  readonly family: string | null;
  readonly status: PatternClassification;
  readonly ocrConfusablePositions: readonly number[];
}

export interface GrammarEvaluation {
  readonly canonicalCode: string;
  readonly profile: CodeProfile;
  readonly matchedPattern: CodePattern | null;
  readonly family: string | null;
  readonly status: PatternClassification;
  readonly familyRequired: false;
}

/** Families observed in 14-char PPxx+10 digit codes (observed profile rule, never prefix-only). */
export const OBSERVED_FAMILIES: Readonly<Record<string, string>> = {
  PP01: 'Combo Cadillac Reformer', PP02: 'Tower Reformer', PP03: 'Reformer', PP04: 'Trapeze Table Cadillac',
  PP19: 'Combo Chair', PP20: 'Ladder Barrel', PP21: 'Ahşap Barrel', PP22: 'Spine Corrector',
  PP23: 'Arc Barrel', PP24: 'Orbit', PP59: 'Platform',
};

const OCR_CONFUSABLE = /[O0I1S5B8Z2]/;

export function shapeOf(code: string): string {
  return [...code].map(c => (/[A-Z]/i.test(c) ? 'A' : /\d/.test(c) ? '9' : c)).join('');
}

export function profileOf(canonical: string): CodeProfile {
  const clean = canonical.trim().toUpperCase();
  const shape = shapeOf(clean);
  const leadingLetters = /^[A-Z]+/.exec(clean)?.[0] ?? '';
  const prefix = leadingLetters.length >= 3 ? leadingLetters.slice(0, 5) : clean.slice(0, 4);
  const suffixMatch = /[-/._]([A-Z0-9]+)$/.exec(clean);
  const suffix = suffixMatch ? suffixMatch[1] : '';
  const separators = [...new Set([...clean].filter(c => /[-/._]/.test(c)))];
  const alphaSegments = (clean.match(/[A-Z]+/g) ?? []).length;
  const numericSegments = (clean.match(/\d+/g) ?? []).length;
  return {
    length: clean.length,
    shape,
    prefix,
    suffix,
    separators,
    alphaSegments,
    numericSegments,
    key: `${clean.length}|${shape}|${prefix}`,
  };
}

function collectOcrConfusablePositions(codes: readonly string[]): number[] {
  const positions = new Set<number>();
  for (const code of codes.slice(0, 40)) {
    for (let i = 0; i < code.length; i++) {
      if (OCR_CONFUSABLE.test(code[i])) positions.add(i);
    }
  }
  return [...positions].sort((a, b) => a - b);
}

/** Family only when the full profile (14 chars, PP+2 digits+10 digits) matches. */
export function familyFor(p: CodeProfile): string | null {
  if (p.length === 14 && p.shape === 'AA' + '9'.repeat(12)) return OBSERVED_FAMILIES[p.prefix] ?? null;
  return null;
}

export function discoverPatterns(records: readonly CatalogSourceRecord[]): CodePattern[] {
  const groups = new Map<string, { profile: CodeProfile; codes: string[] }>();
  for (const r of records) {
    const profile = profileOf(r.canonicalCode);
    const g = groups.get(profile.key) ?? { profile, codes: [] };
    g.codes.push(r.rawCode);
    groups.set(profile.key, g);
  }
  return [...groups.values()]
    .map(({ profile, codes }) => {
      const fam = familyFor(profile);
      const status: PatternClassification = fam && codes.length >= 5
        ? 'verified'
        : codes.length >= 2
          ? 'observed'
          : profile.length >= 4 && profile.numericSegments > 0
            ? 'ambiguous'
            : 'unclassified';
      return {
        profile,
        count: codes.length,
        examples: codes.slice(0, 4),
        family: fam,
        status,
        ocrConfusablePositions: collectOcrConfusablePositions(codes),
      };
    })
    .sort((a, b) => b.count - a.count);
}

/** Evaluates any stock code against catalog-learned patterns without requiring a family descriptor. */
export function evaluateCodeGrammar(rawCode: string, patterns: readonly CodePattern[]): GrammarEvaluation {
  const canonicalCode = rawCode.trim().toUpperCase().replace(/\s+/g, '');
  const profile = profileOf(canonicalCode);
  const exact = patterns.find(p => p.profile.key === profile.key)
    ?? patterns.find(p => p.profile.shape === profile.shape && p.profile.length === profile.length)
    ?? null;
  return {
    canonicalCode,
    profile,
    matchedPattern: exact,
    family: exact?.family ?? familyFor(profile),
    status: exact?.status ?? 'unclassified',
    familyRequired: false,
  };
}
