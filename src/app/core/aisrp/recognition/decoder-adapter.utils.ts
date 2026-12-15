import type { BrowserMultiFormatReader } from '@zxing/browser';
import type { BarcodeSymbology, BarcodeValidationResult } from '../../../models';
import { normalizeSymbologyHint, validateBarcode } from './barcode-validator.utils';

export type DecoderBackend = 'native' | 'zxing' | 'none';

export interface DecodedBarcodeFrame {
  rawValue: string;
  symbology: BarcodeSymbology;
  validation: BarcodeValidationResult;
  backend: DecoderBackend;
  durationMs: number;
}

export interface NativeDetectedBarcode { rawValue?: string; format?: string; }
export interface NativeBarcodeDetectorLike { detect(source: unknown): Promise<NativeDetectedBarcode[]>; }
interface NativeBarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

export interface DecoderAdapterOptions {
  preferNative?: boolean;
  nativeDetectorFactory?: (formats: string[]) => NativeBarcodeDetectorLike | null;
  zxingReaderFactory?: () => Promise<BrowserMultiFormatReader>;
}

export const SUPPORTED_NATIVE_FORMATS: readonly string[] = [
  'ean_8', 'ean_13', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'data_matrix', 'qr_code', 'pdf417', 'aztec'
];

const ZXING_FORMAT_MAP: Record<number, BarcodeSymbology> = {
  0: 'AZTEC', 2: 'CODE_39', 4: 'CODE_128', 5: 'DATA_MATRIX', 6: 'EAN_8',
  7: 'EAN_13', 8: 'ITF', 10: 'PDF417', 11: 'QR_CODE', 14: 'UPC_A', 15: 'UPC_E'
};

export function mapNativeFormatToSymbology(format?: string): BarcodeSymbology {
  return normalizeSymbologyHint(format);
}

export function mapZxingFormatToSymbology(formatCode?: number): BarcodeSymbology {
  return typeof formatCode === 'number' ? ZXING_FORMAT_MAP[formatCode] ?? 'UNKNOWN' : 'UNKNOWN';
}

export function isNativeBarcodeDetectorSupported(): boolean {
  return typeof (globalThis as Record<string, unknown>)['BarcodeDetector'] === 'function';
}

async function createDefaultZxingReader(): Promise<BrowserMultiFormatReader> {
  const [{ BrowserMultiFormatReader: ReaderCtor }, lib] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library')
  ]);
  const hints = new Map<number, unknown>();
  hints.set(lib.DecodeHintType.POSSIBLE_FORMATS, [
    lib.BarcodeFormat.EAN_8, lib.BarcodeFormat.EAN_13, lib.BarcodeFormat.UPC_A, lib.BarcodeFormat.UPC_E,
    lib.BarcodeFormat.CODE_128, lib.BarcodeFormat.CODE_39, lib.BarcodeFormat.ITF,
    lib.BarcodeFormat.DATA_MATRIX, lib.BarcodeFormat.QR_CODE, lib.BarcodeFormat.PDF_417, lib.BarcodeFormat.AZTEC
  ]);
  hints.set(lib.DecodeHintType.TRY_HARDER, true);
  return new ReaderCtor(hints);
}

export class UnifiedBarcodeDecoderAdapter {
  private readonly options: DecoderAdapterOptions;
  private backend: DecoderBackend = 'none';
  private nativeDetector: NativeBarcodeDetectorLike | null = null;
  private zxingReader: BrowserMultiFormatReader | null = null;
  private initialized = false;

  constructor(options: DecoderAdapterOptions = {}) {
    this.options = options;
  }

  async init(): Promise<DecoderBackend> {
    if (this.initialized) return this.backend;
    this.initialized = true;
    if (this.options.preferNative ?? true) {
      const detector = await this.tryCreateNativeDetector();
      if (detector) { this.nativeDetector = detector; this.backend = 'native'; return this.backend; }
    }
    try {
      this.zxingReader = await (this.options.zxingReaderFactory ?? createDefaultZxingReader)();
      this.backend = 'zxing';
    } catch {
      this.backend = 'none';
    }
    return this.backend;
  }

  getActiveBackend(): DecoderBackend { return this.backend; }

  async decode(source: unknown): Promise<DecodedBarcodeFrame | null> {
    if (!this.initialized) await this.init();
    const started = Date.now();
    // Strictly execute only the single selected backend per frame.
    if (this.backend === 'native' && this.nativeDetector) {
      try {
        const hits = await this.nativeDetector.detect(source);
        const unique = new Map(hits.filter(i => Boolean(i.rawValue?.trim())).map(i => [i.rawValue!.trim(), i]));
        if (unique.size !== 1) return null;
        const hit = unique.values().next().value as NativeDetectedBarcode | undefined;
        if (!hit?.rawValue) return null;
        const validation = validateBarcode(hit.rawValue, mapNativeFormatToSymbology(hit.format));
        if (!validation.valid) return null;
        return { rawValue: hit.rawValue, symbology: validation.symbology, validation, backend: 'native', durationMs: Date.now() - started };
      } catch {
        return null;
      }
    }
    if (this.backend === 'zxing' && this.zxingReader) {
      try {
        const isCanvas = typeof source === 'object' && source !== null && 'getContext' in source;
        const res = typeof source === 'string'
          ? await this.zxingReader.decodeFromImageUrl(source)
          : isCanvas
            ? this.zxingReader.decodeFromCanvas(source as HTMLCanvasElement)
            : this.zxingReader.decode(source as HTMLVideoElement | HTMLImageElement);
        const rawValue = res?.getText?.() ?? '';
        if (!rawValue.trim()) return null;
        const validation = validateBarcode(rawValue, mapZxingFormatToSymbology(res.getBarcodeFormat?.()));
        if (!validation.valid) return null;
        return { rawValue, symbology: validation.symbology, validation, backend: 'zxing', durationMs: Date.now() - started };
      } catch {
        return null;
      }
    }
    return null;
  }

  dispose(): void {
    this.nativeDetector = null;
    this.zxingReader = null;
    this.backend = 'none';
    this.initialized = false;
  }

  private async tryCreateNativeDetector(): Promise<NativeBarcodeDetectorLike | null> {
    if (this.options.nativeDetectorFactory) return this.options.nativeDetectorFactory([...SUPPORTED_NATIVE_FORMATS]);
    if (!isNativeBarcodeDetectorSupported()) return null;
    try {
      const Ctor = (globalThis as Record<string, unknown>)['BarcodeDetector'] as NativeBarcodeDetectorCtor;
      const supported = typeof Ctor.getSupportedFormats === 'function' ? await Ctor.getSupportedFormats() : [];
      const usable = SUPPORTED_NATIVE_FORMATS.filter(f => supported.length === 0 || supported.includes(f));
      return usable.length > 0 ? new Ctor({ formats: usable }) : null;
    } catch {
      return null;
    }
  }
}
