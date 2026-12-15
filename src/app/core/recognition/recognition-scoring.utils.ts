import type {
  MatchRiskLevel,
  RecognitionCandidate,
  RecognitionEvidenceItem,
  RecognitionObservationInput,
  RecognitionOperationContext
} from '../../models';
import { extractTrigrams, type CatalogRecognitionIndex } from './catalog-recognition-index.utils';
import { detectTechnicalAttributeConflicts, maxRiskLevel } from './dangerous-similarity.utils';
import { compactCodePreservingChars, computeWeightedOcrCodeMatch, normalizeTurkishSearchText } from './weighted-ocr-distance.utils';

const LABELED_CODE_RE = /(?:ürün\s*kodu|urun\s*kodu|stok\s*kodu|kod|sku|ref|p\/n)\s*[:#=\-]?\s*([A-Z0-9ÇĞİÖŞÜ][A-Z0-9ÇĞİÖŞÜ\-_./]{1,28})/gi;
const ALPHANUM_CODE_RE = /\b(?=[A-Z0-9\-_./]{3,24}\b)(?:[A-Z]{1,6}[-_./]?\d{2,10}[A-Z0-9\-_]*|\d{2,6}[-_/][A-Z0-9]{2,10})\b/gi;

export function extractObservationCodes(obs: RecognitionObservationInput, barcodePrefix: string): string[] {
  const out = new Set<string>();
  const add = (val: string) => { const c = val.trim(); if (c.length >= 2) out.add(c); };
  const rawCode = (obs.productCodeText || '').trim();
  const rawOcr = (obs.ocrText || '').trim();
  const rawBc = (obs.barcodeValue || '').trim();
  if (rawCode && !/\s/.test(rawCode) && rawCode.length <= 28) add(rawCode);
  for (const text of [rawCode, rawOcr]) {
    for (const m of text.matchAll(LABELED_CODE_RE)) if (m[1]) add(m[1]);
    for (const m of text.matchAll(ALPHANUM_CODE_RE)) if (m[0]) add(m[0]);
  }
  const upperPrefix = (barcodePrefix || 'INV-').trim().toUpperCase();
  if (rawBc.toUpperCase().startsWith(`${upperPrefix}PA-`)) add(rawBc.slice(upperPrefix.length + 3));
  else if (rawBc && !/^\d{8,14}$/.test(rawBc)) add(rawBc);
  return Array.from(out);
}

export function collectFuzzyAndNameEvidence(
  codes: readonly string[],
  ocrCombined: string,
  index: CatalogRecognitionIndex,
  exactCodeActiveIds: readonly string[],
  addEvidence: (partId: string, item: RecognitionEvidenceItem) => void
): void {
  const trigramCounts = new Map<string, number>();
  for (const rawCode of codes) {
    if (compactCodePreservingChars(rawCode).length < 4) continue;
    for (const tg of extractTrigrams(rawCode)) {
      for (const id of index.byCodeTrigram.get(tg) ?? []) trigramCounts.set(id, (trigramCounts.get(id) ?? 0) + 1);
    }
  }
  const topFuzzyIds = Array.from(trigramCounts.entries())
    .filter(([id]) => !exactCodeActiveIds.includes(id))
    .sort((a, b) => b[1] - a[1]).slice(0, 20).map(([id]) => id);
  for (const id of topFuzzyIds) {
    const entry = index.byId.get(id);
    if (!entry || entry.part.archived) continue;
    let bestSim = 0; let bestRaw = ''; let highRisk = false;
    for (const rawCode of codes) {
      const m = computeWeightedOcrCodeMatch(rawCode, entry.part.productCode);
      if (m.similarity > bestSim) { bestSim = m.similarity; bestRaw = rawCode; highRisk = m.hasHighRiskSubstitution; }
    }
    if (bestSim >= 0.78) {
      addEvidence(id, {
        type: 'ocr_weighted_code', group: 'ocr_code', source: 'tesseract',
        rawValue: bestRaw, normalizedValue: entry.canonicalCode,
        score: Math.round(bestSim * (highRisk ? 86 : 92)), verified: false,
        detail: `Ürün kodu benzerliği: ${Math.round(bestSim * 100)}% (${bestRaw} → ${entry.part.productCode})`
      });
    }
  }
  const nameTokens = Array.from(new Set(normalizeTurkishSearchText(ocrCombined).split(' ').filter(t => t.length >= 3)));
  if (nameTokens.length === 0) return;
  const tokenHits = new Map<string, number>();
  for (const tok of nameTokens) {
    for (const id of index.byNameToken.get(tok) ?? []) tokenHits.set(id, (tokenHits.get(id) ?? 0) + 1);
  }
  for (const [id, hits] of tokenHits.entries()) {
    const entry = index.byId.get(id);
    if (!entry || entry.part.archived || entry.nameTokens.length === 0) continue;
    const ratio = hits / Math.max(entry.nameTokens.length, nameTokens.length);
    if (ratio >= 0.5 && hits >= 2) {
      addEvidence(id, {
        type: 'product_name_tokens', group: 'ocr_name', source: 'tesseract',
        rawValue: ocrCombined.slice(0, 60), normalizedValue: entry.part.productName,
        score: Math.min(88, Math.round(62 + ratio * 28)), verified: false,
        detail: `Ürün adı benzerliği: ${Math.round(ratio * 100)}%`
      });
    }
  }
}

/**
 * Aggregates independent evidence groups per candidate (taking max within correlated groups
 * so e.g. OCR code + OCR fuzzy from the same OCR text never double-count), applies soft
 * context ranking boosts, flags hard-scope conflicts, and runs technical attribute checks.
 */
export function scoreAndRankCandidates(
  evidenceByPart: Map<string, RecognitionEvidenceItem[]>,
  index: CatalogRecognitionIndex,
  obs: RecognitionObservationInput,
  ocrCombined: string,
  context: RecognitionOperationContext
): RecognitionCandidate[] {
  const allowedSet = context.allowedPartIds ? new Set(context.allowedPartIds) : null;
  const candidates: RecognitionCandidate[] = [];

  for (const [partId, evs] of evidenceByPart.entries()) {
    const entry = index.byId.get(partId);
    if (!entry) continue;
    const byGroup = new Map<string, RecognitionEvidenceItem>();
    for (const ev of evs) {
      const prev = byGroup.get(ev.group);
      if (!prev || ev.score > prev.score) byGroup.set(ev.group, ev);
    }
    const grouped = Array.from(byGroup.values()).sort((a, b) => b.score - a.score);
    const primaryScore = grouped[0]?.score ?? 0;
    const corroborationBonus = grouped.length >= 2 ? Math.min(4, (grouped.length - 1) * 2) : 0;
    const outOfContextScope = Boolean(allowedSet && context.hardScopeRestrict && !allowedSet.has(partId));
    const contextBoost = outOfContextScope
      ? 0
      : (allowedSet?.has(partId) ? 2 : 0) +
        (context.preferredSupplierId && entry.part.targetCariId === context.preferredSupplierId ? 2 : 0) +
        (context.locationId && entry.part.defaultLocationId === context.locationId ? 2 : 0);
    const qualityPenalty =
      typeof obs.imageQualityScore === 'number' &&
      obs.imageQualityScore < 0.4 &&
      !grouped.some(g => g.group === 'barcode_decode')
        ? 8 : 0;

    let riskLevel: MatchRiskLevel = 'low';
    const riskReasons: string[] = [];
    if (ocrCombined) {
      const specConflicts = detectTechnicalAttributeConflicts(
        ocrCombined,
        `${entry.part.productCode} ${entry.part.productName} ${entry.part.specs ?? ''}`
      );
      for (const sc of specConflicts) {
        riskLevel = maxRiskLevel(riskLevel, sc.severity);
        riskReasons.push(sc.message);
      }
    }

    const penalty = riskLevel === 'critical' ? 12 : 0;
    const confidence = Math.max(0, Math.min(100, Math.round(primaryScore + corroborationBonus + contextBoost - qualityPenalty - penalty)));
    candidates.push({
      part: entry.part,
      confidence,
      barcodeScore: byGroup.get('barcode_decode')?.score ?? 0,
      productCodeScore: byGroup.get('ocr_code')?.score ?? 0,
      productNameScore: byGroup.get('ocr_name')?.score ?? 0,
      supplierRefScore: byGroup.get('supplier_ref')?.score ?? 0,
      contextScore: outOfContextScope ? 0 : 80 + contextBoost * 5,
      riskLevel,
      riskReasons,
      evidences: grouped,
      explanation: grouped.map(g => g.detail).join(' + '),
      outOfContextScope
    });
  }

  candidates.sort((a, b) => b.confidence - a.confidence || (a.outOfContextScope ? 1 : 0) - (b.outOfContextScope ? 1 : 0));
  return candidates;
}
