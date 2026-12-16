/**
 * Sequential Priority Profiled ROI-Aware OCR Engine for BarcoPro & Industrial Labels.
 * Uses the shared Tesseract.js v7 worker manager with region-specific profiles
 * (stock_code vs product_name), stale-session cancellation, and multi-label awareness.
 */
import { type PixelRect } from './barcopro-label-layout.utils';
import { detectLabelCandidatesFromFrame, type DetectedLabelCandidate } from './multi-label-detector.utils';
import { preprocessFrameForOcr, rotateCanvas, type OcrPreprocessFilter } from './ocr-preprocessor.utils';
import {
  acquireSmartOcrWorker,
  disposeSmartOcrWorker,
  runSerializedOcrPass,
  warmSmartOcrWorker,
  type OcrProfile,
} from './tesseract-worker-factory.utils';
import { extractAurolisStockCode } from '../recognition/visual-signal-parser.utils';
import type { VisualLabelObservation } from '../recognition/visual-stock-matcher.utils';

export interface RoiOcrOptions {
  readonly barcodeValue?: string;
  readonly filter?: OcrPreprocessFilter;
  readonly rotationDeg?: 0 | 90 | 180 | 270;
  readonly deepMode?: boolean;
  /** When true, stops after Stock Code is confidently read without running Name pass. */
  readonly stopAfterCode?: boolean;
  /** True when the input canvas is already tightly cropped to the 10x3cm viewfinder ROI. */
  readonly roiPreCropped?: boolean;
  /** Optional cancellation guard returning true if the scanning session has moved on. */
  readonly isStale?: () => boolean;
}

export { warmSmartOcrWorker };
export async function disposeOcrWorker(): Promise<void> { await disposeSmartOcrWorker(); }

/** Splits raw multi-line OCR text into best Stock Code candidate and Product Name line. */
export function parseOcrLinesToLabelFields(rawText: string): { codeText?: string; nameText?: string } {
  const lines = rawText.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l.length >= 2);
  let codeText: string | undefined;
  const nameLines: string[] = [];
  for (const line of lines) {
    const code = extractAurolisStockCode(line);
    if (code && !codeText) {
      codeText = code;
      const remainder = line.replace(new RegExp(code, 'i'), '').trim();
      if (remainder.length >= 4) nameLines.push(remainder);
    } else if (/[A-ZÇĞİÖŞÜa-zçğıöşü]{3,}/.test(line)) {
      nameLines.push(line);
    }
  }
  return { codeText, nameText: nameLines.sort((a, b) => b.length - a.length)[0] };
}

function buildProcessedCanvas(source: HTMLCanvasElement, rect: PixelRect, scale: number, filter: OcrPreprocessFilter): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || rect.width < 8 || rect.height < 8) return null;
  const out = document.createElement('canvas');
  const uniform = Math.min(scale, 1400 / rect.width, 900 / rect.height);
  out.width = Math.max(8, Math.round(rect.width * uniform));
  out.height = Math.max(8, Math.round(rect.height * uniform));
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, out.width, out.height);
  const proc = preprocessFrameForOcr(ctx.getImageData(0, 0, out.width, out.height), filter);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(proc.data), proc.width, proc.height), 0, 0);
  return out;
}

