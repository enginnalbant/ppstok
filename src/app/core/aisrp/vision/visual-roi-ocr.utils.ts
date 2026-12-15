/**
 * Multi-Pass Layout-Aware + Full-Frame Fallback OCR Engine for BarcoPro & Industrial Labels.
 * Fixes concurrent Tesseract worker race conditions by executing sequentially on a cached worker,
 * applies Otsu/unsharp preprocessing, and automatically falls back from ROI to Full-Frame & Rotation.
 */
import { BARCOPRO_LABEL_TEMPLATE, detectLabelRegionsFromFrame, type PixelRect } from './barcopro-label-layout.utils';
import { preprocessFrameForOcr, rotateCanvas, type OcrPreprocessFilter } from './ocr-preprocessor.utils';
import { extractAurolisStockCode } from '../recognition/visual-signal-parser.utils';
import type { VisualLabelObservation } from '../recognition/visual-stock-matcher.utils';

export interface RoiOcrOptions {
  readonly barcodeValue?: string;
  readonly filter?: OcrPreprocessFilter;
  readonly rotationDeg?: 0 | 90 | 180 | 270;
  readonly deepMode?: boolean;
}

interface OcrWorkerLike {
  recognize(image: unknown): Promise<{ data?: { text?: string; confidence?: number } }>;
  terminate(): Promise<unknown>;
}

let cachedWorker: OcrWorkerLike | null = null;
let workerInitPromise: Promise<{ worker: OcrWorkerLike | null; error?: string }> | null = null;

async function getOcrWorker(): Promise<{ worker: OcrWorkerLike | null; error?: string }> {
  if (cachedWorker) return { worker: cachedWorker };
  if (!workerInitPromise) {
    workerInitPromise = import('tesseract.js')
      .then(async mod => {
        if (typeof mod.createWorker === 'function') {
          const worker = await mod.createWorker('tur+eng');
          cachedWorker = worker as unknown as OcrWorkerLike;
          return { worker: cachedWorker };
        }
        return { worker: null, error: 'Tesseract createWorker bulunamadı.' };
      })
      .catch(err => {
        workerInitPromise = null;
        return { worker: null, error: err instanceof Error ? err.message : 'OCR motoru yüklenemedi (ağ/CSP kontrol edin).' };
      });
  }
  return workerInitPromise;
}

export async function disposeOcrWorker(): Promise<void> {
  const w = cachedWorker;
  cachedWorker = null;
  workerInitPromise = null;
  if (w) await w.terminate().catch(() => undefined);
}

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
  const nameText = nameLines.sort((a, b) => b.length - a.length)[0];
  return { codeText, nameText };
}

function buildProcessedCanvas(source: HTMLCanvasElement, rect: PixelRect, scale: number, filter: OcrPreprocessFilter): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || rect.width < 8 || rect.height < 8) return null;
  const out = document.createElement('canvas');
  out.width = Math.min(1400, Math.round(rect.width * scale));
  out.height = Math.min(900, Math.round(rect.height * scale));
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, out.width, out.height);
  const proc = preprocessFrameForOcr(ctx.getImageData(0, 0, out.width, out.height), filter);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(proc.data), proc.width, proc.height), 0, 0);
  return out;
}

async function runSinglePass(worker: OcrWorkerLike, canvas: HTMLCanvasElement): Promise<{ text: string; confidence: number }> {
  const res = await worker.recognize(canvas);
  return {
    text: res?.data?.text?.trim() ?? '',
    confidence: Math.round(res?.data?.confidence ?? 0),
  };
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
  const { worker, error } = await getOcrWorker();
  if (!worker) {
    return { barcodeValue: opts.barcodeValue, ocrError: error ?? 'OCR motoru başlatılamadı.', durationMs: Date.now() - startedAt, timestampMs: Date.now() };
  }

  const regions = detectLabelRegionsFromFrame(imageData.data, imageData.width, imageData.height, BARCOPRO_LABEL_TEMPLATE);
  let codeText = ''; let nameText = ''; let conf = 0;
  let passUsed: VisualLabelObservation['passUsed'] = 'roi';

  // Pass 1: BarcoPro 2-Band ROI (executed SEQUENTIALLY to avoid Tesseract worker race conditions)
  if (regions.detectedBorder && !opts.rotationDeg) {
    const c1 = buildProcessedCanvas(workCanvas, regions.stockCodeRect, 2.2, filter);
    const c2 = buildProcessedCanvas(workCanvas, regions.productNameRect, 1.8, filter);
    if (c1) { const r1 = await runSinglePass(worker, c1); codeText = r1.text.replace(/\s+/g, ' '); conf = Math.max(conf, r1.confidence); }
    if (c2) { const r2 = await runSinglePass(worker, c2); nameText = r2.text.replace(/\s+/g, ' '); conf = Math.max(conf, r2.confidence); }
  }

  // Pass 2: Full-Frame Otsu/Contrast fallback whenever ROI did not capture a stock code or product name
  let rawFrameText = [codeText, nameText].filter(Boolean).join('\n');
  if (!extractAurolisStockCode(codeText) && nameText.length < 4) {
    passUsed = 'full_frame';
    const fullRect: PixelRect = { x: 0, y: 0, width: workCanvas.width, height: workCanvas.height };
    const fullCanvas = buildProcessedCanvas(workCanvas, fullRect, 1.35, opts.filter ?? 'auto_otsu');
    if (fullCanvas) {
      const rFull = await runSinglePass(worker, fullCanvas);
      if (rFull.text.length > rawFrameText.length) {
        rawFrameText = rFull.text; conf = Math.max(conf, rFull.confidence);
        const parsed = parseOcrLinesToLabelFields(rFull.text);
        codeText = parsed.codeText ?? codeText; nameText = parsed.nameText ?? nameText;
      }
    }
  }

  // Pass 3: Deep mode 90-degree rotation recovery for sideways labels
  if (opts.deepMode && !extractAurolisStockCode(rawFrameText) && nameText.length < 4) {
    passUsed = 'rotated';
    const rot = rotateCanvas(workCanvas, 90);
    const rRot = await runSinglePass(worker, rot);
    if (rRot.text.length > rawFrameText.length) {
      rawFrameText = rRot.text; conf = Math.max(conf, rRot.confidence);
      const parsed = parseOcrLinesToLabelFields(rRot.text);
      codeText = parsed.codeText ?? codeText; nameText = parsed.nameText ?? nameText;
    }
  }

  return {
    codeText: codeText || undefined, nameText: nameText || undefined,
    barcodeValue: opts.barcodeValue || undefined, rawFrameText: rawFrameText || undefined,
    layoutDetected: regions.detectedBorder, passUsed, ocrConfidence: conf,
    durationMs: Date.now() - startedAt, timestampMs: Date.now(),
  };
}
