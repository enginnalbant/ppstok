/**
 * Phase V: Structured Technical Descriptor Engine & Compound Terminology Dictionary.
 * Matches Turkish & English compound expressions BEFORE single tokens, recognizes DIN/ISO/EN
 * standards, threads, dimensions, materials, surfaces, and records unknown terms as candidates.
 */
import { foldTurkishToAscii } from '../language-intelligence/name-intelligence.utils';

export type DescriptorCategory =
  | 'product_type' | 'product_family' | 'technical_descriptor' | 'standard'
  | 'thread' | 'length' | 'diameter' | 'dimension' | 'material' | 'surface'
  | 'color' | 'construction' | 'head_type' | 'model' | 'packaging' | 'variant';

export interface TechnicalDescriptor {
  readonly canonicalValue: string;
  readonly originalExpression: string;
  readonly category: DescriptorCategory;
  readonly normalizedValue: string;
  readonly language: 'tr' | 'en' | 'code';
  readonly source: 'catalog_dictionary' | 'regex_parser' | 'unknown_observer';
  readonly extractionMethod: 'compound_phrase' | 'regex_spec' | 'lexical_dict' | 'candidate_unknown';
  readonly confidence: number;
  readonly verificationState: 'verified' | 'observed' | 'candidate';
}

export interface DescriptorExtractionResult {
  readonly descriptors: readonly TechnicalDescriptor[];
  readonly candidateUnknownTerms: readonly TechnicalDescriptor[];
}

interface CompoundRule {
  readonly phrase: string;
  readonly category: DescriptorCategory;
  readonly canonical: string;
  readonly lang: 'tr' | 'en';
}

const COMPOUND_RULES: readonly CompoundRule[] = [
  { phrase: 'COMBO CADILLAC REFORMER', category: 'product_family', canonical: 'combo_cadillac_reformer', lang: 'en' },
  { phrase: 'TRAPEZE TABLE CADILLAC', category: 'product_family', canonical: 'trapeze_table_cadillac', lang: 'en' },
  { phrase: 'TOWER REFORMER', category: 'product_family', canonical: 'tower_reformer', lang: 'en' },
  { phrase: 'REFORMER YAY SETI', category: 'product_type', canonical: 'reformer_spring_set', lang: 'tr' },
  { phrase: 'BOMBE BASLI VIDA', category: 'technical_descriptor', canonical: 'dome_head_screw', lang: 'tr' },
  { phrase: 'HAVSA BASLI VIDA', category: 'technical_descriptor', canonical: 'countersunk_head_screw', lang: 'tr' },
  { phrase: 'SILINDIR BASLI VIDA', category: 'technical_descriptor', canonical: 'cylinder_head_screw', lang: 'tr' },
  { phrase: 'ALTI KOSE SOMUN', category: 'product_type', canonical: 'hex_nut', lang: 'tr' },
  { phrase: 'PASLANMAZ CELIK', category: 'material', canonical: 'stainless_steel', lang: 'tr' },
  { phrase: 'STAINLESS STEEL', category: 'material', canonical: 'stainless_steel', lang: 'en' },
  { phrase: 'ZINC PLATED', category: 'surface', canonical: 'zinc_plated', lang: 'en' },
  { phrase: 'DOME HEAD', category: 'head_type', canonical: 'dome_head', lang: 'en' },
  { phrase: 'PAN HEAD', category: 'head_type', canonical: 'pan_head', lang: 'en' },
  { phrase: 'COUNTERSUNK', category: 'head_type', canonical: 'countersunk', lang: 'en' },
  { phrase: 'ACIK KANCA', category: 'construction', canonical: 'open_hook', lang: 'tr' },
  { phrase: 'PILATES SPOR ALETI', category: 'product_family', canonical: 'pilates_equipment', lang: 'tr' },
];

const LEXICAL_DICT: readonly [string, DescriptorCategory, string, 'tr' | 'en'][] = [
  ['VIDA', 'product_type', 'screw', 'tr'], ['SCREW', 'product_type', 'screw', 'en'],
  ['CIVATA', 'product_type', 'bolt', 'tr'], ['BOLT', 'product_type', 'bolt', 'en'],
  ['SOMUN', 'product_type', 'nut', 'tr'], ['NUT', 'product_type', 'nut', 'en'],
  ['PUL', 'product_type', 'washer', 'tr'], ['RONDELA', 'product_type', 'washer', 'tr'], ['WASHER', 'product_type', 'washer', 'en'],
  ['RULMAN', 'product_type', 'bearing', 'tr'], ['BEARING', 'product_type', 'bearing', 'en'],
  ['REFORMER', 'product_family', 'reformer', 'en'], ['CADILLAC', 'product_family', 'cadillac', 'en'],
  ['BARREL', 'product_family', 'barrel', 'en'], ['CHAIR', 'product_family', 'chair', 'en'],
  ['CELIK', 'material', 'steel', 'tr'], ['STEEL', 'material', 'steel', 'en'],
  ['ALUMINYUM', 'material', 'aluminium', 'tr'], ['ALUMINIUM', 'material', 'aluminium', 'en'],
  ['AHSAP', 'material', 'wood', 'tr'], ['WOOD', 'material', 'wood', 'en'], ['DERI', 'material', 'leather', 'tr'],
  ['GALVANIZ', 'surface', 'galvanized', 'tr'], ['GALVANIZED', 'surface', 'galvanized', 'en'],
  ['KROM', 'surface', 'chrome', 'tr'], ['CHROME', 'surface', 'chrome', 'en'], ['ZN', 'surface', 'zinc_plated', 'en'],
  ['SIYAH', 'color', 'black', 'tr'], ['BLACK', 'color', 'black', 'en'],
  ['BEYAZ', 'color', 'white', 'tr'], ['WHITE', 'color', 'white', 'en'], ['GRI', 'color', 'gray', 'tr'], ['GRAY', 'color', 'gray', 'en'],
  ['KATLANIR', 'construction', 'foldable', 'tr'], ['FOLDABLE', 'construction', 'foldable', 'en'],
  ['SABIT', 'construction', 'fixed', 'tr'], ['FIXED', 'construction', 'fixed', 'en'], ['AYARLANABILIR', 'construction', 'adjustable', 'tr'],
  ['BMB', 'head_type', 'dome_head', 'tr'], ['BOMBE', 'head_type', 'dome_head', 'tr'],
  ['YHB', 'head_type', 'countersunk', 'tr'], ['AKB', 'head_type', 'hex_head', 'tr'], ['IMBUS', 'head_type', 'socket_head', 'tr'],
  ['KUTU', 'packaging', 'box', 'tr'], ['BOX', 'packaging', 'box', 'en'],
  ['SET', 'packaging', 'set', 'en'], ['SETI', 'packaging', 'set', 'tr'], ['TAKIM', 'packaging', 'set', 'tr'],
  ['ADET', 'packaging', 'piece', 'tr'], ['PAKET', 'packaging', 'pack', 'tr'], ['POSETI', 'packaging', 'bag', 'tr'],
];

