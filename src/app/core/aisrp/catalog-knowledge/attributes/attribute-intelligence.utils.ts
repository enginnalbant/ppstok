/** Phase 4: Technical attribute extraction, unit normalization, and variant differentiation. */
import { foldTurkishToAscii } from '../language-intelligence/name-intelligence.utils';

export type AttributeGroup = 'dimension' | 'diameter' | 'material' | 'surface' | 'color' | 'construction' | 'head_type' | 'packaging' | 'standard';

export { extractStructuredDescriptors, type DescriptorCategory, type DescriptorExtractionResult, type TechnicalDescriptor } from './technical-descriptor.utils';

export interface ExtractedAttribute {
  readonly group: AttributeGroup;
  readonly key: string;
  readonly rawExpression: string;
  readonly normalizedValue: string;
  readonly unit?: 'mm' | 'cm' | 'm';
}

export interface VariantProfile {
  readonly attributes: readonly ExtractedAttribute[];
  readonly signature: string;
}

const MATERIALS: readonly [string, string][] = [
  ['PASLANMAZ CELIK', 'stainless_steel'], ['STAINLESS STEEL', 'stainless_steel'],
  ['AHSAP', 'wood'], ['WOOD', 'wood'], ['SOLID', 'solid_wood'], ['METAL', 'metal'],
  ['CELIK', 'steel'], ['STEEL', 'steel'], ['ALUMINYUM', 'aluminium'], ['PLASTIK', 'plastic'], ['DERI', 'leather'],
];
const SURFACES: readonly [string, string][] = [
  ['GALVANIZ', 'galvanized'], ['GALVANIZED', 'galvanized'], ['ZN', 'zinc_plated'], ['ZINC PLATED', 'zinc_plated'],
  ['KROM', 'chrome'], ['CHROME', 'chrome'], ['BOYALI', 'painted'], ['KAPLAMA', 'coated'],
];
const COLORS: readonly [string, string][] = [
  ['SIYAH', 'black'], ['BLACK', 'black'], ['BEYAZ', 'white'], ['WHITE', 'white'],
  ['KIRMIZI', 'red'], ['SARI', 'yellow'], ['MAVI', 'blue'], ['YESIL', 'green'], ['GRI', 'gray'], ['KREM', 'cream'],
];
const CONSTRUCTIONS: readonly [string, string][] = [
  ['KATLANIR', 'foldable'], ['FOLDABLE', 'foldable'], ['SABIT', 'fixed'], ['ACIK KANCA', 'open_hook'], ['AYARLANABILIR', 'adjustable'],
];
const HEAD_TYPES: readonly [string, string][] = [
  ['BOMBE BASLI', 'dome'], ['DOME HEAD', 'dome'], ['HAVSA BASLI', 'countersunk'], ['COUNTERSUNK', 'countersunk'],
  ['SILINDIR BASLI', 'cylinder'], ['PAN HEAD', 'pan'], ['BMB', 'dome'], ['BOMBE', 'dome'], ['YHB', 'countersunk'], ['AKB', 'hex'], ['IMBUS', 'socket'],
];
const PACKAGINGS: readonly [string, string][] = [
  ['KUTU', 'box'], ['BOX', 'box'], ['SETI', 'set'], ['SET', 'set'], ['TAKIM', 'set'], ['PAKET', 'pack'], ['POSETI', 'bag'],
];

function toNum(raw: string): number {
  return Number(raw.replace(',', '.'));
}

function toMm(val: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u === 'cm') return Number((val * 10).toFixed(2));
  if (u === 'm') return Number((val * 1000).toFixed(2));
  return Number(val.toFixed(2));
}

