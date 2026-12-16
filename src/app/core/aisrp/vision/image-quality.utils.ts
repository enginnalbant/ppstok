import type { BoundingBox, ImageQualityReport } from '../../../models';
import { wasmAnalyzeImageQuality, wasmEnhanceRgbaFrame } from '../../wasm/wasm-aisrp';

export interface RgbaFrame { data: Uint8ClampedArray | Uint8Array; width: number; height: number; }
export interface ImageQualityThresholds { blurVarianceMin: number; contrastStdMin: number; brightnessMin: number; brightnessMax: number; }
export interface SafeRoiResult { crop: BoundingBox; targetWidth: number; targetHeight: number; scale: number; }

export const DEFAULT_IMAGE_QUALITY_THRESHOLDS: ImageQualityThresholds = {
  blurVarianceMin: 60,
  contrastStdMin: 26,
  brightnessMin: 50,
  brightnessMax: 220
};

export function toGrayscaleBuffer(frame: RgbaFrame): Uint8Array {
  const count = Math.max(0, Math.floor(frame.width * frame.height));
  const gray = new Uint8Array(count);
  const src = frame.data;
  for (let i = 0, p = 0; i < count && p + 2 < src.length; i++, p += 4) {
    gray[i] = Math.round(0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]);
  }
  return gray;
}

export function computeLaplacianVariance(gray: Uint8Array, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const lap = 4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - width] - gray[idx + width];
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  }
  return n === 0 ? 0 : Math.max(0, sumSq / n - (sum / n) ** 2);
}

export function analyzeImageQuality(frame: RgbaFrame, overrides?: Partial<ImageQualityThresholds>): ImageQualityReport {
  const t: ImageQualityThresholds = { ...DEFAULT_IMAGE_QUALITY_THRESHOLDS, ...overrides };
  const width = Math.max(0, Math.floor(frame.width));
  const height = Math.max(0, Math.floor(frame.height));
  if (width === 0 || height === 0) return { width, height, sharpnessScore: 0, brightnessScore: 0, contrastScore: 0, isBlurry: true, isLowContrast: true, needsEnhancement: true };
  const wasmRes = wasmAnalyzeImageQuality(frame.data, width, height);
  if (wasmRes) {
    const isBlurry = wasmRes.sharpnessScore < t.blurVarianceMin;
    const isLowContrast = wasmRes.contrastScore < t.contrastStdMin;
    return { width, height, sharpnessScore: wasmRes.sharpnessScore, brightnessScore: wasmRes.brightnessScore, contrastScore: wasmRes.contrastScore, isBlurry, isLowContrast, needsEnhancement: isBlurry || isLowContrast || wasmRes.brightnessScore < t.brightnessMin || wasmRes.brightnessScore > t.brightnessMax };
  }
  const gray = toGrayscaleBuffer(frame);
  let sum = 0; let sumSq = 0;
  for (let i = 0; i < gray.length; i++) { sum += gray[i]; sumSq += gray[i] * gray[i]; }
  const mean = sum / gray.length;
  const contrast = Math.sqrt(Math.max(0, sumSq / gray.length - mean * mean));
  const sharpness = computeLaplacianVariance(gray, width, height);
  const isBlurry = sharpness < t.blurVarianceMin;
  const isLowContrast = contrast < t.contrastStdMin;
  return { width, height, sharpnessScore: Math.round(sharpness * 100) / 100, brightnessScore: Math.round(mean * 100) / 100, contrastScore: Math.round(contrast * 100) / 100, isBlurry, isLowContrast, needsEnhancement: isBlurry || isLowContrast || mean < t.brightnessMin || mean > t.brightnessMax };
}

export function calculateSafeRoiAndScale(
  frameWidth: number,
  frameHeight: number,
  roiRatio: { x: number; y: number; width: number; height: number } = { x: 0.1, y: 0.15, width: 0.8, height: 0.7 },
  maxDimension = 1280
): SafeRoiResult {
  const safeW = Math.max(1, Math.floor(frameWidth));
  const safeH = Math.max(1, Math.floor(frameHeight));
  const x = Math.min(safeW - 1, Math.max(0, Math.floor(safeW * roiRatio.x)));
  const y = Math.min(safeH - 1, Math.max(0, Math.floor(safeH * roiRatio.y)));
  const width = Math.min(safeW - x, Math.max(1, Math.floor(safeW * roiRatio.width)));
  const height = Math.min(safeH - y, Math.max(1, Math.floor(safeH * roiRatio.height)));
  const longest = Math.max(width, height);
  const scale = longest > maxDimension ? maxDimension / longest : 1;
  return {
    crop: { x, y, width, height },
    targetWidth: Math.max(1, Math.round(width * scale)),
    targetHeight: Math.max(1, Math.round(height * scale)),
    scale: Math.round(scale * 1000) / 1000
  };
}

export function enhanceImageDataForDecode(
  frame: RgbaFrame,
  mode: 'contrast' | 'adaptive_threshold' = 'contrast'
): { data: Uint8ClampedArray; width: number; height: number } {
  const { width, height } = frame;
  const wasmOut = wasmEnhanceRgbaFrame(frame.data, width, height, mode);
  if (wasmOut) return { data: wasmOut, width, height };
  const gray = toGrayscaleBuffer(frame);
  const out = new Uint8ClampedArray(width * height * 4);
  if (mode === 'contrast') {
    let minVal = 255;
    let maxVal = 0;
    for (let i = 0; i < gray.length; i++) {
      if (gray[i] < minVal) minVal = gray[i];
      if (gray[i] > maxVal) maxVal = gray[i];
    }
    const span = Math.max(1, maxVal - minVal);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      const v = Math.max(0, Math.min(255, Math.round(((gray[i] - minVal) / span) * 255)));
      out[p] = out[p + 1] = out[p + 2] = v;
      out[p + 3] = 255;
    }
    return { data: out, width, height };
  }
  const stride = width + 1;
  const integral = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }
  const r = Math.max(3, Math.min(12, Math.floor(Math.min(width, height) / 16)));
  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - r);
    const y2 = Math.min(height - 1, y + r);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - r);
      const x2 = Math.min(width - 1, x + r);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum = integral[(y2 + 1) * stride + (x2 + 1)] - integral[y1 * stride + (x2 + 1)] - integral[(y2 + 1) * stride + x1] + integral[y1 * stride + x1];
      const idx = y * width + x;
      const v = gray[idx] * area < sum * 0.92 ? 0 : 255;
      const p = idx * 4;
      out[p] = out[p + 1] = out[p + 2] = v;
      out[p + 3] = 255;
    }
  }
  return { data: out, width, height };
}