const STOPWORDS = new Set(['VE', 'ILE', 'ICIN', 'TIP', 'TIPI', 'BOY', 'ORTA', 'BUYUK', 'KUCUK', 'MM', 'CM', 'KG', 'LT']);

export function extractStructuredDescriptors(rawText: string): DescriptorExtractionResult {
  const folded = foldTurkishToAscii(rawText);
  const descriptors: TechnicalDescriptor[] = [];
  const consumed = new Set<string>();
  let remaining = folded;

  // 1. Compound phrases FIRST so multi-word technical identities are never split
  for (const rule of COMPOUND_RULES) {
    if (remaining.includes(rule.phrase)) {
      descriptors.push({
        canonicalValue: rule.canonical, originalExpression: rule.phrase, category: rule.category,
        normalizedValue: rule.canonical, language: rule.lang, source: 'catalog_dictionary',
        extractionMethod: 'compound_phrase', confidence: 0.96, verificationState: 'verified',
      });
      for (const tok of rule.phrase.split(/\s+/)) consumed.add(tok);
      remaining = remaining.replace(rule.phrase, ' ');
    }
  }

  // 2. Standards: DIN 912, ISO 7380, EN 10204
  for (const m of folded.matchAll(/\b(DIN|ISO|EN)\s*[- ]?(\d{2,5}[A-Z]?)\b/g)) {
    const val = `${m[1]}-${m[2]}`;
    descriptors.push({
      canonicalValue: val, originalExpression: m[0], category: 'standard', normalizedValue: val,
      language: 'code', source: 'regex_parser', extractionMethod: 'regex_spec', confidence: 0.97, verificationState: 'verified',
    });
    consumed.add(m[1]); consumed.add(m[2]);
  }

  // 3. Threads (M6, M8, M10) & Diameters (Ø12, Ø35) & Dimensions
  for (const m of folded.matchAll(/\b(M\d{1,2}(?:[.,]\d)?)\b/g)) {
    descriptors.push({
      canonicalValue: m[1], originalExpression: m[0], category: 'thread', normalizedValue: m[1],
      language: 'code', source: 'regex_parser', extractionMethod: 'regex_spec', confidence: 0.95, verificationState: 'verified',
    });
    consumed.add(m[1]);
  }
  for (const m of folded.matchAll(/Ø\s*(\d+(?:[.,]\d+)?)\s*(MM|CM)?\b/g)) {
    const val = `D${m[1].replace(',', '.')}${m[2] ?? 'MM'}`;
    descriptors.push({
      canonicalValue: val, originalExpression: m[0], category: 'diameter', normalizedValue: val,
      language: 'code', source: 'regex_parser', extractionMethod: 'regex_spec', confidence: 0.94, verificationState: 'verified',
    });
    consumed.add(m[0]);
  }

  // 4. Lexical dictionary tokens on remaining unconsumed text
  for (const [token, category, canonical, lang] of LEXICAL_DICT) {
    if (!consumed.has(token) && new RegExp(`\\b${token}\\b`).test(remaining)) {
      descriptors.push({
        canonicalValue: canonical, originalExpression: token, category, normalizedValue: canonical,
        language: lang, source: 'catalog_dictionary', extractionMethod: 'lexical_dict', confidence: 0.9, verificationState: 'verified',
      });
      consumed.add(token);
    }
  }

  // 5. Record unknown meaningful terms as candidate vocabulary instead of discarding
  const candidateUnknownTerms: TechnicalDescriptor[] = [];
  for (const tok of remaining.split(/[\s\-()/.,*]+/).filter(Boolean)) {
    if (tok.length < 3 || /^\d+$/.test(tok) || /^PP[A-Z0-9]+$/.test(tok) || consumed.has(tok) || STOPWORDS.has(tok)) continue;
    if (/^[A-Z]{3,}$/.test(tok)) {
      consumed.add(tok);
      candidateUnknownTerms.push({
        canonicalValue: tok.toLowerCase(), originalExpression: tok, category: 'variant',
        normalizedValue: tok.toLowerCase(), language: 'tr', source: 'unknown_observer',
        extractionMethod: 'candidate_unknown', confidence: 0.45, verificationState: 'candidate',
      });
    }
  }

  return { descriptors, candidateUnknownTerms };
}
