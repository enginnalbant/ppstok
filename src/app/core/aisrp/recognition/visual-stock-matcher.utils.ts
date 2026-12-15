/**
 * Sequential Priority 1-Signal Visual Stock Matcher:
 * Priority Order: 1. Product Barcode (GTIN-14 / Exact / Alias) -> 2. Stock Code -> 3. Product Name.
 * Any single valid signal is sufficient for immediate identification; stops as soon as matched.
 * Preserves conflict safety if two explicitly observed signals point to different stock items.
 */
import type { StokKarti } from '../../../models';
import { isNonIdentifyingBarcode } from '../vision/barcopro-label-layout.utils';
import { canonicalSku, extractAurolisStockCode, generateOcrCodeCandidates, scoreNameSimilarity } from './visual-signal-parser.utils';

export interface VisualLabelObservation {
  readonly codeText?: string;
  readonly nameText?: string;
  readonly barcodeValue?: string;
  readonly rawFrameText?: string;
  readonly layoutDetected?: boolean;
  readonly passUsed?: 'roi' | 'full_frame' | 'rotated' | 'barcode_only';
  readonly ocrConfidence?: number;
  readonly durationMs?: number;
  readonly ocrError?: string;
  readonly timestampMs: number;
}

export type VisualMatchTier = 'high' | 'medium' | 'low' | 'conflict' | 'no_match';
export type VisualMatchStage = 'barcode' | 'code' | 'name' | 'none';

export interface VisualStockCandidate {
  readonly product: StokKarti;
  readonly score: number;
  readonly matchedSignals: readonly ('code' | 'barcode' | 'name' | 'ocr_code')[];
  readonly evidence: readonly string[];
}

export interface VisualMatchResult {
  readonly tier: VisualMatchTier;
  readonly matchedStage?: VisualMatchStage;
  readonly selected: StokKarti | null;
  readonly candidates: readonly VisualStockCandidate[];
  readonly autoSelectAllowed: boolean;
  readonly hasConflict: boolean;
  readonly extractedCode: string | null;
  readonly extractedName: string | null;
  readonly validBarcode: string | null;
  readonly explanation: string;
}

