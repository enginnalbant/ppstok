import type { BrowserMultiFormatReader } from '@zxing/browser';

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
      const worker = await createWorker('eng');
      return worker as unknown as TesseractWorkerLike;
    })().catch(err => {
      ocrWorkerPromise = null;
      throw err;
    });
  }
  return ocrWorkerPromise;
}

function buildPreprocessedCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  crop?: { x: number; y: number; w: number; h: number }
): HTMLCanvasElement {
  const sx = crop ? Math.max(0, Math.floor(crop.x)) : 0;
  const sy = crop ? Math.max(0, Math.floor(crop.y)) : 0;
  const sw = crop ? Math.max(1, Math.floor(crop.w)) : srcWidth;
  const sh = crop ? Math.max(1, Math.floor(crop.h)) : srcHeight;
  const scale = sw < 600 ? 2 : 1;

  const canvas = document.createElement('canvas');
  canvas.width = Math.min(1600, sw * scale);
  canvas.height = Math.min(1200, sh * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = lum > 152 ? 255 : lum < 95 ? 0 : Math.max(0, Math.min(255, (lum - 128) * 1.85 + 128));
    d[i] = boosted;
    d[i + 1] = boosted;
    d[i + 2] = boosted;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

async function decodeBarcodeFromDataUrl(
  dataUrl: string,
  reader?: BrowserMultiFormatReader | null
): Promise<string> {
  try {
    let activeReader = reader;
    if (!activeReader) {
      const { BrowserMultiFormatReader: ReaderCtor } = await import('@zxing/browser');
      activeReader = new ReaderCtor();
    }
    const result = await activeReader.decodeFromImageUrl(dataUrl);
    return result?.getText()?.trim() || '';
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

  const codeCanvas = buildPreprocessedCanvas(videoEl, vw, vh, { x: boxX, y: boxY, w: boxW, h: boxH * 0.54 });
  const fullCanvas = buildPreprocessedCanvas(videoEl, vw, vh, { x: boxX, y: boxY, w: boxW, h: boxH });

  const worker = await getOcrWorker();
  const [codeRes, fullRes, barcodeValue] = await Promise.all([
    worker.recognize(codeCanvas).catch(() => ({ data: { text: '' } })),
    worker.recognize(fullCanvas).catch(() => ({ data: { text: '' } })),
    knownBarcode ? Promise.resolve(knownBarcode) : decodeBarcodeFromDataUrl(fullCanvas.toDataURL('image/png'), reader)
  ]);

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
  const topCanvas = buildPreprocessedCanvas(img, w, h, { x: 0, y: 0, w, h: Math.round(h * 0.58) });
  const fullCanvas = buildPreprocessedCanvas(img, w, h);

  const worker = await getOcrWorker();
  const [topRes, fullRes, barcodeValue] = await Promise.all([
    worker.recognize(topCanvas).catch(() => ({ data: { text: '' } })),
    worker.recognize(fullCanvas).catch(() => ({ data: { text: '' } })),
    decodeBarcodeFromDataUrl(dataUrl, reader)
  ]);

  return {
    productCodeZoneText: (topRes.data?.text || '').trim(),
    ocrText: (fullRes.data?.text || '').trim(),
    barcodeValue: barcodeValue.trim(),
    previewDataUrl: dataUrl
  };
}
