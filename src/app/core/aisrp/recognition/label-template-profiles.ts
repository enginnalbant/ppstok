/** Measured normalized field regions for the supplied Port Pilates label PDFs. */
export type AisrpLabelTemplateId = 'auto' | 'port-pilates-90x25' | 'port-pilates-150x100';

export interface NormalizedLabelRegion {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface AisrpLabelTemplateProfile {
  readonly id: Exclude<AisrpLabelTemplateId, 'auto'>;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly aspectRatio: number;
  readonly brandRegion: NormalizedLabelRegion;
  readonly productNameRegion: NormalizedLabelRegion;
  readonly productCodeRegion: NormalizedLabelRegion;
  /** Human-readable text printed directly beneath the barcode bars. */
  readonly barcodeTextRegion: NormalizedLabelRegion;
  /** Verified on all four supplied examples: barcode payload mirrors productCode. */
  readonly barcodePayloadRule: 'same-as-product-code';
}

export const PORT_PILATES_LABEL_TEMPLATES: readonly AisrpLabelTemplateProfile[] = [
  {
    id: 'port-pilates-90x25',
    widthMm: 90,
    heightMm: 25,
    aspectRatio: 3.6,
    brandRegion: { x: 0, y: 0, width: 0.712, height: 0.442 },
    productNameRegion: { x: 0.005, y: 0.594, width: 0.318, height: 0.396 },
    productCodeRegion: { x: 0.327, y: 0.594, width: 0.177, height: 0.396 },
    barcodeTextRegion: { x: 0.504, y: 0.84, width: 0.208, height: 0.15 },
    barcodePayloadRule: 'same-as-product-code'
  },
  {
    id: 'port-pilates-150x100',
    widthMm: 150,
    heightMm: 100,
    aspectRatio: 1.5,
    brandRegion: { x: 0.005, y: 0.005, width: 0.73, height: 0.22 },
    productNameRegion: { x: 0.005, y: 0.261, width: 0.731, height: 0.182 },
    productCodeRegion: { x: 0.005, y: 0.48, width: 0.231, height: 0.296 },
    barcodeTextRegion: { x: 0.236, y: 0.675, width: 0.5, height: 0.09 },
    barcodePayloadRule: 'same-as-product-code'
  }
] as const;

export function getPortPilatesLabelTemplate(id: AisrpLabelTemplateId): AisrpLabelTemplateProfile | null {
  return PORT_PILATES_LABEL_TEMPLATES.find(profile => profile.id === id) ?? null;
}

export function detectPortPilatesLabelTemplate(aspectRatio: number, tolerance = 0.28): AisrpLabelTemplateProfile | null {
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) return null;
  const ranked = PORT_PILATES_LABEL_TEMPLATES
    .map(profile => ({ profile, delta: Math.abs(Math.log(aspectRatio / profile.aspectRatio)) }))
    .sort((a, b) => a.delta - b.delta);
  return ranked[0] && ranked[0].delta <= tolerance ? ranked[0].profile : null;
}
