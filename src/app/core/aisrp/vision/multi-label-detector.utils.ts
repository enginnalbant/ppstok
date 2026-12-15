/**
 * Layered Multi-Label Region Detector (Phase IV).
 * Supports BarcoPro (95x26mm), Aurolis cards, borderless labels, rotated labels,
 * multi-label sheets (row/column clustering), and graceful full-frame fallback.
 */
import {
  AUROLIS_CARD_TEMPLATE,
  BARCOPRO_LABEL_TEMPLATE,
  type LabelTemplateSpec,
  type NormalizedBox,
  type PixelRect,
} from './barcopro-label-layout.utils';

export type DetectedTemplateKind = LabelTemplateSpec['id'] | 'standard_rect' | 'borderless_adaptive' | 'full_frame_fallback';

export interface DetectedLabelQuality {
  readonly meanLuminance: number;
  readonly contrastScore: number;
  readonly inkDensity: number;
}

export interface DetectedLabelCandidate {
  readonly regionId: string;
  readonly templateId: DetectedTemplateKind;
  readonly bounds: PixelRect;
  readonly normalized: NormalizedBox;
  readonly rotation: 0 | 90;
  readonly aspectRatio: number;
  readonly confidence: number;
  readonly isFallback: boolean;
  readonly imageQuality: DetectedLabelQuality;
  readonly barcodeSubregion: PixelRect;
  readonly stockCodeSubregion: PixelRect;
  readonly productNameSubregion: PixelRect;
}

function projectBox(parent: PixelRect, box: NormalizedBox, maxW: number, maxH: number): PixelRect {
  const x = Math.max(0, Math.min(maxW - 1, Math.round(parent.x + parent.width * box.x)));
  const y = Math.max(0, Math.min(maxH - 1, Math.round(parent.y + parent.height * box.y)));
  return { x, y, width: Math.max(8, Math.min(maxW - x, Math.round(parent.width * box.width))), height: Math.max(8, Math.min(maxH - y, Math.round(parent.height * box.height))) };
}

function findActiveSpans(ratios: Float32Array, step: number, minThr: number, minLen: number, gapTol: number): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let start = -1; let lastActive = -1;
  for (let i = 0; i < ratios.length; i += step) {
    if (ratios[i] >= minThr) {
      if (start < 0) start = i;
      lastActive = i;
    } else if (start >= 0 && i - lastActive > gapTol) {
      if (lastActive - start >= minLen) spans.push([start, lastActive]);
      start = -1;
    }
  }
  if (start >= 0 && lastActive - start >= minLen) spans.push([start, lastActive]);
  return spans;
}

function assessFrameStats(data: Uint8ClampedArray, w: number, h: number, stepX: number, stepY: number): { mean: number; contrast: number; darkThr: number } {
  let sum = 0; let minL = 255; let maxL = 0; let n = 0;
  for (let y = 0; y < h; y += stepY * 2) {
    for (let x = 0; x < w; x += stepX * 2) {
      const idx = (y * w + x) * 4;
      const lum = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
      sum += lum; if (lum < minL) minL = lum; if (lum > maxL) maxL = lum; n++;
    }
  }
  const mean = n > 0 ? sum / n : 160;
  const contrast = maxL - minL;
  const darkThr = Math.max(80, Math.min(165, Math.round(mean - Math.max(22, contrast * 0.22))));
  return { mean: Math.round(mean), contrast, darkThr };
}

function selectTemplate(aspectRatio: number, hasBorder: boolean): { id: DetectedTemplateKind; spec: LabelTemplateSpec } {
  if (aspectRatio >= 2.2) return { id: hasBorder ? 'barcopro_150dpi' : 'borderless_adaptive', spec: BARCOPRO_LABEL_TEMPLATE };
  if (aspectRatio >= 1.15 && aspectRatio < 2.2) return { id: hasBorder ? 'aurolis_card' : 'standard_rect', spec: AUROLIS_CARD_TEMPLATE };
  return { id: 'standard_rect', spec: BARCOPRO_LABEL_TEMPLATE };
}

