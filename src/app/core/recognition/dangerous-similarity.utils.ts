import type { MatchRiskLevel, StokKarti, TechnicalAttributeConflict } from '../../models';
import { parseTechnicalQueryAttributes } from '../aisrp/identity/normalizer.utils';
import { normalizeTurkishSearchText } from './weighted-ocr-distance.utils';

export interface ExtractedProductSpecs {
  standard?: string;
  diameter?: string;
  length?: string;
  dimensions?: string;
  material?: string;
  numericTokens: string[];
}

const STANDARD_RE = /\b(din\s*\d{3,5}|iso\s*\d{3,5}|en\s*\d{3,5})\b/i;
const MULTI_DIM_RE = /\b(\d+(?:[.,]\d+)?\s*[x*×]\s*\d+(?:[.,]\d+)?(?:\s*[x*×]\s*\d+(?:[.,]\d+)?)?)\b/i;
const METRIC_PAIR_RE = /\bm(\d{1,2})\s*[x*×]\s*(\d{1,4})\b/i;

export function extractProductSpecs(text: string): ExtractedProductSpecs {
  const norm = normalizeTurkishSearchText(text);
  const parsed = parseTechnicalQueryAttributes(text);
  const stdMatch = STANDARD_RE.exec(text);
  const standard = stdMatch ? stdMatch[1].replace(/\s+/g, '').toUpperCase() : undefined;

  let diameter = parsed.diameter;
  let length = parsed.length;
  const metric = METRIC_PAIR_RE.exec(text);
  if (metric) {
    diameter = `M${metric[1]}`;
    length = `${metric[2]}mm`;
  }

  const dimMatch = MULTI_DIM_RE.exec(text);
  const dimensions = dimMatch ? dimMatch[1].replace(/\s+/g, '').replace(/[×*]/g, 'x').toLowerCase() : undefined;
  const numericTokens = Array.from(new Set(norm.match(/\b\d+(?:\.\d+)?\b/g) ?? []));

  return { standard, diameter, length, dimensions, material: parsed.material, numericTokens };
}

/**
 * Compares two inventory items to detect technically distinct near-duplicates
 * (e.g. DIN933-M8X25 vs DIN933-M8X30, DIN933-M10X25, DIN934-M8).
 */
export function detectTechnicalAttributeConflicts(
  leftText: string,
  rightText: string
): TechnicalAttributeConflict[] {
  const a = extractProductSpecs(leftText);
  const b = extractProductSpecs(rightText);
  const conflicts: TechnicalAttributeConflict[] = [];

  if (a.standard && b.standard && a.standard !== b.standard) {
    conflicts.push({
      attribute: 'standard', leftValue: a.standard, rightValue: b.standard,
      severity: 'critical', message: `Standart farkı tespit edildi (${a.standard} ≠ ${b.standard})`
    });
  }
  if (a.diameter && b.diameter && a.diameter !== b.diameter) {
    conflicts.push({
      attribute: 'diameter', leftValue: a.diameter, rightValue: b.diameter,
      severity: 'critical', message: `Çap farkı tespit edildi (${a.diameter} ≠ ${b.diameter})`
    });
  }
  if (a.length && b.length && a.length !== b.length) {
    conflicts.push({
      attribute: 'length', leftValue: a.length, rightValue: b.length,
      severity: 'critical', message: `Uzunluk/ölçü farkı tespit edildi (${a.length} ≠ ${b.length})`
    });
  }
  if (a.dimensions && b.dimensions && a.dimensions !== b.dimensions) {
    conflicts.push({
      attribute: 'dimension', leftValue: a.dimensions, rightValue: b.dimensions,
      severity: 'high', message: `Boyut farkı tespit edildi (${a.dimensions} ≠ ${b.dimensions})`
    });
  }
  if (a.material && b.material && a.material !== b.material) {
    conflicts.push({
      attribute: 'material', leftValue: a.material, rightValue: b.material,
      severity: 'high', message: `Malzeme farkı tespit edildi (${a.material} ≠ ${b.material})`
    });
  }

  return conflicts;
}

export function evaluateNearDuplicateRisk(
  partA: StokKarti,
  partB: StokKarti
): { riskLevel: MatchRiskLevel; conflicts: TechnicalAttributeConflict[] } {
  const textA = `${partA.productCode} ${partA.productName} ${partA.specs ?? ''}`;
  const textB = `${partB.productCode} ${partB.productName} ${partB.specs ?? ''}`;
  const conflicts = detectTechnicalAttributeConflicts(textA, textB);

  if (conflicts.some(c => c.severity === 'critical')) {
    return { riskLevel: 'critical', conflicts };
  }
  if (conflicts.length > 0) {
    return { riskLevel: 'high', conflicts };
  }

  // Fallback check: codes identical except for numeric suffix/segment (e.g. PP001298 vs PP001299)
  const numsA = partA.productCode.match(/\d+/g)?.join('-') ?? '';
  const numsB = partB.productCode.match(/\d+/g)?.join('-') ?? '';
  const alphaA = partA.productCode.replace(/\d+/g, '').toUpperCase();
  const alphaB = partB.productCode.replace(/\d+/g, '').toUpperCase();
  if (alphaA && alphaA === alphaB && numsA && numsB && numsA !== numsB) {
    return {
      riskLevel: 'high',
      conflicts: [{
        attribute: 'numeric_segment', leftValue: numsA, rightValue: numsB,
        severity: 'high', message: `Sayısal kod segmenti farklı (${partA.productCode} ≠ ${partB.productCode})`
      }]
    };
  }

  return { riskLevel: 'low', conflicts: [] };
}

export function maxRiskLevel(a: MatchRiskLevel, b: MatchRiskLevel): MatchRiskLevel {
  const rank: Record<MatchRiskLevel, number> = { low: 0, medium: 1, high: 2, critical: 3 };
  return rank[a] >= rank[b] ? a : b;
}
