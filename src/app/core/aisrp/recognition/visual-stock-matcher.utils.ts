/**
 * Strict Sequential Priority 1-Signal Visual Stock Matcher (Phase VI).
 * Priority Order: 1. Product Barcode -> 2. Stock Code -> 3. Product Name.
 * Stops IMMEDIATELY upon a single valid, unique identifier match without requiring
 * three-signal cross-validation. OCR-corrected (non-exact) guesses carry explicit confidence
 * and require confirmation when ambiguous or contradicted.
 */
import type { StokKarti } from '../../../models';
import { isNonIdentifyingBarcode } from '../vision/barcopro-label-layout.utils';
import { canonicalSku, extractAurolisStockCode, generateOcrCodeCandidates, scoreNameSimilarity } from './visual-signal-parser.utils';

export interface VisualLabelObservation {
  readonly codeText?: string; readonly nameText?: string; readonly barcodeValue?: string; readonly rawFrameText?: string;
  readonly layoutDetected?: boolean; readonly detectedRegionCount?: number;
  readonly passUsed?: 'roi' | 'full_frame' | 'rotated' | 'barcode_only';
  readonly ocrConfidence?: number; readonly ocrWorkerInitMs?: number; readonly labelLocalizeMs?: number;
  readonly durationMs?: number; readonly ocrError?: string; readonly timestampMs: number;
}
export type VisualMatchTier = 'high' | 'medium' | 'low' | 'conflict' | 'no_match';
export type VisualMatchStage = 'barcode' | 'code' | 'name' | 'none';
export interface VisualStockCandidate {
  readonly product: StokKarti; readonly score: number;
  readonly matchedSignals: readonly ('code' | 'barcode' | 'name' | 'ocr_code')[]; readonly evidence: readonly string[];
}
export interface VisualMatchResult {
  readonly tier: VisualMatchTier; readonly matchedStage?: VisualMatchStage;
  readonly skippedStages?: readonly ('stock_code' | 'product_name')[];
  readonly selected: StokKarti | null; readonly candidates: readonly VisualStockCandidate[];
  readonly autoSelectAllowed: boolean; readonly hasConflict: boolean;
  readonly extractedCode: string | null; readonly extractedName: string | null;
  readonly validBarcode: string | null; readonly explanation: string;
}

const gtinKey = (v: string): string => (/^\d{8,14}$/.test(v) ? v.padStart(14, '0') : v);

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