function toCandidate(
  index: number, bounds: PixelRect, frameW: number, frameH: number, hasBorder: boolean, isFallback: boolean, quality: DetectedLabelQuality
): DetectedLabelCandidate {
  const rotation: 0 | 90 = bounds.height > bounds.width * 1.4 ? 90 : 0;
  const aspectRatio = Number((rotation === 90 ? bounds.height / Math.max(1, bounds.width) : bounds.width / Math.max(1, bounds.height)).toFixed(2));
  const tpl = isFallback ? { id: 'full_frame_fallback' as const, spec: BARCOPRO_LABEL_TEMPLATE } : selectTemplate(aspectRatio, hasBorder);
  const ratioFit = aspectRatio >= 1.2 && aspectRatio <= 5.5 ? 0.35 : 0.15;
  const inkFit = quality.inkDensity >= 0.04 && quality.inkDensity <= 0.7 ? 0.35 : 0.12;
  const borderBonus = hasBorder ? 0.25 : 0.1;
  const confidence = Number(Math.min(0.98, Math.max(0.25, isFallback ? (quality.inkDensity >= 0.04 ? 0.58 : 0.3) : ratioFit + inkFit + borderBonus)).toFixed(2));

  return {
    regionId: `lbl-${index + 1}`,
    templateId: tpl.id,
    bounds,
    normalized: {
      x: Number((bounds.x / Math.max(1, frameW)).toFixed(4)),
      y: Number((bounds.y / Math.max(1, frameH)).toFixed(4)),
      width: Number((bounds.width / Math.max(1, frameW)).toFixed(4)),
      height: Number((bounds.height / Math.max(1, frameH)).toFixed(4)),
    },
    rotation,
    aspectRatio,
    confidence,
    isFallback,
    imageQuality: quality,
    stockCodeSubregion: projectBox(bounds, tpl.spec.stockCodeRegion, frameW, frameH),
    productNameSubregion: projectBox(bounds, tpl.spec.productNameRegion, frameW, frameH),
    barcodeSubregion: projectBox(bounds, tpl.spec.barcodeRegion, frameW, frameH),
  };
}

/** Detects 1..N independent label candidates from an RGBA frame, falling back gracefully to full ROI. */
export function detectLabelCandidatesFromFrame(
  data: Uint8ClampedArray, width: number, height: number, maxCandidates = 6
): DetectedLabelCandidate[] {
  const stepX = Math.max(1, Math.floor(width / 240));
  const stepY = Math.max(1, Math.floor(height / 180));
  const stats = assessFrameStats(data, width, height, stepX, stepY);
  const rowRatios = new Float32Array(height);
  let totalInk = 0; let sampled = 0;

  for (let y = 0; y < height; y += stepY) {
    let dark = 0; let cols = 0;
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      if (lum < stats.darkThr) dark++;
      cols++;
    }
    const r = cols > 0 ? dark / cols : 0;
    rowRatios[y] = r; totalInk += r; sampled++;
  }

  const rowGap = Math.max(stepY * 2, Math.round(height * 0.03));
  const minRowH = Math.max(24, Math.round(height * 0.11));
  const rowSpans = findActiveSpans(rowRatios, stepY, 0.035, minRowH, rowGap);
  const results: DetectedLabelCandidate[] = [];

  for (const [ry0, ry1] of rowSpans) {
    const colRatios = new Float32Array(width);
    let borderRows = 0;
    for (let y = ry0; y <= ry1; y += stepY) { if (rowRatios[y] > 0.38) borderRows++; }
    let bandInk = 0; let bandCols = 0;
    for (let x = 0; x < width; x += stepX) {
      let dark = 0; let rows = 0;
      for (let y = ry0; y <= ry1; y += stepY) {
        const i = (y * width + x) * 4;
        const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
        if (lum < stats.darkThr) dark++;
        rows++;
      }
      const r = rows > 0 ? dark / rows : 0;
      colRatios[x] = r; bandInk += r; bandCols++;
    }
    const colSpans = findActiveSpans(colRatios, stepX, 0.03, Math.max(60, Math.round(width * 0.18)), Math.max(stepX * 3, Math.round(width * 0.04)));
    for (const [cx0, cx1] of colSpans) {
      if (results.length >= maxCandidates) break;
      const bounds: PixelRect = { x: cx0, y: ry0, width: Math.min(width - cx0, cx1 - cx0 + stepX), height: Math.min(height - ry0, ry1 - ry0 + stepY) };
      const quality: DetectedLabelQuality = { meanLuminance: stats.mean, contrastScore: stats.contrast, inkDensity: Number((bandCols > 0 ? bandInk / bandCols : 0).toFixed(3)) };
      results.push(toCandidate(results.length, bounds, width, height, borderRows >= 2, false, quality));
    }
  }

  if (results.length > 0) return results.sort((a, b) => b.confidence - a.confidence);
  const fallbackQuality: DetectedLabelQuality = { meanLuminance: stats.mean, contrastScore: stats.contrast, inkDensity: Number((sampled > 0 ? totalInk / sampled : 0).toFixed(3)) };
  return [toCandidate(0, { x: 0, y: 0, width, height }, width, height, false, true, fallbackQuality)];
}
