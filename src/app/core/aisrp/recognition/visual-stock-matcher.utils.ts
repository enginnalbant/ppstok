/**
 * Evidence-based 3-Signal AI Visual Stock Matcher & Cross-Validator.
 * Cross-validates Stock Code, Product Name, and Barcode against live stock DB.
 * Strictly prohibits random stock selection: low confidence or conflicts NEVER auto-select.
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

export interface VisualStockCandidate {
  readonly product: StokKarti;
  readonly score: number;
  readonly matchedSignals: readonly ('code' | 'barcode' | 'name' | 'ocr_code')[];
  readonly evidence: readonly string[];
}

export interface VisualMatchResult {
  readonly tier: VisualMatchTier;
  readonly selected: StokKarti | null;
  readonly candidates: readonly VisualStockCandidate[];
  readonly autoSelectAllowed: boolean;
  readonly hasConflict: boolean;
  readonly extractedCode: string | null;
  readonly extractedName: string | null;
  readonly validBarcode: string | null;
  readonly explanation: string;
}

export function matchVisualStockObservation(
  obs: VisualLabelObservation,
  products: readonly StokKarti[],
  approvedAliases: ReadonlyMap<string, string> = new Map()
): VisualMatchResult {
  const byCode = new Map<string, StokKarti>();
  const byBarcode = new Map<string, StokKarti>();
  for (const p of products) {
    if (p.productCode) byCode.set(canonicalSku(p.productCode), p);
    if (p.barcode && !isNonIdentifyingBarcode(p.barcode)) byBarcode.set(canonicalSku(p.barcode), p);
  }

  const rawBc = obs.barcodeValue?.trim() ?? '';
  const validBarcode = rawBc && !isNonIdentifyingBarcode(rawBc) ? canonicalSku(rawBc) : null;
  const extractedCode = extractAurolisStockCode(obs.codeText) ?? extractAurolisStockCode(obs.rawFrameText);
  const extractedName = (obs.nameText ?? '').trim() || null;

  const barcodeHit = validBarcode
    ? (byBarcode.get(validBarcode) ?? byCode.get(validBarcode) ?? (approvedAliases.has(validBarcode) ? byCode.get(approvedAliases.get(validBarcode)!) : undefined))
    : undefined;

  let codeHit: StokKarti | undefined;
  let codeWasOcrFixed = false;
  if (extractedCode) {
    const exact = byCode.get(extractedCode) ?? (approvedAliases.has(extractedCode) ? byCode.get(approvedAliases.get(extractedCode)!) : undefined);
    if (exact) { codeHit = exact; }
    else {
      for (const alt of generateOcrCodeCandidates(extractedCode).slice(1)) {
        const hit = byCode.get(alt);
        if (hit) { codeHit = hit; codeWasOcrFixed = true; break; }
      }
    }
  }

  const nameMatches: { product: StokKarti; score: number }[] = [];
  if (extractedName && extractedName.length >= 4) {
    for (const p of products) {
      const s = scoreNameSimilarity(extractedName, p.productName);
      if (s >= 0.72) nameMatches.push({ product: p, score: s });
    }
    nameMatches.sort((a, b) => b.score - a.score);
  }
  const topName = nameMatches[0];

  if (barcodeHit && codeHit && barcodeHit.id !== codeHit.id) {
    return {
      tier: 'conflict', selected: null, autoSelectAllowed: false, hasConflict: true, extractedCode, extractedName, validBarcode,
      candidates: [
        { product: barcodeHit, score: 0.75, matchedSignals: ['barcode'], evidence: [`Barkod eşleşti: ${validBarcode}`] },
        { product: codeHit, score: 0.75, matchedSignals: [codeWasOcrFixed ? 'ocr_code' : 'code'], evidence: [`Stok kodu eşleşti: ${extractedCode}`] },
      ],
      explanation: `Çakışan tanımlayıcı: barkod (${barcodeHit.productCode}) ile stok kodu (${codeHit.productCode}) farklı ürünlere işaret ediyor.`,
    };
  }
  const primaryIdHit = barcodeHit ?? codeHit;
  if (primaryIdHit && topName && topName.score >= 0.88 && topName.product.id !== primaryIdHit.id && scoreNameSimilarity(extractedName!, primaryIdHit.productName) < 0.5) {
    return {
      tier: 'conflict', selected: null, autoSelectAllowed: false, hasConflict: true, extractedCode, extractedName, validBarcode,
      candidates: [
        { product: primaryIdHit, score: 0.8, matchedSignals: [barcodeHit ? 'barcode' : 'code'], evidence: [`Kod/Barkod: ${primaryIdHit.productCode}`] },
        { product: topName.product, score: topName.score, matchedSignals: ['name'], evidence: [`Ürün adı: ${extractedName}`] },
      ],
      explanation: `Çakışan etiket verisi: kod (${primaryIdHit.productCode}) ile okunan ürün adı (${topName.product.productCode}) uyuşmuyor.`,
    };
  }

  if (primaryIdHit) {
    const signals: ('code' | 'barcode' | 'name' | 'ocr_code')[] = [];
    const evidence: string[] = [];
    if (barcodeHit) { signals.push('barcode'); evidence.push(`Barkod doğrulandı: ${validBarcode}`); }
    if (codeHit) { signals.push(codeWasOcrFixed ? 'ocr_code' : 'code'); evidence.push(`Stok kodu doğrulandı: ${codeHit.productCode}`); }
    if (extractedName && scoreNameSimilarity(extractedName, primaryIdHit.productName) >= 0.65) {
      signals.push('name');
      evidence.push(`Ürün adı çapraz doğrulandı: ${primaryIdHit.productName}`);
    }
    const score = signals.length >= 2 ? 0.99 : (codeWasOcrFixed ? 0.86 : 0.98);
    const high = score >= 0.92;
    return {
      tier: high ? 'high' : 'medium', selected: high ? primaryIdHit : null, autoSelectAllowed: high, hasConflict: false,
      extractedCode, extractedName, validBarcode,
      candidates: [{ product: primaryIdHit, score, matchedSignals: signals, evidence }],
      explanation: high ? `${primaryIdHit.productCode} (${evidence.join(' + ')})` : `OCR düzeltmeli aday (${primaryIdHit.productCode}); onay gerekli.`,
    };
  }

  if (topName) {
    const second = nameMatches[1];
    const clearWinner = topName.score >= 0.88 && (!second || topName.score - second.score >= 0.1);
    const candidates: VisualStockCandidate[] = nameMatches.slice(0, 5).map(m => ({
      product: m.product, score: m.score, matchedSignals: ['name'], evidence: [`Ürün adı eşleşmesi (%${Math.round(m.score * 100)})`],
    }));
    return {
      tier: clearWinner ? 'high' : 'medium', selected: clearWinner ? topName.product : null,
      autoSelectAllowed: clearWinner, hasConflict: false, extractedCode, extractedName, validBarcode, candidates,
      explanation: clearWinner ? `Ürün adından yüksek güvenle doğrulandı: ${topName.product.productCode}.` : 'Birden fazla veya orta güvenli ürün adı adayı bulundu; lütfen onaylayın.',
    };
  }

  return {
    tier: 'no_match', selected: null, candidates: [], autoSelectAllowed: false, hasConflict: false, extractedCode, extractedName, validBarcode,
    explanation: rawBc && isNonIdentifyingBarcode(rawBc)
      ? `Okunan barkod ("${rawBc}") benzersiz stok kodu değil; etiket kodu/adı bekleniyor.`
      : 'Kamerada mevcut stok kayıtlarıyla eşleşen geçerli kod, ad veya barkod bulunamadı.',
  };
}
