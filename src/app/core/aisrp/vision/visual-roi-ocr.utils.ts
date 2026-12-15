/**
 * Sequential Priority ROI-Aware OCR Engine for BarcoPro & Industrial Labels.
 * Uses the resilient Tesseract worker factory (esbuild CJS/ESM safe) and applies
 * progressive early-exit: Stock Code first -> Product Name fallback only when needed.
 */
import { BARCOPRO_LABEL_TEMPLATE, detectLabelRegionsFromFrame, type PixelRect } from './barcopro-label-layout.utils';
import { preprocessFrameForOcr, rotateCanvas, type OcrPreprocessFilter } from './ocr-preprocessor.utils';
import {
  acquireSmartOcrWorker,
  disposeSmartOcrWorker,
  runSerializedOcrPass,
  warmSmartOcrWorker,
} from './tesseract-worker-factory.utils';
import { extractAurolisStockCode } from '../recognition/visual-signal-parser.utils';
import type { VisualLabelObservation } from '../recognition/visual-stock-matcher.utils';

export interface RoiOcrOptions {
  readonly barcodeValue?: string;
  readonly filter?: OcrPreprocessFilter;
  readonly rotationDeg?: 0 | 90 | 180 | 270;
  readonly deepMode?: boolean;
  /** When true, stops after Stock Code is confidently read without wasting time on Name pass. */
  readonly stopAfterCode?: boolean;
  /** True when the input canvas is already tightly cropped to the 10x3cm viewfinder ROI. */
  readonly roiPreCropped?: boolean;
}

export { warmSmartOcrWorker };

export async function disposeOcrWorker(): Promise<void> {
  await disposeSmartOcrWorker();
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

export async function observeLabelFrameWithRoiOcr(
  canvas: HTMLCanvasElement,
  imageData: ImageData,
  optionsOrBarcode?: string | RoiOcrOptions
): Promise<VisualLabelObservation> {
  const startedAt = Date.now();
  const opts: RoiOcrOptions = typeof optionsOrBarcode === 'string' ? { barcodeValue: optionsOrBarcode } : (optionsOrBarcode ?? {});
  const filter = opts.filter ?? 'sharpen_contrast';
  const workCanvas = opts.rotationDeg ? rotateCanvas(canvas, opts.rotationDeg) : canvas;

  const { worker, error } = await acquireSmartOcrWorker();
  if (!worker) {
    return {
      barcodeValue: opts.barcodeValue,
      ocrError: error ?? 'OCR motoru başlatılamadı.',
      durationMs: Date.now() - startedAt,
      timestampMs: Date.now(),
    };
  }

  const regions = detectLabelRegionsFromFrame(imageData.data, imageData.width, imageData.height, BARCOPRO_LABEL_TEMPLATE);
  const layoutLocked = regions.detectedBorder || Boolean(opts.roiPreCropped);
  let codeText = '';
  let nameText = '';
  let conf = 0;
  let passUsed: VisualLabelObservation['passUsed'] = 'roi';

  // Pass 1: Fast unified ROI pass (reads code + name in 1 crisp pass on pre-cropped 10x3cm label!)
  const fullRect: PixelRect = layoutLocked && regions.detectedBorder
    ? regions.labelBounds
    : { x: 0, y: 0, width: workCanvas.width, height: workCanvas.height };
  const primaryCanvas = buildProcessedCanvas(workCanvas, fullRect, 1.8, filter);
  let rawFrameText = '';
  if (primaryCanvas) {
    const r1 = await runSerializedOcrPass(worker, primaryCanvas);
    rawFrameText = r1.text;
    conf = Math.max(conf, r1.confidence);
    const parsed = parseOcrLinesToLabelFields(r1.text);
    codeText = parsed.codeText ?? '';
    nameText = parsed.nameText ?? '';
  }

  // Pass 2: High-zoom Otsu binarized fallback ONLY if Pass 1 found neither Stock Code nor Product Name
  const hasUsableCode = Boolean(extractAurolisStockCode(codeText));
  if (!hasUsableCode && (!opts.stopAfterCode || nameText.length < 4)) {
    passUsed = 'full_frame';
    const targetRect = regions.detectedBorder ? regions.stockCodeRect : fullRect;
    const otsuCanvas = buildProcessedCanvas(workCanvas, targetRect, 2.2, 'auto_otsu');
    if (otsuCanvas) {
      const r2 = await runSerializedOcrPass(worker, otsuCanvas);
      if (r2.text.length > 0) {
        rawFrameText = [rawFrameText, r2.text].filter(Boolean).join('\n');
        conf = Math.max(conf, r2.confidence);
        const parsed = parseOcrLinesToLabelFields(r2.text);
        codeText = parsed.codeText ?? codeText;
        nameText = parsed.nameText ?? nameText;
      }
    }
  }

  // Pass 3: Deep mode 90-degree rotation recovery only when still empty
  if (opts.deepMode && !extractAurolisStockCode(rawFrameText) && nameText.length < 4) {
    passUsed = 'rotated';
    const rot = rotateCanvas(workCanvas, 90);
    const rRot = await runSerializedOcrPass(worker, rot);
    if (rRot.text.length > rawFrameText.length) {
      rawFrameText = rRot.text;
      conf = Math.max(conf, rRot.confidence);
      const parsed = parseOcrLinesToLabelFields(rRot.text);
      codeText = parsed.codeText ?? codeText;
      nameText = parsed.nameText ?? nameText;
    }
  }

  return {
    codeText: codeText || undefined,
    nameText: nameText || undefined,
    barcodeValue: opts.barcodeValue || undefined,
    rawFrameText: rawFrameText || undefined,
    layoutDetected: layoutLocked,
    passUsed,
    ocrConfidence: conf,
    durationMs: Date.now() - startedAt,
    timestampMs: Date.now(),
  };
}
