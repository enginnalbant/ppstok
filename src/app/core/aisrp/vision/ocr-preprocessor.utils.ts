/**
 * Advanced Computer Vision & OCR Preprocessing Engine:
 * - Otsu optimal threshold binarization
 * - Unsharp-mask edge sharpening for small printed stock codes
 * - Auto-inversion for light-on-dark industrial labels
 * - 90/180/270-degree rotation for angled/sideways labels
 */
import { toGrayscaleBuffer, type RgbaFrame } from './image-quality.utils';
import { wasmComputeOtsuThreshold } from '../../wasm/wasm-aisrp';

export type OcrPreprocessFilter = 'auto_otsu' | 'sharpen_contrast' | 'inverted_otsu';

export interface ProcessedOcrFrame {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly threshold: number;
  readonly inverted: boolean;
}

/** Computes Otsu's optimal global binarization threshold (0..255). */
export function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length || 1;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestT = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const diff = mB - mF;
    const between = wB * wF * diff * diff;
    if (between > maxVar) { maxVar = between; bestT = t; }
  }
  return bestT;
}

/** Applies 3x3 unsharp-mask sharpening on grayscale pixels to crisp printed fonts. */
export function sharpenGrayscale(gray: Uint8Array, width: number, height: number, amount = 0.65): Uint8Array {
  const out = new Uint8Array(gray.length);
  if (width < 3 || height < 3) { out.set(gray); return out; }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) { out[idx] = gray[idx]; continue; }
      const blur = (gray[idx - 1] + gray[idx + 1] + gray[idx - width] + gray[idx + width]) * 0.25;
      const val = Math.round(gray[idx] + amount * (gray[idx] - blur));
      out[idx] = val < 0 ? 0 : val > 255 ? 255 : val;
    }
  }
  return out;
}

export function preprocessFrameForOcr(frame: RgbaFrame, filter: OcrPreprocessFilter = 'auto_otsu'): ProcessedOcrFrame {
  const { width, height } = frame;
  const sharp = sharpenGrayscale(toGrayscaleBuffer(frame), width, height, 0.7);
  const threshold = wasmComputeOtsuThreshold(frame.data, width * height) ?? computeOtsuThreshold(sharp);
  let darkCount = 0;
  for (let i = 0; i < sharp.length; i++) if (sharp[i] <= threshold) darkCount++;
  const mostlyDark = darkCount > sharp.length * 0.62;
  const invert = filter === 'inverted_otsu' || (filter === 'auto_otsu' && mostlyDark);
  const out = new Uint8ClampedArray(width * height * 4);

  if (filter === 'sharpen_contrast') {
    let minV = 255; let maxV = 0;
    for (let i = 0; i < sharp.length; i++) { if (sharp[i] < minV) minV = sharp[i]; if (sharp[i] > maxV) maxV = sharp[i]; }
    const span = Math.max(1, maxV - minV);
    for (let i = 0, p = 0; i < sharp.length; i++, p += 4) {
      const v = Math.round(((sharp[i] - minV) / span) * 255);
      out[p] = out[p + 1] = out[p + 2] = v; out[p + 3] = 255;
    }
    return { data: out, width, height, threshold, inverted: false };
  }

  for (let i = 0, p = 0; i < sharp.length; i++, p += 4) {
    const isInk = invert ? sharp[i] > threshold : sharp[i] <= threshold;
    const v = isInk ? 0 : 255;
    out[p] = out[p + 1] = out[p + 2] = v; out[p + 3] = 255;
  }
  return { data: out, width, height, threshold, inverted: invert };
}

/** Rotates an HTMLCanvasElement by 0/90/180/270 degrees for angled label recovery. */
export function rotateCanvas(source: HTMLCanvasElement, angleDeg: 0 | 90 | 180 | 270): HTMLCanvasElement {
  if (angleDeg === 0 || typeof document === 'undefined') return source;
  const out = document.createElement('canvas');
  const swap = angleDeg === 90 || angleDeg === 270;
  out.width = swap ? source.height : source.width;
  out.height = swap ? source.width : source.height;
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}
