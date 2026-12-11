import type {
  PiExtractedAttribute,
  PiExtractedExpression,
  PiProductAnalysis,
  PiProductInput,
  PiTerminologyRule
} from '../../../models';
import { BASE_TERMINOLOGY_RULES, normalizePiText } from './pi-terminology';

export function detectPiLanguage(raw: string): 'tr' | 'en' | 'mixed-tr-en' | 'unknown' {
  const lower = (raw || '').toLowerCase();
  const hasTrChars = /[çğıöşüÇĞİÖŞÜ]/.test(raw || '');
  const hasTrWords = ['vida', 'somun', 'pul', 'basli', 'celik', 'ahsap', 'yay', 'seti', 'rulman', 'profil'].some(w =>
    lower.includes(w)
  );
  const hasEnWords = ['screw', 'nut', 'washer', 'stainless', 'steel', 'spring', 'reformer', 'pan head', 'bearing'].some(
    w => lower.includes(w)
  );
  if ((hasTrChars || hasTrWords) && hasEnWords) return 'mixed-tr-en';
  if (hasTrChars || hasTrWords) return 'tr';
  if (hasEnWords) return 'en';
  return 'unknown';
}

function inferIdentity(norm: string, rules: PiTerminologyRule[]): { identity: string; family: string } | null {
  if (/\b(yay seti|spring set)\b/.test(norm) || (/\b(yay|spring)\b/.test(norm) && norm.includes('reformer'))) {
    return { identity: 'Accessory Spring', family: 'Pilates Equipment' };
  }
  if (norm.includes('cadillac')) {
    return { identity: 'Cadillac Reformer', family: 'Pilates Equipment' };
  }
  const tokens = norm.split(' ');
  const verifiedIdentityRules = rules.filter(r => r.semanticType === 'IDENTITY' && r.status === 'VERIFIED');
  for (const rule of verifiedIdentityRules) {
    if (rule.alias.includes(' ') ? norm.includes(rule.alias) : tokens.includes(rule.alias)) {
      return { identity: rule.canonical, family: rule.family };
    }
  }
  return null;
}

function extractStandardsAndDimensions(
  norm: string,
  attributes: PiExtractedAttribute[],
  expressions: PiExtractedExpression[]
): void {
  const stdMatches = norm.matchAll(/\b(din|iso)\s*(\d{2,5})\b/g);
  for (const m of stdMatches) {
    const val = `${m[1].toUpperCase()} ${m[2]}`;
    if (!attributes.some(a => a.key === 'standard' && a.value === val)) {
      attributes.push({ key: 'standard', value: val, confidence: 0.99, provenance: 'regex:standard-code' });
      expressions.push({ text: val, semanticType: 'STANDARD', canonical: val, confidence: 0.99 });
    }
  }

  const mxnMatches = norm.matchAll(/\bm(\d{1,2})\s*x\s*(\d{1,4})\b/g);
  for (const m of mxnMatches) {
    const dia = `M${m[1]}`;
    const len = m[2];
    attributes.push({ key: 'diameter', value: dia, unit: 'mm', confidence: 0.98, provenance: 'regex:metric-mxn' });
    attributes.push({ key: 'length', value: len, unit: 'mm', confidence: 0.98, provenance: 'regex:metric-mxn' });
    expressions.push({ text: `${dia}x${len}`, semanticType: 'DIMENSION', canonical: `${dia}x${len}`, confidence: 0.98 });
  }

  if (!attributes.some(a => a.key === 'diameter')) {
    const mOnly = norm.match(/\bm(\d{1,2})\b/);
    if (mOnly) {
      attributes.push({
        key: 'diameter',
        value: `M${mOnly[1]}`,
        unit: 'mm',
        confidence: 0.96,
        provenance: 'regex:metric-m'
      });
    }
  }
}

export function analyzePiProduct(
  input: PiProductInput,
  customRules: PiTerminologyRule[] = BASE_TERMINOLOGY_RULES
): PiProductAnalysis {
  const normName = normalizePiText(input.productName);
  const normDesc = normalizePiText(input.description || '');
  const combined = normDesc ? `${normName} ${normDesc}` : normName;

  const expressions: PiExtractedExpression[] = [];
  const attributes: PiExtractedAttribute[] = [];
  let subtype: string | null = null;

  const activeRules = customRules.filter(r => r.status === 'VERIFIED');
  for (const rule of activeRules) {
    if (rule.semanticType === 'IDENTITY') continue;
    if (combined.includes(rule.alias)) {
      expressions.push({
        text: rule.alias,
        semanticType: rule.semanticType,
        canonical: rule.canonical,
        confidence: 0.95
      });
      if (rule.semanticType === 'SUBTYPE' && !subtype) {
        subtype = rule.canonical;
      } else if (rule.semanticType === 'MATERIAL' && !attributes.some(a => a.key === 'material')) {
        attributes.push({ key: 'material', value: rule.canonical, confidence: 0.95, provenance: 'terminology:compound' });
      } else if (rule.semanticType === 'SURFACE' && !attributes.some(a => a.key === 'surface_treatment')) {
        attributes.push({ key: 'surface_treatment', value: rule.canonical, confidence: 0.93, provenance: 'terminology:compound' });
      }
    }
  }

  extractStandardsAndDimensions(combined, attributes, expressions);

  const nameId = inferIdentity(normName, activeRules);
  const descId = normDesc ? inferIdentity(normDesc, activeRules) : null;
  const hasContextConflict = Boolean(nameId && descId && nameId.identity !== descId.identity);
  const conflictReason = hasContextConflict
    ? `Ürün adı '${nameId!.identity}' kimliğini gösterirken teknik açıklama '${descId!.identity}' kimliğini işaret ediyor.`
    : null;

  const resolved = nameId ?? descId ?? { identity: 'Unknown Product', family: 'Unclassified' };

  const stopWords = new Set(['din', 'iso', 'combo', 'siyah', 'black', 'seti', 'set', 'tipi', 'kalite', 'adet']);
  const unknownTerms = normName
    .split(' ')
    .filter(tok => {
      if (tok.length <= 2 || /^\d+$/.test(tok) || /^m\d+(x\d+)?$/.test(tok) || stopWords.has(tok)) return false;
      return !activeRules.some(r => r.alias.includes(tok));
    });

  return {
    productId: input.productId,
    originalName: input.productName,
    normalizedName: normName,
    detectedLanguage: detectPiLanguage(input.productName),
    productIdentity: resolved.identity,
    productFamily: resolved.family,
    productSubtype: subtype,
    expressions,
    attributes,
    unknownTerms,
    hasContextConflict,
    conflictReason
  };
}
