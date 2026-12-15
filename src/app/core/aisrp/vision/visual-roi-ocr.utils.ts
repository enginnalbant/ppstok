/**
 * Layout-Aware Regional OCR Engine for BarcoPro 150 DPI & Aurolis Labels.
 * Crops Band 1 (Stock Code) and Band 2 (Product Name) independently with contrast enhancement
 * and reuses a single lazy Tesseract worker to avoid per-frame initialization overhead.
 */
import { enhanceImageDataForDecode } from './image-quality.utils';
import { BARCOPRO_LABEL_TEMPLATE, detectLabelRegionsFromFrame, type PixelRect } from './barcopro-label-layout.utils';
import type { VisualLabelObservation } from '../recognition/visual-stock-matcher.utils';

interface OcrWorkerLike {
  recognize(image: unknown): Promise<{ data?: { text?: string } }>;
  terminate(): Promise<unknown>;
}

let cachedWorker: OcrWorkerLike | null = null;
let workerInitPromise: Promise<OcrWorkerLike | null> | null = null;

async function getOcrWorker(): Promise<OcrWorkerLike | null> {
  if (cachedWorker) return cachedWorker;
  if (!workerInitPromise) {
    workerInitPromise = import('tesseract.js')
      .then(async mod => {
        if (typeof mod.createWorker === 'function') {
          const worker = await mod.createWorker('tur+eng');
          cachedWorker = worker as unknown as OcrWorkerLike;
          return cachedWorker;
        }
        return null;
      })
      .catch(() => null);
  }
  return workerInitPromise;
}

export async function disposeOcrWorker(): Promise<void> {
  const w = cachedWorker;
  cachedWorker = null;
  workerInitPromise = null;
  if (w) await w.terminate().catch(() => undefined);
}

function cropEnhancedRegion(source: HTMLCanvasElement, rect: PixelRect, scale = 2): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || rect.width < 8 || rect.height < 8) return null;
  const out = document.createElement('canvas');
  out.width = Math.min(1200, Math.round(rect.width * scale));
  out.height = Math.min(400, Math.round(rect.height * scale));
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, out.width, out.height);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const enh = enhanceImageDataForDecode(img, 'contrast');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(enh.data), enh.width, enh.height), 0, 0);
  return out;
}

async function recognizeCanvasText(canvas: HTMLCanvasElement): Promise<string> {
  const worker = await getOcrWorker();
  if (worker) {
    const res = await worker.recognize(canvas);
    return res?.data?.text?.replace(/\s+/g, ' ').trim() ?? '';
  }
  const mod = await import('tesseract.js');
  const res = await mod.recognize(canvas, 'tur+eng');
  return res?.data?.text?.replace(/\s+/g, ' ').trim() ?? '';
}

export async function observeLabelFrameWithRoiOcr(
  canvas: HTMLCanvasElement,
  imageData: ImageData,
  barcodeValue?: string
): Promise<VisualLabelObservation> {
  const regions = detectLabelRegionsFromFrame(imageData.data, imageData.width, imageData.height, BARCOPRO_LABEL_TEMPLATE);
  const codeCanvas = cropEnhancedRegion(canvas, regions.stockCodeRect, 2.5);
  const nameCanvas = cropEnhancedRegion(canvas, regions.productNameRect, 2.0);
  const [codeText, nameText] = await Promise.all([
    codeCanvas ? recognizeCanvasText(codeCanvas) : Promise.resolve(''),
    nameCanvas ? recognizeCanvasText(nameCanvas) : Promise.resolve(''),
  ]);
  const rawFrameText = [codeText, nameText].filter(Boolean).join('\n');
  return {
    codeText: codeText || undefined,
    nameText: nameText || undefined,
    barcodeValue: barcodeValue || undefined,
    rawFrameText: rawFrameText || undefined,
    layoutDetected: regions.detectedBorder,
    timestampMs: Date.now(),
  };
}
