/** Phase 3: Product Naming Intelligence, Turkish-aware normalization, controlled vocabulary & aliases. */
import type { CatalogSourceRecord } from '../ingestion/catalog-ingest.utils';

export type TermType = 'product_type' | 'material' | 'color' | 'dimension' | 'construction' | 'finish' | 'model' | 'component' | 'spec';
export type VerificationStatus = 'suggested' | 'pending_review' | 'verified' | 'rejected';

export interface ProductVocabularyEntry {
  readonly vocabularyId: string;
  readonly term: string;
  readonly normalizedTerm: string;
  readonly language: 'tr' | 'en' | 'mixed';
  readonly termType: TermType;
  readonly approvedSynonyms: readonly string[];
  readonly associatedCategories: readonly string[];
  readonly verificationStatus: VerificationStatus;
}

export interface ParsedProductName {
  readonly rawName: string;
  readonly turkishNormalized: string;
  readonly asciiFolded: string;
  readonly tokens: readonly string[];
  readonly parentCategory: string;
  readonly productFamily: string | null;
  readonly baseProduct: string;
  readonly variantTokens: readonly string[];
}

const TR_FOLD: Readonly<Record<string, string>> = {
  Ç: 'C', ç: 'c', Ğ: 'G', ğ: 'g', İ: 'I', ı: 'i', Ö: 'O', ö: 'o', Ş: 'S', ş: 's', Ü: 'U', ü: 'u',
};

export const INITIAL_ALIAS_CANDIDATES: readonly ProductVocabularyEntry[] = [
  { vocabularyId: 'voc-bolt', term: 'CİVATA', normalizedTerm: 'civata', language: 'tr', termType: 'product_type', approvedSynonyms: ['CIVATA', 'BOLT'], associatedCategories: ['FASTENER'], verificationStatus: 'suggested' },
  { vocabularyId: 'voc-nut', term: 'SOMUN', normalizedTerm: 'somun', language: 'tr', termType: 'product_type', approvedSynonyms: ['NUT'], associatedCategories: ['FASTENER'], verificationStatus: 'suggested' },
  { vocabularyId: 'voc-bearing', term: 'RULMAN', normalizedTerm: 'rulman', language: 'tr', termType: 'product_type', approvedSynonyms: ['BEARING'], associatedCategories: ['MECHANICAL'], verificationStatus: 'suggested' },
  { vocabularyId: 'voc-foldable', term: 'KATLANIR', normalizedTerm: 'katlanir', language: 'tr', termType: 'construction', approvedSynonyms: ['FOLDABLE'], associatedCategories: ['PILATES_EQUIPMENT'], verificationStatus: 'suggested' },
  { vocabularyId: 'voc-black', term: 'SİYAH', normalizedTerm: 'siyah', language: 'tr', termType: 'color', approvedSynonyms: ['SIYAH', 'BLACK'], associatedCategories: ['GENERAL'], verificationStatus: 'suggested' },
  { vocabularyId: 'voc-screw', term: 'VİDA', normalizedTerm: 'vida', language: 'tr', termType: 'product_type', approvedSynonyms: ['VIDA', 'SCREW'], associatedCategories: ['FASTENER'], verificationStatus: 'suggested' },
  { vocabularyId: 'voc-spring', term: 'YAY', normalizedTerm: 'yay', language: 'tr', termType: 'component', approvedSynonyms: ['SPRING'], associatedCategories: ['PILATES_EQUIPMENT'], verificationStatus: 'suggested' },
];

const FAMILY_MARKERS: readonly [string, string][] = [
  ['COMBO CADILLAC', 'Combo Cadillac Reformer'],
  ['TOWER REFORMER', 'Tower Reformer'],
  ['TRAPEZE TABLE', 'Trapeze Table Cadillac'],
  ['COMBO CHAIR', 'Combo Chair'],
  ['LADDER BARREL', 'Ladder Barrel'],
  ['AHSAP BARREL', 'Ahşap Barrel'],
  ['SPINE CORRECTOR', 'Spine Corrector'],
  ['ARC BARREL', 'Arc Barrel'],
  ['REFORMER', 'Reformer'],
  ['ORBIT', 'Orbit'],
  ['PLATFORM', 'Platform'],
];

