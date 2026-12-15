/**
 * Exact visual layout specification & ROI detector for printed Aurolis / BarcoPro 150 DPI labels.
 * Measured directly from BarcoPro_Baski_150DPI_(1).pdf / .docx:
 *  - Sheet: A4 (1240x1754 px @ 150 DPI), 2 cols x 10 rows = 20 labels/page
 *  - Label cell: 560x153 px (aspect ratio 3.66:1, ~95x26 mm), solid rectangular border
 *  - Band 1 (Stock Code):   y = 0.06..0.20 (measured 0.105..0.157), centered bold uppercase
 *  - Band 2 (Product Name): y = 0.20..0.46 (measured 0.222..0.320), centered bold uppercase TR
 *  - Band 3 (1D Barcode):   y = 0.48..0.94 (measured 0.523..0.908), centered vertical bars
 */

export interface NormalizedBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface LabelTemplateSpec {
  readonly id: 'barcopro_150dpi' | 'aurolis_card';
  readonly name: string;
  readonly aspectRatio: number;
  readonly stockCodeRegion: NormalizedBox;
  readonly productNameRegion: NormalizedBox;
  readonly barcodeRegion: NormalizedBox;
}

export interface DetectedLabelRegions {
  readonly templateId: LabelTemplateSpec['id'];
  readonly detectedBorder: boolean;
  readonly labelBounds: PixelRect;
  readonly stockCodeRect: PixelRect;
  readonly productNameRect: PixelRect;
  readonly barcodeRect: PixelRect;
}

export const BARCOPRO_LABEL_TEMPLATE: LabelTemplateSpec = {
  id: 'barcopro_150dpi',
  name: 'BarcoPro 150 DPI Stok Etiketi (95x26mm)',
  aspectRatio: 560 / 153,
  stockCodeRegion: { x: 0.12, y: 0.04, width: 0.76, height: 0.17 },
  productNameRegion: { x: 0.03, y: 0.19, width: 0.94, height: 0.28 },
  barcodeRegion: { x: 0.12, y: 0.48, width: 0.76, height: 0.46 },
};

export const AUROLIS_CARD_TEMPLATE: LabelTemplateSpec = {
  id: 'aurolis_card',
  name: 'Aurolis Dijital Barkod Kartı',
  aspectRatio: 1.45,
  stockCodeRegion: { x: 0.15, y: 0.12, width: 0.70, height: 0.12 },
  productNameRegion: { x: 0.05, y: 0.24, width: 0.90, height: 0.24 },
  barcodeRegion: { x: 0.12, y: 0.56, width: 0.76, height: 0.36 },
};

/**
 * Detects non-identifying barcodes (e.g. BarcoPro sheets where Column C stock qty "0" or "1"
 * was printed into the barcode field). These must NEVER trigger random stock lookup.
 */
export function isNonIdentifyingBarcode(rawValue: string): boolean {
  const cleaned = rawValue.trim();
  if (cleaned.length < 4) return true;
  if (/^0+$/.test(cleaned)) return true;
  if (/^-?\d{1,3}$/.test(cleaned)) return true;
  return false;
}

function projectSubRect(parent: PixelRect, box: NormalizedBox, maxW: number, maxH: number): PixelRect {
  const x = Math.max(0, Math.min(maxW - 1, Math.round(parent.x + parent.width * box.x)));
  const y = Math.max(0, Math.min(maxH - 1, Math.round(parent.y + parent.height * box.y)));
  const width = Math.max(8, Math.min(maxW - x, Math.round(parent.width * box.width)));
  const height = Math.max(8, Math.min(maxH - y, Math.round(parent.height * box.height)));
  return { x, y, width, height };
}

/**
 * Locates rectangular BarcoPro label boundaries in an RGBA ImageData frame using horizontal
 * and vertical dark-edge projection, then projects the 3 exact identifier ROIs.
 */
export function detectLabelRegionsFromFrame(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  template: LabelTemplateSpec = BARCOPRO_LABEL_TEMPLATE
): DetectedLabelRegions {
  const darkRowRatio = new Float32Array(height);
  const darkColRatio = new Float32Array(width);
  const stepX = Math.max(1, Math.floor(width / 240));
  const stepY = Math.max(1, Math.floor(height / 160));

  // Compute adaptive ink threshold from frame average luminance so gray paper / varied lighting works
  let lumSum = 0; let samples = 0;
  for (let y = 0; y < height; y += stepY * 2) {
    for (let x = 0; x < width; x += stepX * 2) {
      const i = (y * width + x) * 4;
      lumSum += (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      samples++;
    }
  }
  const meanLum = samples > 0 ? lumSum / samples : 160;
  const darkThr = Math.max(85, Math.min(155, Math.round(meanLum * 0.72)));

  let inkRows = 0;
  for (let y = 0; y < height; y += stepY) {
    let dark = 0; let total = 0;
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      if (lum < darkThr) dark++;
      total++;
    }
    const ratio = total > 0 ? dark / total : 0;
    darkRowRatio[y] = ratio;
    if (ratio >= 0.04 && ratio <= 0.75) inkRows++;
  }

  for (let x = 0; x < width; x += stepX) {
    let dark = 0; let total = 0;
    for (let y = 0; y < height; y += stepY) {
      const i = (y * width + x) * 4;
      const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      if (lum < darkThr) dark++;
      total++;
    }
    darkColRatio[x] = total > 0 ? dark / total : 0;
  }

  let top = -1; let bottom = -1;
  for (let y = 0; y < height; y += stepY) {
    if (darkRowRatio[y] > 0.42) { if (top < 0) top = y; bottom = y; }
  }
  let left = -1; let right = -1;
  for (let x = 0; x < width; x += stepX) {
    if (darkColRatio[x] > 0.35) { if (left < 0) left = x; right = x; }
  }

  const validBorder =
    top >= 0 && bottom - top >= Math.max(40, height * 0.25) &&
    left >= 0 && right - left >= Math.max(100, width * 0.35);
  const sampledRows = Math.max(1, Math.ceil(height / stepY));
  const hasPrintedContent = inkRows / sampledRows >= 0.14;

  const labelBounds: PixelRect = validBorder
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : { x: 0, y: 0, width, height };

  return {
    templateId: template.id,
    detectedBorder: validBorder || hasPrintedContent,
    labelBounds,
    stockCodeRect: projectSubRect(labelBounds, template.stockCodeRegion, width, height),
    productNameRect: projectSubRect(labelBounds, template.productNameRegion, width, height),
    barcodeRect: projectSubRect(labelBounds, template.barcodeRegion, width, height),
  };
}
