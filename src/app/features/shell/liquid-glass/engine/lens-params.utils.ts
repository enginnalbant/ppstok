import { GLASS_MATERIAL_PROFILES, type GlassMaterialProfile } from '../liquid-glass-tokens.utils';
import { LENS_RESOLUTION, type QualityTier } from './glass-quality.utils';

/**
 * Phase 4.3 — PPSTOK profile token → liquid-gl@3.0.0 option mapping (single source of truth).
 * Only options that exist in liquidGL README:224-250 are emitted; fill/border/shadow/highlight stay CSS.
 */
export interface LensParams {
  readonly engine: 'auto';
  readonly snapshot: string;
  readonly content: false;
  readonly resolution: number;
  readonly refraction: number;
  readonly aberration: 0;
  readonly bevelDepth: number;
  readonly bevelWidth: number;
  readonly frost: number;
  readonly specular: boolean;
  readonly shadow: false;
  readonly tilt: false;
  readonly draggable: false;
  readonly magnify: 1;
  readonly reveal: 'none';
}

export const FROST_MAX_PX = 18;
export const SNAPSHOT_SELECTOR = '#pp-z0-env';

export function mapProfileToLensParams(
  profile: GlassMaterialProfile, tier: QualityTier, intensity: number, reducedMotion: boolean
): LensParams {
  const t = GLASS_MATERIAL_PROFILES[profile];
  const k = Math.min(1, Math.max(0, intensity));
  return {
    engine: 'auto',
    snapshot: SNAPSHOT_SELECTOR,
    content: false,
    resolution: LENS_RESOLUTION[tier] || LENS_RESOLUTION[2],
    refraction: +(t.refraction * k).toFixed(4),
    aberration: 0,
    bevelDepth: +(0.08 * k).toFixed(3),
    bevelWidth: 0.14,
    frost: Math.round(Math.min(t.blurPx, FROST_MAX_PX) * (0.5 + 0.5 * k)),
    specular: tier === 3 && !reducedMotion && k > 0,
    shadow: false,
    tilt: false,
    draggable: false,
    magnify: 1,
    reveal: 'none'
  };
}