const COLOR_TOKENS = new Set(['SIYAH', 'BEYAZ', 'KIRMIZI', 'SARI', 'MAVI', 'YESIL', 'GRI', 'KREM', 'KAHVE', 'BLACK', 'WHITE', 'CHROME', 'KROM']);
const MATERIAL_TOKENS = new Set(['AHSAP', 'WOOD', 'METAL', 'CELIK', 'STEEL', 'ALUMINYUM', 'ALUMINIUM', 'PLASTIK', 'DERI', 'SOLID']);

/** Preserves Turkish characters (Ç, Ğ, I, İ, Ö, Ş, Ü) while normalizing Unicode & whitespace. */
export function normalizeTurkishPreserve(input: string): string {
  return input.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR');
}

/** Secondary ASCII-folded search representation (never overwrites original). */
export function foldTurkishToAscii(input: string): string {
  return input
    .normalize('NFC')
    .replace(/[ÇçĞğİıÖöŞşÜü]/g, (ch) => TR_FOLD[ch] ?? ch)
    .toUpperCase()
    .replace(/[^A-Z0-9*X.,Ø/\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseProductName(rawName: string): ParsedProductName {
  const turkishNormalized = normalizeTurkishPreserve(rawName);
  const asciiFolded = foldTurkishToAscii(rawName);
  const tokens = asciiFolded.split(/[\s\-()/]+/).filter(Boolean);
  const isPilates = asciiFolded.includes('PILATES SPOR ALETI') || tokens.includes('REFORMER') || tokens.includes('BARREL') || tokens.includes('CADILLAC');
  const isFastener = tokens.some((t) => ['VIDA', 'VIDASI', 'CIVATA', 'SOMUN', 'PUL', 'RONDELA', 'PERCIN'].includes(t));
  const parentCategory = isPilates ? 'PILATES_EQUIPMENT' : isFastener ? 'FASTENER' : 'COMPONENT_OR_GENERAL';
  const productFamily = FAMILY_MARKERS.find(([marker]) => asciiFolded.includes(marker))?.[1] ?? null;
  const variantTokens = tokens.filter((t) => COLOR_TOKENS.has(t) || MATERIAL_TOKENS.has(t) || t === 'KATLANIR' || t === 'FOLDABLE');
  const baseProduct = asciiFolded.replace(/^PILATES SPOR ALETI\s*-\s*/, '').split('(')[0].trim() || asciiFolded;
  return { rawName, turkishNormalized, asciiFolded, tokens, parentCategory, productFamily, baseProduct, variantTokens };
}

export function extractCatalogVocabulary(records: readonly CatalogSourceRecord[], minFreq = 5): Map<string, number> {
  const freq = new Map<string, number>();
  for (const r of records) {
    for (const tok of parseProductName(r.rawName).tokens) {
      if (tok.length >= 2 && !/^\d+$/.test(tok)) freq.set(tok, (freq.get(tok) ?? 0) + 1);
    }
  }
  return new Map([...freq.entries()].filter(([, n]) => n >= minFreq).sort((a, b) => b[1] - a[1]));
}

export function expandQueryWithAliases(query: string, vocabulary: readonly ProductVocabularyEntry[] = INITIAL_ALIAS_CANDIDATES): string[] {
  const folded = foldTurkishToAscii(query);
  const expanded = new Set<string>([folded]);
  for (const entry of vocabulary) {
    const terms = [foldTurkishToAscii(entry.term), ...entry.approvedSynonyms.map(foldTurkishToAscii)];
    for (const t of terms) {
      if (folded.includes(t)) {
        for (const alt of terms) expanded.add(folded.replace(t, alt));
      }
    }
  }
  return [...expanded];
}
