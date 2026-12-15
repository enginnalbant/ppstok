import type { NormalizedBox } from './barcopro-label-layout.utils';

export type ScanRegionPreset = 'single_10x3' | 'multi_10x6' | 'full';

export interface ScanRegionSpec {
  readonly id: ScanRegionPreset;
  readonly labelTr: string;
  readonly physicalSizeLabelTr: string;
  readonly aspectRatio: number; // width / height
  readonly widthFraction: number;
}

export const SCAN_REGION_SPECS: Readonly<Record<ScanRegionPreset, ScanRegionSpec>> = {
  single_10x3: {
    id: 'single_10x3',
    labelTr: 'Tekli Etiket (10×3 cm)',
    physicalSizeLabelTr: '10 × 3 cm',
    aspectRatio: 10 / 3,
    widthFraction: 0.88,
  },
  multi_10x6: {
    id: 'multi_10x6',
    labelTr: 'Çoklu Alan (10×6 cm)',
    physicalSizeLabelTr: '10 × 6 cm',
    aspectRatio: 10 / 6,
    widthFraction: 0.90,
  },
  full: {
    id: 'full',
    labelTr: 'Tam Ekran',
    physicalSizeLabelTr: 'Tam Kare',
    aspectRatio: 16 / 10,
    widthFraction: 0.94,
  },
};

/**
 * Computes a centered normalized ROI crop box matching the physical label aspect ratio
 * (e.g. 10cm x 3cm = 3.33:1 for single-label mode) given the actual video frame dimensions.
 */
export function computeNormalizedScanRoi(
  videoWidth: number,
  videoHeight: number,
  preset: ScanRegionPreset
): NormalizedBox {
  if (preset === 'full') return { x: 0.03, y: 0.04, width: 0.94, height: 0.92 };
  const spec = SCAN_REGION_SPECS[preset];
  const vw = Math.max(1, videoWidth);
  const vh = Math.max(1, videoHeight);

  const boxPxW = vw * spec.widthFraction;
  const idealPxH = boxPxW / spec.aspectRatio;
  const maxPxH = vh * (preset === 'single_10x3' ? 0.50 : 0.78);
  const clampedPxH = Math.max(vh * 0.16, Math.min(maxPxH, idealPxH));
  const finalPxW = Math.min(vw * 0.94, clampedPxH * spec.aspectRatio);

  const wNorm = Number((finalPxW / vw).toFixed(4));
  const hNorm = Number((clampedPxH / vh).toFixed(4));
  return {
    x: Number(((1 - wNorm) / 2).toFixed(4)),
    y: Number(((1 - hNorm) / 2).toFixed(4)),
    width: wNorm,
    height: hNorm,
  };
}