async function readSingleLabelRegion(
  workCanvas: HTMLCanvasElement,
  region: DetectedLabelCandidate,
  opts: RoiOcrOptions,
  filter: OcrPreprocessFilter,
  worker: NonNullable<Awaited<ReturnType<typeof acquireSmartOcrWorker>>['worker']>
): Promise<{ codeText: string; nameText: string; rawFrameText: string; conf: number; passUsed: VisualLabelObservation['passUsed'] }> {
  let codeText = ''; let nameText = ''; let rawFrameText = ''; let conf = 0;
  let passUsed: VisualLabelObservation['passUsed'] = region.isFallback ? 'full_frame' : 'roi';
  const runPass = (rect: PixelRect, scale: number, f: OcrPreprocessFilter, profile: OcrProfile) => {
    const c = buildProcessedCanvas(workCanvas, rect, scale, f);
    return c ? runSerializedOcrPass(worker, c, { profile, isStale: opts.isStale }) : Promise.resolve(null);
  };

  // Fast path on live cropped 10x3 ROI: run lightweight stock_code whitelist pass FIRST (1 pass vs 2-3!)
  if (opts.roiPreCropped && !opts.deepMode) {
    const fast = await runPass(region.bounds, 1.5, filter, 'stock_code');
    if (fast && !fast.cancelled && fast.text.length > 0) {
      rawFrameText = fast.text; conf = Math.max(conf, fast.confidence);
      const parsed = parseOcrLinesToLabelFields(fast.text);
      codeText = parsed.codeText ?? ''; nameText = parsed.nameText ?? '';
      if (extractAurolisStockCode(codeText)) return { codeText, nameText, rawFrameText, conf, passUsed };
    }
    if (opts.isStale?.()) return { codeText, nameText, rawFrameText, conf, passUsed };
  }

  // Pass 1: Unified Label pass
  const r1 = await runPass(region.bounds, 1.7, filter, 'full_label');
  if (r1 && !r1.cancelled) {
    rawFrameText = [rawFrameText, r1.text].filter(Boolean).join('\n'); conf = Math.max(conf, r1.confidence);
    const parsed = parseOcrLinesToLabelFields(r1.text);
    codeText = parsed.codeText ?? codeText; nameText = parsed.nameText ?? nameText;
  }
  if (opts.isStale?.() || (opts.stopAfterCode && extractAurolisStockCode(codeText))) {
    return { codeText, nameText, rawFrameText, conf, passUsed };
  }

  // Pass 2: Dedicated Stock-Code Otsu pass (alphanumeric whitelist profile) if no code yet
  if (!extractAurolisStockCode(codeText)) {
    const codeRect = region.isFallback ? region.bounds : region.stockCodeSubregion;
    const r2 = await runPass(codeRect, 2.0, 'auto_otsu', 'stock_code');
    if (r2 && !r2.cancelled && r2.text.length > 0) {
      rawFrameText = [rawFrameText, r2.text].filter(Boolean).join('\n');
      conf = Math.max(conf, r2.confidence);
      const parsed = parseOcrLinesToLabelFields(r2.text);
      codeText = parsed.codeText ?? codeText;
    }
  }
  if (opts.isStale?.() || (opts.stopAfterCode && extractAurolisStockCode(codeText))) {
    return { codeText, nameText, rawFrameText, conf, passUsed };
  }

  // Pass 3: Dedicated Product-Name pass (Turkish/English, NO char whitelist) if code failed & name weak
  if (!extractAurolisStockCode(codeText) && nameText.length < 4 && !region.isFallback) {
    const r3 = await runPass(region.productNameSubregion, 2.0, 'auto_otsu', 'product_name');
    if (r3 && !r3.cancelled && r3.text.length > 0) {
      rawFrameText = [rawFrameText, r3.text].filter(Boolean).join('\n');
      conf = Math.max(conf, r3.confidence);
      const parsed = parseOcrLinesToLabelFields(r3.text);
      nameText = parsed.nameText ?? (r3.text.length >= 4 ? r3.text : nameText);
    }
  }

  // Pass 4: Deep-mode 90-degree rotation recovery only when still empty
  if (opts.deepMode && !extractAurolisStockCode(rawFrameText) && nameText.length < 4 && !opts.isStale?.()) {
    passUsed = 'rotated';
    const rRot = await runSerializedOcrPass(worker, rotateCanvas(workCanvas, 90), { profile: 'full_label', isStale: opts.isStale });
    if (!rRot.cancelled && rRot.text.length > rawFrameText.length) {
      rawFrameText = rRot.text; conf = Math.max(conf, rRot.confidence);
      const parsed = parseOcrLinesToLabelFields(rRot.text);
      codeText = parsed.codeText ?? codeText; nameText = parsed.nameText ?? nameText;
    }
  }
  return { codeText, nameText, rawFrameText, conf, passUsed };
}

export async function observeLabelFrameWithRoiOcr(
  canvas: HTMLCanvasElement,
  imageData: ImageData,
  optionsOrBarcode?: string | RoiOcrOptions
): Promise<VisualLabelObservation> {
  const startedAt = Date.now();
  const opts: RoiOcrOptions = typeof optionsOrBarcode === 'string' ? { barcodeValue: optionsOrBarcode } : (optionsOrBarcode ?? {});
  const filter = opts.filter ?? 'sharpen_contrast';
  const workCanvas = opts.rotationDeg ? rotateCanvas(canvas, opts.rotationDeg) : canvas;

  const { worker, error, initDurationMs } = await acquireSmartOcrWorker();
  if (!worker) return { barcodeValue: opts.barcodeValue, ocrError: error ?? 'OCR motoru başlatılamadı.', ocrWorkerInitMs: initDurationMs, durationMs: Date.now() - startedAt, timestampMs: Date.now() };
  const locStart = Date.now();
  const candidates = detectLabelCandidatesFromFrame(imageData.data, imageData.width, imageData.height, 4);
  const labelLocalizeMs = Date.now() - locStart;
  const primary = candidates[0];
  const res = await readSingleLabelRegion(workCanvas, primary, opts, filter, worker);
  return {
    codeText: res.codeText || undefined, nameText: res.nameText || undefined, barcodeValue: opts.barcodeValue || undefined,
    rawFrameText: res.rawFrameText || undefined, layoutDetected: !primary.isFallback || Boolean(opts.roiPreCropped),
    detectedRegionCount: candidates.filter(c => !c.isFallback).length, passUsed: res.passUsed, ocrConfidence: res.conf,
    ocrWorkerInitMs: initDurationMs, labelLocalizeMs, durationMs: Date.now() - startedAt, timestampMs: Date.now(),
  };
}
