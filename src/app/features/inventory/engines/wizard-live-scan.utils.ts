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