export function matchVisualStockObservation(
  obs: VisualLabelObservation,
  products: readonly StokKarti[],
  approvedAliases: ReadonlyMap<string, string> = new Map()
): VisualMatchResult {
  const byCode = new Map<string, StokKarti>();
  const byBarcode = new Map<string, StokKarti>();
  for (const p of products) {
    if (p.archived) continue;
    if (p.productCode) byCode.set(canonicalSku(p.productCode), p);
    if (p.sku) byCode.set(canonicalSku(p.sku), p);
    if (p.barcode && !isNonIdentifyingBarcode(p.barcode)) {
      const bc = canonicalSku(p.barcode);
      byBarcode.set(bc, p);
      byBarcode.set(gtinKey(bc), p);
    }
  }

  const rawBc = obs.barcodeValue?.trim() ?? '';
  const invPaCode = /^INV-PA-(.+)$/i.exec(rawBc)?.[1]?.trim() ?? '';
  const validBarcode = rawBc && !isNonIdentifyingBarcode(rawBc) ? canonicalSku(rawBc) : null;
  const extractedCode = extractAurolisStockCode(obs.codeText) ?? extractAurolisStockCode(obs.rawFrameText) ?? (invPaCode ? canonicalSku(invPaCode) : null);
  const extractedName = (obs.nameText ?? '').trim() || null;

  // PRIORITY 1: Product Barcode (GTIN-14 / Exact / INV-PA / Approved Alias) -> STOP IMMEDIATELY
  if (validBarcode) {
    const barcodeHit = byBarcode.get(validBarcode)
      ?? byBarcode.get(gtinKey(validBarcode))
      ?? byCode.get(validBarcode)
      ?? (invPaCode ? byCode.get(canonicalSku(invPaCode)) : undefined)
      ?? (approvedAliases.has(validBarcode) ? byCode.get(approvedAliases.get(validBarcode)!) : undefined);
    if (barcodeHit) {
      return {
        tier: 'high', matchedStage: 'barcode', skippedStages: ['stock_code', 'product_name'],
        selected: barcodeHit, autoSelectAllowed: true, hasConflict: false,
        extractedCode, extractedName, validBarcode,
        candidates: [{ product: barcodeHit, score: 0.99, matchedSignals: ['barcode'], evidence: [`1. Barkod tekil eşleşti: ${validBarcode}`] }],
        explanation: `${barcodeHit.productCode} — Barkod ile anında eşleşti (${validBarcode})`,
      };
    }
  }

  // PRIORITY 2: Stock Code (Exact or Approved Alias -> STOP; OCR-corrected requires confidence/non-contradiction)
  if (extractedCode) {
    const exactHit = byCode.get(extractedCode)
      ?? (approvedAliases.has(extractedCode) ? byCode.get(approvedAliases.get(extractedCode)!) : undefined);
    if (exactHit) {
      return {
        tier: 'high', matchedStage: 'code', skippedStages: ['product_name'],
        selected: exactHit, autoSelectAllowed: true, hasConflict: false,
        extractedCode, extractedName, validBarcode,
        candidates: [{ product: exactHit, score: 0.98, matchedSignals: ['code'], evidence: [`2. Stok kodu tam eşleşti: ${exactHit.productCode}`] }],
        explanation: `${exactHit.productCode} — Stok kodu ile eşleşti`,
      };
    }

    const ocrHits = generateOcrCodeCandidates(extractedCode).slice(1).map(alt => byCode.get(alt)).filter((p): p is StokKarti => Boolean(p));
    const uniqueOcrHits = [...new Map(ocrHits.map(p => [p.id, p])).values()];
    if (uniqueOcrHits.length === 1) {
      const candidate = uniqueOcrHits[0];
      const nameMatches = extractedName ? rankByProductName(extractedName, products) : [];
      const topName = nameMatches[0];
      if (topName && topName.score >= 0.88 && topName.product.id !== candidate.id && scoreNameSimilarity(extractedName!, candidate.productName) < 0.5) {
        return {
          tier: 'conflict', matchedStage: 'none', selected: null, autoSelectAllowed: false, hasConflict: true,
          extractedCode, extractedName, validBarcode,
          candidates: [
            { product: candidate, score: 0.72, matchedSignals: ['ocr_code'], evidence: [`OCR düzeltme adayı: ${candidate.productCode}`] },
            { product: topName.product, score: topName.score, matchedSignals: ['name'], evidence: [`Okunan ürün adı: ${extractedName}`] },
          ],
          explanation: `OCR düzeltme adayı (${candidate.productCode}) ile ürün adı (${topName.product.productCode}) uyuşmuyor; onay gerekli.`,
        };
      }
      const nameAligned = Boolean(extractedName && scoreNameSimilarity(extractedName, candidate.productName) >= 0.65);
      const allowAuto = nameAligned || (obs.ocrConfidence ?? 80) >= 75;
      return {
        tier: allowAuto ? 'high' : 'medium', matchedStage: 'code', skippedStages: ['product_name'],
        selected: allowAuto ? candidate : null, autoSelectAllowed: allowAuto, hasConflict: false,
        extractedCode, extractedName, validBarcode,
        candidates: [{ product: candidate, score: nameAligned ? 0.96 : 0.86, matchedSignals: nameAligned ? ['ocr_code', 'name'] : ['ocr_code'], evidence: [`2. Stok kodu OCR düzeltmesi: ${extractedCode} → ${candidate.productCode}`] }],
        explanation: allowAuto ? `${candidate.productCode} — Stok kodu (OCR düzeltme) ile eşleşti` : `Olası OCR stok kodu (${candidate.productCode}) — lütfen onaylayın.`,
      };
    }
  }

  // PRIORITY 3: Product Name Fallback (only when Barcode & Stock Code did not match)
  const nameMatches = extractedName ? rankByProductName(extractedName, products) : [];
  const topName = nameMatches[0];
  if (topName) {
    const second = nameMatches[1];
    const queryWords = extractedName!.split(/[\s\-()/]+/).filter(w => w.length >= 2).length;
    const exactSingle = topName.score >= 0.96 && (!second || topName.score - second.score >= 0.05);
    const clearMulti = queryWords >= 2 && topName.score >= 0.85 && (!second || topName.score - second.score >= 0.10);
    const clearWinner = exactSingle || clearMulti;
    const candidates: VisualStockCandidate[] = nameMatches.slice(0, 5).map(m => ({
      product: m.product, score: m.score, matchedSignals: ['name'], evidence: [`3. Ürün adı eşleşmesi (%${Math.round(m.score * 100)})`],
    }));
    return {
      tier: clearWinner ? 'high' : 'medium', matchedStage: 'name',
      selected: clearWinner ? topName.product : null, autoSelectAllowed: clearWinner, hasConflict: false,
      extractedCode, extractedName, validBarcode, candidates,
      explanation: clearWinner ? `${topName.product.productCode} — Ürün adı ile eşleşti` : 'Birden fazla benzer ürün adı bulundu; lütfen doğru ürünü seçin.',
    };
  }

  return {
    tier: 'no_match', matchedStage: 'none', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false,
    extractedCode, extractedName, validBarcode,
    explanation: rawBc && isNonIdentifyingBarcode(rawBc)
      ? `Barkod ("${rawBc}") tekil tanımlayıcı değil; stok kodu yedeğine geçildi.`
      : 'Barkod eşleşmedi; stok kodu veya ürün adı bekleniyor.',
  };
}
