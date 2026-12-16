import type { DecodedBarcodeFrame, UnifiedBarcodeDecoderAdapter } from '../recognition/decoder-adapter.utils';
import type { VisualLabelObservation } from '../recognition/visual-stock-matcher.utils';
import { isNonIdentifyingBarcode } from './barcopro-label-layout.utils';
import { analyzeImageQuality, calculateSafeRoiAndScale, enhanceImageDataForDecode } from './image-quality.utils';
import { observeLabelFrameWithRoiOcr } from './visual-roi-ocr.utils';
import { buildCameraConstraints } from '../capture/camera-controller.utils';
import { computeNormalizedScanRoi, type ScanRegionPreset } from './scan-region-preset.utils';

export interface ImageFileReadResult {
  decoded: DecodedBarcodeFrame | null;
  ocrText?: string;
  observation?: VisualLabelObservation;
}

export interface CapturedVideoFrame {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData?: ImageData;
  readImageData: () => ImageData;
}

/** Rolling 1-second window FPS meter used independently for Camera FPS and Recognition FPS. */
export class SlidingWindowFpsMeter {
  private readonly timestamps: number[] = [];

  record(now = Date.now()): number {
    this.timestamps.push(now);
    const cutoff = now - 1000;
    while (this.timestamps.length > 0 && this.timestamps[0] < cutoff) this.timestamps.shift();
    return this.timestamps.length;
  }

  reset(): void { this.timestamps.length = 0; }
}

export async function listVideoInputDevices(): Promise<MediaDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && Boolean(d.deviceId));
  } catch { return []; }
}

export function drawVideoFrameToCanvas(
  video: HTMLVideoElement | null,
  preset: ScanRegionPreset,
  maxDim: number,
  ensureCanvas: (w: number, h: number) => HTMLCanvasElement,
  eagerReadPixels = true
): CapturedVideoFrame | null {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0 || typeof document === 'undefined') return null;
  const roi = calculateSafeRoiAndScale(video.videoWidth, video.videoHeight, computeNormalizedScanRoi(video.videoWidth, video.videoHeight, preset), maxDim);
  const canvas = ensureCanvas(roi.targetWidth, roi.targetHeight);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, roi.crop.x, roi.crop.y, roi.crop.width, roi.crop.height, 0, 0, roi.targetWidth, roi.targetHeight);
  let cached: ImageData | undefined = eagerReadPixels ? ctx.getImageData(0, 0, roi.targetWidth, roi.targetHeight) : undefined;
  return {
    canvas, ctx, imageData: cached,
    readImageData: () => (cached ??= ctx.getImageData(0, 0, roi.targetWidth, roi.targetHeight)),
  };
}

/** Negotiates 60/30 FPS at requested resolution, falling back gracefully to 30 FPS -> 720p@30. */
export async function openPreferredCameraStream(
  deviceId: string | undefined,
  targetFps: 30 | 60,
  highRes = true,
  getUserMediaFn: (c: MediaStreamConstraints) => Promise<MediaStream> = c => navigator.mediaDevices.getUserMedia(c)
): Promise<{ stream: MediaStream; fellBackTo30Fps: boolean }> {
  const attempts: Array<{ opts: Parameters<typeof buildCameraConstraints>[0]; fallback30: boolean }> = [
    { opts: { deviceId, facingMode: 'environment', highRes, maxFps: targetFps }, fallback30: false },
    ...(targetFps === 60 ? [{ opts: { deviceId, facingMode: 'environment' as const, highRes, maxFps: 30 }, fallback30: true }] : []),
    { opts: { facingMode: 'environment', highRes: false, maxFps: 30 }, fallback30: targetFps === 60 },
  ];
  let lastErr: unknown;
  for (const a of attempts) {
    try {
      return { stream: await getUserMediaFn(buildCameraConstraints(a.opts)), fellBackTo30Fps: a.fallback30 };
    } catch (err) { lastErr = err; }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Kamera akışı açılamadı.');
}

export async function decodeCanvasWithSelectiveEnhance(
  decoder: UnifiedBarcodeDecoderAdapter,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  imageDataOrLoader: ImageData | (() => ImageData),
  onQuality?: (q: ReturnType<typeof analyzeImageQuality>) => void,
  allowEnhance = true
): Promise<{ decoded: DecodedBarcodeFrame | null; enhanced: boolean }> {
  const first = await decoder.decode(canvas);
  if (first) return { decoded: first, enhanced: false };
  if (!allowEnhance) return { decoded: null, enhanced: false };
  const imageData = typeof imageDataOrLoader === 'function' ? imageDataOrLoader() : imageDataOrLoader;
  const report = analyzeImageQuality(imageData);
  onQuality?.(report);
  if (!report.needsEnhancement) return { decoded: null, enhanced: false };
  const enh = enhanceImageDataForDecode(imageData, 'contrast');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(enh.data), enh.width, enh.height), 0, 0);
  const second = await decoder.decode(canvas);
  return { decoded: second, enhanced: Boolean(second) };
}

export async function readBarcodeOrLabelFromImageFile(
  file: File,
  decoder: UnifiedBarcodeDecoderAdapter,
  ensureCanvas: (w: number, h: number) => HTMLCanvasElement
): Promise<ImageFileReadResult> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return { decoded: null };
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const el = new Image();
      el.onload = () => res(el); el.onerror = () => rej(new Error('Görsel okunamadı.')); el.src = url;
    });
    const roi = calculateSafeRoiAndScale(img.naturalWidth || img.width, img.naturalHeight || img.height, { x: 0, y: 0, width: 1, height: 1 }, 1280);
    const canvas = ensureCanvas(roi.targetWidth, roi.targetHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { decoded: null };
    ctx.drawImage(img, 0, 0, roi.targetWidth, roi.targetHeight);
    await decoder.init();
    const imageData = ctx.getImageData(0, 0, roi.targetWidth, roi.targetHeight);
    const { decoded } = await decodeCanvasWithSelectiveEnhance(decoder, canvas, ctx, imageData);
    if (decoded && decoded.validation.checkDigitValid && !isNonIdentifyingBarcode(decoded.rawValue)) return { decoded };
    const observation = await observeLabelFrameWithRoiOcr(canvas, imageData, { barcodeValue: decoded?.rawValue, stopAfterCode: true });
    return { decoded: null, ocrText: observation.rawFrameText, observation };
  } finally { URL.revokeObjectURL(url); }
}
