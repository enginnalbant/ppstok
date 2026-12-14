/** Phase 2: stock-code grammar. A profile is length + structural shape + prefix; never prefix alone. */
import type { CatalogSourceRecord } from '../ingestion/catalog-ingest.utils';

export interface CodeProfile {
  readonly length: number;
  /** A = letter, 9 = digit, other characters kept literally. */
  readonly shape: string;
  readonly prefix: string;
  readonly key: string;
}

export interface CodePattern {
  readonly profile: CodeProfile;
  readonly count: number;
  readonly examples: string[];
  readonly family: string | null;
  readonly status: 'observed' | 'verified';
}

/** Families observed by the business in 14-char PPxx+10 digit codes (observed, not a formal spec). */
export const OBSERVED_FAMILIES: Readonly<Record<string, string>> = {
  PP01: 'Combo Cadillac Reformer', PP02: 'Tower Reformer', PP03: 'Reformer', PP04: 'Trapeze Table Cadillac',
  PP19: 'Combo Chair', PP20: 'Ladder Barrel', PP21: 'Ahşap Barrel', PP22: 'Spine Corrector',
  PP23: 'Arc Barrel', PP24: 'Orbit', PP59: 'Platform',
};

export function shapeOf(code: string): string {
  return [...code].map((c) => (/[A-Z]/i.test(c) ? 'A' : /\d/.test(c) ? '9' : c)).join('');
}

export function profileOf(canonical: string): CodeProfile {
  const shape = shapeOf(canonical);
  const prefix = canonical.slice(0, 4);
  return { length: canonical.length, shape, prefix, key: canonical.length + "|" + shape + "|" + prefix };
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
    .map(({ profile, codes }) => ({
      profile,
      count: codes.length,
      examples: codes.slice(0, 3),
      family: familyFor(profile),
      status: 'observed' as const,
    }))
    .sort((a, b) => b.count - a.count);
}

/** Family only when the full profile (14 chars, PP+2 digits+10 digits) matches. */
export function familyFor(p: CodeProfile): string | null {
  if (p.length === 14 && p.shape === 'AA' + '9'.repeat(12)) return OBSERVED_FAMILIES[p.prefix] ?? null;
  return null;
}
