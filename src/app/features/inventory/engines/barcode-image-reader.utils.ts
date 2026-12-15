import type { BrowserMultiFormatReader } from '@zxing/browser';
import { preprocessFrameForOcr } from '../../../core/aisrp/vision/ocr-preprocessor.utils';
import { computeUniformCanvasSize } from './barcode-image-sizing.utils';

export interface DualZoneImageReadResult {
  productCodeZoneText: string;
  ocrText: string;
  barcodeValue: string;
  previewDataUrl?: string;
}

interface TesseractWorkerLike {
  recognize(image: HTMLCanvasElement | string): Promise<{ data?: { text?: string } }>;
}

let ocrWorkerPromise: Promise<TesseractWorkerLike> | null = null;

async function getOcrWorker(): Promise<TesseractWorkerLike> {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const mod = await import('tesseract.js');
      const createWorker = mod.createWorker ?? (mod as unknown as { default?: { createWorker?: typeof mod.createWorker } }).default?.createWorker;
      if (!createWorker) throw new Error('OCR motoru yüklenemedi.');
      const worker = await createWorker('tur+eng');
      return worker as unknown as TesseractWorkerLike;
    })().catch(err => {
      ocrWorkerPromise = null;
      throw err;
    });
  }
  return ocrWorkerPromise;
}

/** Lazily warms the shared OCR worker in the background; never throws. */
export function warmOcrWorker(): void {
  void getOcrWorker().catch(() => undefined);
}

function buildPreprocessedCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  crop?: { x: number; y: number; w: number; h: number },
  mode: 'ocr' | 'barcode' = 'ocr'
): HTMLCanvasElement {
  const sx = crop ? Math.max(0, Math.floor(crop.x)) : 0;
  const sy = crop ? Math.max(0, Math.floor(crop.y)) : 0;
  const sw = crop ? Math.max(1, Math.floor(crop.w)) : srcWidth;
  const sh = crop ? Math.max(1, Math.floor(crop.h)) : srcHeight;
  const target = computeUniformCanvasSize(sw, sh, 1600, 1200, 600);

  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  if (mode === 'barcode') return canvas;

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const processed = preprocessFrameForOcr({ data: img.data, width: canvas.width, height: canvas.height }, 'auto_otsu');
  img.data.set(processed.data);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

async function decodeBarcodeFromSource(
  source: HTMLCanvasElement | string,
  reader?: BrowserMultiFormatReader | null
): Promise<string> {
  try {
    const activeReader = reader ?? new (await import('@zxing/browser')).BrowserMultiFormatReader();
    if (typeof source !== 'string') {
      const canvasReader = activeReader as BrowserMultiFormatReader & { decodeFromCanvas?: (el: HTMLCanvasElement) => { getText(): string } | null };
      if (typeof canvasReader.decodeFromCanvas === 'function') {
        return canvasReader.decodeFromCanvas(source)?.getText()?.trim() || '';
      }
      return (await activeReader.decodeFromImageUrl(source.toDataURL('image/png')))?.getText()?.trim() || '';
    }
    return (await activeReader.decodeFromImageUrl(source))?.getText()?.trim() || '';
  } catch {
    return '';
  }
}

export async function readLabelFromVideoFrame(
  videoEl: HTMLVideoElement,
  reader?: BrowserMultiFormatReader | null,
  knownBarcode = ''
): Promise<DualZoneImageReadResult> {
  const vw = videoEl.videoWidth || 1280;
  const vh = videoEl.videoHeight || 720;

  // Center reticle box matching viewfinder overlay: top half = Ürün Kodu, bottom half = Barkod
  const boxW = vw * 0.72;
  const boxH = vh * 0.62;
  const boxX = (vw - boxW) / 2;
  const boxY = (vh - boxH) / 2;

  const codeCanvas = buildPreprocessedCanvas(videoEl, vw, vh, { x: boxX, y: boxY, w: boxW, h: boxH * 0.54 }, 'ocr');
  const fullOcrCanvas = buildPreprocessedCanvas(videoEl, vw, vh, { x: boxX, y: boxY, w: boxW, h: boxH }, 'ocr');
  const barcodePromise = knownBarcode
    ? Promise.resolve(knownBarcode)
    : decodeBarcodeFromSource(buildPreprocessedCanvas(videoEl, vw, vh, { x: boxX, y: boxY, w: boxW, h: boxH }, 'barcode'), reader);

  const worker = await getOcrWorker();
  const codeRes = await worker.recognize(codeCanvas).catch(() => ({ data: { text: '' } }));
  const fullRes = await worker.recognize(fullOcrCanvas).catch(() => ({ data: { text: '' } }));
  const barcodeValue = await barcodePromise;

  return {
    productCodeZoneText: (codeRes.data?.text || '').trim(),
    ocrText: (fullRes.data?.text || '').trim(),
    barcodeValue: barcodeValue.trim()
  };
}

export async function readLabelFromImageFile(
  file: File,
  reader?: BrowserMultiFormatReader | null
): Promise<DualZoneImageReadResult> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
    fr.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Görsel yüklenemedi.'));
    el.src = dataUrl;
  });

  const w = img.naturalWidth || 800;
  const h = img.naturalHeight || 600;
  const topCanvas = buildPreprocessedCanvas(img, w, h, { x: 0, y: 0, w, h: Math.round(h * 0.58) }, 'ocr');
  const fullCanvas = buildPreprocessedCanvas(img, w, h, undefined, 'ocr');
  const barcodePromise = decodeBarcodeFromSource(dataUrl, reader);

  const worker = await getOcrWorker();
  const topRes = await worker.recognize(topCanvas).catch(() => ({ data: { text: '' } }));
  const fullRes = await worker.recognize(fullCanvas).catch(() => ({ data: { text: '' } }));
  const barcodeValue = await barcodePromise;

  return {
    productCodeZoneText: (topRes.data?.text || '').trim(),
    ocrText: (fullRes.data?.text || '').trim(),
    barcodeValue: barcodeValue.trim(),
    previewDataUrl: dataUrl
  };
}