export function extractTechnicalAttributes(rawText: string): ExtractedAttribute[] {
  const folded = foldTurkishToAscii(rawText);
  const attrs: ExtractedAttribute[] = [];

  for (const m of folded.matchAll(/\b(DIN|ISO|EN)\s*[- ]?(\d{2,5}[A-Z]?)\b/g)) {
    attrs.push({ group: 'standard', key: 'standard', rawExpression: m[0], normalizedValue: `${m[1]}-${m[2]}` });
  }

  // Thread + length: M8*80, M8X80, M6x25
  const threadRe = /\b(M\d+(?:[.,]\d+)?)\s*[*X]\s*(\d+(?:[.,]\d+)?)\b/g;
  for (const m of folded.matchAll(threadRe)) {
    attrs.push({ group: 'diameter', key: 'thread', rawExpression: m[0], normalizedValue: m[1], unit: 'mm' });
    attrs.push({ group: 'dimension', key: 'length', rawExpression: m[0], normalizedValue: String(toNum(m[2])), unit: 'mm' });
  }

  // Diameter: Ø35MM, Ø12
  const diaRe = /Ø\s*(\d+(?:[.,]\d+)?)\s*(MM|CM|M)?\b/g;
  for (const m of folded.matchAll(diaRe)) {
    const mm = toMm(toNum(m[1]), m[2] ?? 'mm');
    attrs.push({ group: 'diameter', key: 'diameter_mm', rawExpression: m[0], normalizedValue: String(mm), unit: 'mm' });
  }

  // 3D dimensions: 100*100*2CM, 12*8,5*11,5MM
  const dim3Re = /\b(\d+(?:[.,]\d+)?)\s*[*X]\s*(\d+(?:[.,]\d+)?)\s*[*X]\s*(\d+(?:[.,]\d+)?)\s*(MM|CM|M)?\b/g;
  for (const m of folded.matchAll(dim3Re)) {
    const u = m[4] ?? 'mm';
    const norm = [toMm(toNum(m[1]), u), toMm(toNum(m[2]), u), toMm(toNum(m[3]), u)].join('x');
    attrs.push({ group: 'dimension', key: 'dimensions_3d_mm', rawExpression: m[0], normalizedValue: norm, unit: 'mm' });
  }

  // 2D screw/plate dimensions: 3.5*16, 4*30 (skip if already matched as M-thread or 3D)
  if (!attrs.some((a) => a.key === 'length' || a.key === 'dimensions_3d_mm')) {
    const dim2Re = /\b(\d+(?:[.,]\d+)?)\s*[*X]\s*(\d+(?:[.,]\d+)?)\s*(MM|CM|M)?\b/g;
    for (const m of folded.matchAll(dim2Re)) {
      const u = m[3] ?? 'mm';
      const norm = `${toMm(toNum(m[1]), u)}x${toMm(toNum(m[2]), u)}`;
      attrs.push({ group: 'dimension', key: 'dimensions_2d_mm', rawExpression: m[0], normalizedValue: norm, unit: 'mm' });
    }
  }

  const pushLexical = (group: AttributeGroup, key: string, pairs: readonly [string, string][]) => {
    for (const [token, val] of pairs) {
      if (new RegExp(`\\b${token}\\b`).test(folded)) {
        attrs.push({ group, key, rawExpression: token, normalizedValue: val });
      }
    }
  };
  pushLexical('material', 'material', MATERIALS);
  pushLexical('surface', 'surface', SURFACES);
  pushLexical('color', 'color', COLORS);
  pushLexical('construction', 'construction', CONSTRUCTIONS);
  pushLexical('head_type', 'head_type', HEAD_TYPES);
  pushLexical('packaging', 'packaging', PACKAGINGS);
  return attrs;
}

export function buildVariantProfile(rawText: string): VariantProfile {
  const attributes = extractTechnicalAttributes(rawText);
  const signature = [...new Set(attributes.map((a) => `${a.key}=${a.normalizedValue}`))].sort().join('|');
  return { attributes, signature };
}

/** Returns true if two products have any differing technical attribute (must stay distinct). */
export function areVariantsDistinct(nameA: string, nameB: string): boolean {
  return buildVariantProfile(nameA).signature !== buildVariantProfile(nameB).signature;
}
