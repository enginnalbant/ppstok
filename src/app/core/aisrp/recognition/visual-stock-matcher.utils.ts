/**
 * Authoritative Sequential Priority Visual Stock Matcher (Phase 4).
 * Uses multi-value catalog index (ZERO last-write-wins), flags duplicate active identifiers
 * as AMBIGUOUS_MATCH, blocks ARCHIVED_MATCH, and stops immediately on unique Priority 1 -> 2 -> 3 match.
 */
import type { StokKarti } from '../../../models';
import { isNonIdentifyingBarcode } from '../vision/barcopro-label-layout.utils';
import { canonicalSku, extractAurolisStockCode, generateOcrCodeCandidates, scoreNameSimilarity } from './visual-signal-parser.utils';
import { buildVisualCatalogIndex, deduplicateCanonicalParts, gtin14Key, uniquePartsById } from './visual-catalog-index.utils';

export interface VisualLabelObservation {
  readonly codeText?: string; readonly nameText?: string; readonly barcodeValue?: string; readonly rawFrameText?: string;
  readonly layoutDetected?: boolean; readonly detectedRegionCount?: number;
  readonly passUsed?: 'roi' | 'full_frame' | 'rotated' | 'barcode_only';
  readonly ocrConfidence?: number; readonly ocrWorkerInitMs?: number; readonly labelLocalizeMs?: number;
  readonly durationMs?: number; readonly ocrError?: string; readonly timestampMs: number;
}
export type VisualMatchTier = 'high' | 'medium' | 'low' | 'conflict' | 'no_match';
export type VisualMatchStage = 'barcode' | 'code' | 'name' | 'none';
export type VisualOutcomeCode =
  | 'EXACT_MATCH' | 'PROBABLE_MATCH' | 'AMBIGUOUS_MATCH' | 'CONFLICT_DETECTED'
  | 'ARCHIVED_MATCH' | 'LOW_CONFIDENCE_UNMATCHED' | 'INVALID_INPUT' | 'NO_MATCH';

export interface VisualStockCandidate {
  readonly product: StokKarti; readonly score: number;
  readonly matchedSignals: readonly ('code' | 'barcode' | 'name' | 'ocr_code')[]; readonly evidence: readonly string[];
}
export interface VisualMatchResult {
  readonly tier: VisualMatchTier; readonly outcome?: VisualOutcomeCode; readonly matchedStage?: VisualMatchStage;
  readonly skippedStages?: readonly ('stock_code' | 'product_name')[];
  readonly selected: StokKarti | null; readonly candidates: readonly VisualStockCandidate[];
  readonly autoSelectAllowed: boolean; readonly hasConflict: boolean;
  readonly extractedCode: string | null; readonly extractedName: string | null;
  readonly validBarcode: string | null; readonly explanation: string;
}

function rankByProductName(extractedName: string, products: readonly StokKarti[]): Array<{ product: StokKarti; score: number }> {
  if (extractedName.length < 4) return [];
  const hits: Array<{ product: StokKarti; score: number }> = [];
  for (const p of products) {
    if (p.archived) continue;
    const s = scoreNameSimilarity(extractedName, p.productName);
    if (s >= 0.70) hits.push({ product: p, score: s });
  }
  return hits.sort((a, b) => b.score - a.score);
}

function buildReviewResult(
  outcome: 'AMBIGUOUS_MATCH' | 'ARCHIVED_MATCH', stage: VisualMatchStage, hits: readonly StokKarti[],
  signal: 'barcode' | 'code', evidence: string, explanation: string,
  extractedCode: string | null, extractedName: string | null, validBarcode: string | null
): VisualMatchResult {
  return {
    tier: outcome === 'ARCHIVED_MATCH' ? 'conflict' : 'medium', outcome, matchedStage: stage,
    selected: null, autoSelectAllowed: false, hasConflict: true, extractedCode, extractedName, validBarcode,
    candidates: hits.map(p => ({ product: p, score: outcome === 'ARCHIVED_MATCH' ? 0.8 : 0.9, matchedSignals: [signal], evidence: [evidence] })),
    explanation,
  };
}

