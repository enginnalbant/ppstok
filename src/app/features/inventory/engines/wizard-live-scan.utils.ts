import type { DualZoneImageReadResult } from './barcode-image-reader.utils';
import type { LabelReadingInput } from './barcode-label-ocr.utils';

export const OCR_FALLBACK_NOTICE_TR = 'Etiket OCR kullanılamıyor, yalnızca barkod ile eşleştirildi.';

export interface LiveScanDependencies {
  hasDirectMatch: (rawCode: string) => boolean;
  captureLabel: (knownBarcode: string) => Promise<DualZoneImageReadResult | null>;
  onLabelReading: (reading: LabelReadingInput) => void;
  onBarcodeFallback: (rawCode: string) => void;
  onOcrFallbackNotice?: (message: string) => void;
}

export type LiveScanOutcome = 'direct' | 'ocr' | 'fallback' | 'ocr_error_fallback';

/**
 * Resolves a live-decoded barcode without ever losing it to slow or failing OCR:
 * 1. If the raw decoded value directly matches a stock card (code, SKU, or normalized barcode), accept immediately and skip OCR.
 * 2. Otherwise try OCR wrapped in try/catch; on failure or null, fall back to barcode resolution and emit a non-blocking notice.
 */
export async function resolveLiveDecodedBarcode(
  barcode: string,
  deps: LiveScanDependencies
): Promise<LiveScanOutcome> {
  const clean = (barcode || '').trim();
  if (!clean) return 'fallback';

  if (deps.hasDirectMatch(clean)) {
    deps.onLabelReading({ productCodeText: clean, barcodeValue: clean });
    return 'direct';
  }

  try {
    const frameRead = await deps.captureLabel(clean);
    if (frameRead) {
      deps.onLabelReading({
        productCodeText: frameRead.productCodeZoneText,
        ocrText: frameRead.ocrText,
        barcodeValue: frameRead.barcodeValue || clean
      });
      return 'ocr';
    }
    deps.onBarcodeFallback(clean);
    return 'fallback';
  } catch {
    deps.onBarcodeFallback(clean);
    deps.onOcrFallbackNotice?.(OCR_FALLBACK_NOTICE_TR);
    return 'ocr_error_fallback';
  }
}

export function mapMovementChoiceToRecognitionOp(
  choice: string
): 'goods_receiving' | 'stock_counting' | 'stock_transfer' | 'general_search' {
  if (choice === 'Giriş') return 'goods_receiving';
  if (choice === 'Düzeltme') return 'stock_counting';
  if (choice === 'Transfer') return 'stock_transfer';
  return 'general_search';
}

export function validateAndBuildMissingPartCard(
  draft: { productCode: string; productName: string; barcode: string; unit: string },
  existingParts: readonly { productCode: string; productName: string; barcode?: string; archived?: boolean }[],
  todayIsoDate: string
): { error?: string; card?: { id: string; productCode: string; productName: string; barcode?: string; unit: string; safetyStock: number; initialQty: number; notes: string } } {
  const productCode = draft.productCode.trim();
  const productName = (draft.productName || productCode).trim();
  const barcode = draft.barcode.trim();
  if (!productCode) return { error: 'Ürün kodu boş bırakılamaz.' };
  const dup = existingParts.find(p =>
    p.productCode.trim().toLowerCase() === productCode.toLowerCase() ||
    (barcode && p.barcode?.trim().toLowerCase() === barcode.toLowerCase())
  );
  if (dup) {
    const stateLabel = dup.archived ? 'arşivlenmiş' : 'aktif';
    return { error: `Bu ürün kodu veya barkod zaten ${stateLabel} bir kartta kayıtlı (${dup.productCode} — ${dup.productName}).` };
  }
  return {
    card: {
      id: 'stk_scan_' + Math.random().toString(36).substring(2, 11),
      productCode, productName, barcode: barcode || undefined, unit: draft.unit.trim() || 'Adet',
      safetyStock: 0, initialQty: 0,
      notes: `[Barkod/Etiket Okuyucu ${todayIsoDate}]: Eşleşmeyen ürün kullanıcı onayıyla eklendi.`
    }
  };
}