const gtinKey = (v: string): string => (/^\d{8,14}$/.test(v) ? v.padStart(14, '0') : v);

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

  // STEP 1 (Priority 1): Product Barcode (GTIN-14 / Exact / INV-PA / Alias)
  const barcodeHit = validBarcode
    ? (byBarcode.get(validBarcode) ?? byBarcode.get(gtinKey(validBarcode)) ?? byCode.get(validBarcode) ??
      (invPaCode ? byCode.get(canonicalSku(invPaCode)) : undefined) ??
      (approvedAliases.has(validBarcode) ? byCode.get(approvedAliases.get(validBarcode)!) : undefined))
    : undefined;

  // STEP 2 (Priority 2): Product / Stock Code (Exact or unambiguous OCR fix)
  let codeHit: StokKarti | undefined;
  let codeWasOcrFixed = false;
  if (extractedCode) {
    const exact = byCode.get(extractedCode) ?? (approvedAliases.has(extractedCode) ? byCode.get(approvedAliases.get(extractedCode)!) : undefined);
    if (exact) {
      codeHit = exact;
    } else {
      const ocrHits = generateOcrCodeCandidates(extractedCode).slice(1).map(alt => byCode.get(alt)).filter((p): p is StokKarti => Boolean(p));
      const uniqueIds = new Set(ocrHits.map(p => p.id));
      if (uniqueIds.size === 1) { codeHit = ocrHits[0]; codeWasOcrFixed = true; }
    }
  }

  // Conflict check if BOTH barcode and code were explicitly observed and disagree
  if (barcodeHit && codeHit && barcodeHit.id !== codeHit.id) {
    return {
      tier: 'conflict', matchedStage: 'none', selected: null, autoSelectAllowed: false, hasConflict: true,
      extractedCode, extractedName, validBarcode,
      candidates: [
        { product: barcodeHit, score: 0.75, matchedSignals: ['barcode'], evidence: [`Barkod eşleşti: ${validBarcode}`] },
        { product: codeHit, score: 0.75, matchedSignals: [codeWasOcrFixed ? 'ocr_code' : 'code'], evidence: [`Stok kodu eşleşti: ${extractedCode}`] },
      ],
      explanation: `Çakışan tanımlayıcı: barkod (${barcodeHit.productCode}) ile stok kodu (${codeHit.productCode}) farklı ürünlere işaret ediyor.`,
    };
  }

  // If Barcode (Priority 1) matched cleanly -> STOP immediately (1 signal sufficient!)
  if (barcodeHit) {
    return {
      tier: 'high', matchedStage: 'barcode', selected: barcodeHit, autoSelectAllowed: true, hasConflict: false,
      extractedCode, extractedName, validBarcode,
      candidates: [{ product: barcodeHit, score: 0.99, matchedSignals: ['barcode'], evidence: [`1. Barkod doğrulandı: ${validBarcode}`] }],
      explanation: `${barcodeHit.productCode} — Barkod ile anında eşleşti (${validBarcode})`,
    };
  }

  // Compute name candidates only when needed (for conflict check if nameText present, or Step 3 fallback)
  const nameMatches: { product: StokKarti; score: number }[] = [];
  if (extractedName && extractedName.length >= 4) {
    for (const p of products) {
      if (p.archived) continue;
      const s = scoreNameSimilarity(extractedName, p.productName);
      if (s >= 0.70) nameMatches.push({ product: p, score: s });
    }
    nameMatches.sort((a, b) => b.score - a.score);
  }
  const topName = nameMatches[0];

  // If Stock Code (Priority 2) matched -> verify no explicit contradictory product name, then accept!
  if (codeHit) {
    if (topName && topName.score >= 0.88 && topName.product.id !== codeHit.id && scoreNameSimilarity(extractedName!, codeHit.productName) < 0.5) {
      return {
        tier: 'conflict', matchedStage: 'none', selected: null, autoSelectAllowed: false, hasConflict: true,
        extractedCode, extractedName, validBarcode,
        candidates: [
          { product: codeHit, score: 0.8, matchedSignals: [codeWasOcrFixed ? 'ocr_code' : 'code'], evidence: [`Stok kodu: ${codeHit.productCode}`] },
          { product: topName.product, score: topName.score, matchedSignals: ['name'], evidence: [`Ürün adı: ${extractedName}`] },
        ],
        explanation: `Çakışan etiket verisi: kod (${codeHit.productCode}) ile okunan ürün adı (${topName.product.productCode}) uyuşmuyor.`,
      };
    }
    const nameAligned = Boolean(extractedName && scoreNameSimilarity(extractedName, codeHit.productName) >= 0.65);
    const signals: ('code' | 'ocr_code' | 'name')[] = [codeWasOcrFixed ? 'ocr_code' : 'code', ...(nameAligned ? ['name' as const] : [])];
    const score = codeWasOcrFixed ? (nameAligned ? 0.96 : 0.93) : (nameAligned ? 0.99 : 0.98);
    return {
      tier: 'high', matchedStage: 'code', selected: codeHit, autoSelectAllowed: true, hasConflict: false,
      extractedCode, extractedName, validBarcode,
      candidates: [{ product: codeHit, score, matchedSignals: signals, evidence: [`2. Stok kodu eşleşti: ${codeHit.productCode}`] }],
      explanation: `${codeHit.productCode} — Stok kodu ile eşleşti`,
    };
  }

  // STEP 3 (Priority 3): Product Name fallback (only when neither Barcode nor Stock Code matched)
  if (topName) {
    const second = nameMatches[1];
    const clearWinner = topName.score >= 0.80 && (!second || topName.score - second.score >= 0.08);
    const candidates: VisualStockCandidate[] = nameMatches.slice(0, 5).map(m => ({
      product: m.product, score: m.score, matchedSignals: ['name'], evidence: [`3. Ürün adı eşleşmesi (%${Math.round(m.score * 100)})`],
    }));
    return {
      tier: clearWinner ? 'high' : 'medium', matchedStage: 'name',
      selected: clearWinner ? topName.product : null, autoSelectAllowed: clearWinner, hasConflict: false,
      extractedCode, extractedName, validBarcode, candidates,
      explanation: clearWinner ? `${topName.product.productCode} — Ürün adı ile eşleşti` : 'Birden fazla olası ürün adı adayı bulundu; lütfen seçin.',
    };
  }

  return {
    tier: 'no_match', matchedStage: 'none', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false,
    extractedCode, extractedName, validBarcode,
    explanation: rawBc && isNonIdentifyingBarcode(rawBc)
      ? `Barkod ("${rawBc}") tekil kod değil; stok kodu veya ürün adı okunuyor...`
      : 'Çerçeve içinde eşleşen barkod, stok kodu veya ürün adı aranıyor...',
  };
}