export function matchVisualStockObservation(
  obs: VisualLabelObservation,
  products: readonly StokKarti[],
  approvedAliases: ReadonlyMap<string, string> = new Map()
): VisualMatchResult {
  const { byPrimaryCode, byCode, byBarcode, archivedByCode, archivedByBarcode } = buildVisualCatalogIndex(products);
  const rawBc = obs.barcodeValue?.trim() ?? '';
  const invPaCode = /^INV-PA-(.+)$/i.exec(rawBc)?.[1]?.trim() ?? '';
  const validBarcode = rawBc && !isNonIdentifyingBarcode(rawBc) ? canonicalSku(rawBc) : null;
  const extractedCode = extractAurolisStockCode(obs.codeText) ?? extractAurolisStockCode(obs.rawFrameText) ?? (invPaCode ? canonicalSku(invPaCode) : null);
  const extractedName = (obs.nameText ?? '').trim() || null;

  // PRIORITY 1: Product Barcode -> exact primary productCode -> secondary SKU/MPN/alias
  if (validBarcode) {
    const aliasCode = approvedAliases.get(validBarcode);
    const directBc = deduplicateCanonicalParts([...(byBarcode.get(validBarcode) ?? []), ...(byBarcode.get(gtin14Key(validBarcode)) ?? [])]);
    const primaryCode = directBc.length > 0 ? directBc : deduplicateCanonicalParts([...(byPrimaryCode.get(validBarcode) ?? []), ...(invPaCode ? (byPrimaryCode.get(canonicalSku(invPaCode)) ?? []) : [])]);
    const hits = primaryCode.length > 0 ? primaryCode : deduplicateCanonicalParts([...(byCode.get(validBarcode) ?? []), ...(aliasCode ? (byCode.get(aliasCode) ?? []) : [])]);
    if (hits.length > 1) return buildReviewResult('AMBIGUOUS_MATCH', 'barcode', hits, 'barcode', `Çift tanımlı barkod: ${validBarcode}`, `Belirsiz eşleşme: "${validBarcode}" barkodu ${hits.length} aktif stok kartında kayıtlı — lütfen seçin.`, extractedCode, extractedName, validBarcode);
    if (hits.length === 1) {
      return {
        tier: 'high', outcome: 'EXACT_MATCH', matchedStage: 'barcode', skippedStages: ['stock_code', 'product_name'],
        selected: hits[0], autoSelectAllowed: true, hasConflict: false, extractedCode, extractedName, validBarcode,
        candidates: [{ product: hits[0], score: 0.99, matchedSignals: ['barcode'], evidence: [`1. Barkod tekil eşleşti: ${validBarcode}`] }],
        explanation: `${hits[0].productCode} — Barkod ile anında eşleşti (${validBarcode})`,
      };
    }
    const archBc = uniquePartsById([...(archivedByBarcode.get(validBarcode) ?? []), ...(archivedByBarcode.get(gtin14Key(validBarcode)) ?? []), ...(archivedByCode.get(validBarcode) ?? [])]);
    if (archBc.length > 0 && !extractedCode) return buildReviewResult('ARCHIVED_MATCH', 'barcode', archBc, 'barcode', 'Arşivlenmiş ürün kaydı', `Uyarı: ${archBc[0].productCode} arşivlenmiş bir stok kartıdır — normal stok işlemi engellendi.`, extractedCode, extractedName, validBarcode);
  }

  // PRIORITY 2: Stock Code (exact productCode first, then SKU / MPN / Alias)
  if (extractedCode) {
    const aliasCode = approvedAliases.get(extractedCode);
    const primaryHits = deduplicateCanonicalParts(byPrimaryCode.get(extractedCode) ?? []);
    const exactHits = primaryHits.length > 0 ? primaryHits : deduplicateCanonicalParts([...(byCode.get(extractedCode) ?? []), ...(aliasCode ? (byCode.get(aliasCode) ?? []) : [])]);
    if (exactHits.length > 1) return buildReviewResult('AMBIGUOUS_MATCH', 'code', exactHits, 'code', `Çift tanımlı stok kodu: ${extractedCode}`, `Belirsiz stok kodu: "${extractedCode}" birden fazla aktif kartta kayıtlı — lütfen seçin.`, extractedCode, extractedName, validBarcode);
    if (exactHits.length === 1) {
      return {
        tier: 'high', outcome: 'EXACT_MATCH', matchedStage: 'code', skippedStages: ['product_name'],
        selected: exactHits[0], autoSelectAllowed: true, hasConflict: false, extractedCode, extractedName, validBarcode,
        candidates: [{ product: exactHits[0], score: 0.98, matchedSignals: ['code'], evidence: [`2. Stok kodu tam eşleşti: ${exactHits[0].productCode}`] }],
        explanation: `${exactHits[0].productCode} — Stok kodu ile eşleşti`,
      };
    }
    const archCode = archivedByCode.get(extractedCode) ?? [];
    if (archCode.length > 0) return buildReviewResult('ARCHIVED_MATCH', 'code', archCode, 'code', 'Arşivlenmiş ürün kaydı', `Uyarı: ${archCode[0].productCode} arşivlenmiş bir stok kartıdır — normal stok işlemi engellendi.`, extractedCode, extractedName, validBarcode);
    const ocrHits = deduplicateCanonicalParts(generateOcrCodeCandidates(extractedCode).slice(1).flatMap(alt => byCode.get(alt) ?? []));
    if (ocrHits.length === 1) {
      const cand = ocrHits[0];
      const topName = extractedName ? rankByProductName(extractedName, products)[0] : undefined;
      if (topName && topName.score >= 0.88 && topName.product.id !== cand.id && scoreNameSimilarity(extractedName!, cand.productName) < 0.5) {
        return {
          tier: 'conflict', outcome: 'CONFLICT_DETECTED', matchedStage: 'none', selected: null, autoSelectAllowed: false, hasConflict: true,
          extractedCode, extractedName, validBarcode,
          candidates: [
            { product: cand, score: 0.72, matchedSignals: ['ocr_code'], evidence: [`OCR düzeltme adayı: ${cand.productCode}`] },
            { product: topName.product, score: topName.score, matchedSignals: ['name'], evidence: [`Okunan ürün adı: ${extractedName}`] },
          ],
          explanation: `OCR düzeltme adayı (${cand.productCode}) ile ürün adı (${topName.product.productCode}) uyuşmuyor; onay gerekli.`,
        };
      }
      const nameAligned = Boolean(extractedName && scoreNameSimilarity(extractedName, cand.productName) >= 0.65);
      const allowAuto = nameAligned || (obs.ocrConfidence ?? 80) >= 75;
      return {
        tier: allowAuto ? 'high' : 'medium', outcome: allowAuto ? 'PROBABLE_MATCH' : 'AMBIGUOUS_MATCH', matchedStage: 'code', skippedStages: ['product_name'],
        selected: allowAuto ? cand : null, autoSelectAllowed: allowAuto, hasConflict: false, extractedCode, extractedName, validBarcode,
        candidates: [{ product: cand, score: nameAligned ? 0.96 : 0.86, matchedSignals: nameAligned ? ['ocr_code', 'name'] : ['ocr_code'], evidence: [`2. Stok kodu OCR düzeltmesi: ${extractedCode} → ${cand.productCode}`] }],
        explanation: allowAuto ? `${cand.productCode} — Stok kodu (OCR düzeltme) ile eşleşti` : `Olası OCR stok kodu (${cand.productCode}) — lütfen onaylayın.`,
      };
    }
  }

  // PRIORITY 3: Product Name Fallback
  const nameMatches = extractedName ? rankByProductName(extractedName, products) : [];
  const topName = nameMatches[0];
  if (topName) {
    const second = nameMatches[1];
    const queryWords = extractedName!.split(/[\s\-()/]+/).filter(w => w.length >= 2).length;
    const clearWinner = (topName.score >= 0.96 && (!second || topName.score - second.score >= 0.05))
      || (queryWords >= 2 && topName.score >= 0.85 && (!second || topName.score - second.score >= 0.10));
    const candidates: VisualStockCandidate[] = nameMatches.slice(0, 5).map(m => ({ product: m.product, score: m.score, matchedSignals: ['name'], evidence: [`3. Ürün adı eşleşmesi (%${Math.round(m.score * 100)})`] }));
    return {
      tier: clearWinner ? 'high' : 'medium', outcome: clearWinner ? 'PROBABLE_MATCH' : 'AMBIGUOUS_MATCH', matchedStage: 'name',
      selected: clearWinner ? topName.product : null, autoSelectAllowed: clearWinner, hasConflict: false, extractedCode, extractedName, validBarcode, candidates,
      explanation: clearWinner ? `${topName.product.productCode} — Ürün adı ile eşleşti` : 'Birden fazla benzer ürün adı bulundu; lütfen doğru ürünü seçin.',
    };
  }

  const invalidBc = Boolean(rawBc && isNonIdentifyingBarcode(rawBc));
  return {
    tier: 'no_match', outcome: invalidBc ? 'INVALID_INPUT' : 'NO_MATCH', matchedStage: 'none', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false,
    extractedCode, extractedName, validBarcode,
    explanation: invalidBc ? `Barkod ("${rawBc}") tekil tanımlayıcı değil; stok kodu yedeğine geçildi.` : 'Barkod eşleşmedi; stok kodu veya ürün adı bekleniyor.',
  };
}
