/** Phase 4 — Quality tiers, capability detection and frame-time hysteresis (pure, framework-free). */
export type QualityTier = 0 | 1 | 2 | 3;
export type EffectsMode = 'auto' | 'full' | 'reduced' | 'off';

export interface GlassCapabilities {
  readonly webgl: boolean;
  readonly webgl2: boolean;
  readonly backdropFilter: boolean;
  readonly reducedMotion: boolean;
  readonly reducedTransparency: boolean;
  readonly deviceMemoryGb: number | null;
  readonly hardwareConcurrency: number | null;
  readonly saveData: boolean;
}

/** Max simultaneous GPU lenses per tier (Phase 1 budget = 3). */
export const MAX_GL_SURFACES: Readonly<Record<QualityTier, number>> = { 3: 3, 2: 1, 1: 0, 0: 0 };
export const LENS_RESOLUTION: Readonly<Record<QualityTier, number>> = { 3: 1.25, 2: 0.75, 1: 0, 0: 0 };

const NO_CAPS: GlassCapabilities = {
  webgl: false, webgl2: false, backdropFilter: false, reducedMotion: false,
  reducedTransparency: false, deviceMemoryGb: null, hardwareConcurrency: null, saveData: false
};

export function detectCapabilities(): GlassCapabilities {
  if (typeof window === 'undefined' || typeof document === 'undefined') return NO_CAPS;
  const win = window;
  const mq = (q: string) => typeof win.matchMedia === 'function' && win.matchMedia(q).matches;
  const probe = (kind: string): boolean => {
    try { return !!document.createElement('canvas').getContext(kind); } catch { return false; }
  };
  const nav = win.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const css = win.CSS;
  const webgl2 = probe('webgl2');
  return {
    webgl2,
    webgl: webgl2 || probe('webgl'),
    backdropFilter: !!css?.supports?.('backdrop-filter', 'blur(1px)') || !!css?.supports?.('-webkit-backdrop-filter', 'blur(1px)'),
    reducedMotion: mq('(prefers-reduced-motion: reduce)'),
    reducedTransparency: mq('(prefers-reduced-transparency: reduce)'),
    deviceMemoryGb: nav.deviceMemory ?? null,
    hardwareConcurrency: nav.hardwareConcurrency ?? null,
    saveData: nav.connection?.saveData === true
  };
}

export function selectTier(caps: GlassCapabilities, mode: EffectsMode): QualityTier {
  if (mode === 'off' || caps.reducedTransparency) return 0;
  const cssTier: QualityTier = caps.backdropFilter ? 1 : 0;
  if (!caps.webgl) return cssTier;
  if (mode === 'reduced') return 2;
  if (mode === 'full') return 3;
  const weak = caps.saveData || (caps.deviceMemoryGb !== null && caps.deviceMemoryGb <= 2)
    || (caps.hardwareConcurrency !== null && caps.hardwareConcurrency <= 2);
  if (weak) return cssTier;
  const modest = (caps.deviceMemoryGb !== null && caps.deviceMemoryGb <= 4)
    || (caps.hardwareConcurrency !== null && caps.hardwareConcurrency <= 4) || caps.reducedMotion;
  return modest ? 2 : 3;
}

export interface FrameSamplerOptions {
  readonly windowFrames: number;
  readonly downMs: number;
  readonly upMs: number;
  readonly downWindows: number;
  readonly upWindows: number;
  readonly upgradeCooldownMs: number;
}

export const DEFAULT_SAMPLER: FrameSamplerOptions = {
  windowFrames: 60, downMs: 24, upMs: 15, downWindows: 2, upWindows: 5, upgradeCooldownMs: 30_000
};

/** Hysteresis: 2 bad windows to downgrade one tier; 5 good windows + cooldown to upgrade (never above ceiling). */
export class FrameSampler {
  tier: QualityTier;
  ceiling: QualityTier;
  private readonly opts: FrameSamplerOptions;
  private sum = 0;
  private count = 0;
  private bad = 0;
  private good = 0;
  private lastChangeAt = Number.NEGATIVE_INFINITY;

  constructor(ceiling: QualityTier, opts: FrameSamplerOptions = DEFAULT_SAMPLER) {
    this.ceiling = ceiling;
    this.tier = ceiling;
    this.opts = opts;
  }

  setCeiling(ceiling: QualityTier, now: number): void {
    this.ceiling = ceiling;
    if (this.tier > ceiling) { this.tier = ceiling; this.lastChangeAt = now; }
    this.bad = 0;
    this.good = 0;
  }

  /** Returns the new tier when it changed, otherwise null. */
  push(frameMs: number, now: number): QualityTier | null {
    this.sum += frameMs;
    if (++this.count < this.opts.windowFrames) return null;
    const avg = this.sum / this.count;
    this.sum = 0;
    this.count = 0;
    if (avg > this.opts.downMs) { this.bad++; this.good = 0; }
    else if (avg < this.opts.upMs) { this.good++; this.bad = 0; }
    else { this.bad = 0; this.good = 0; }
    if (this.bad >= this.opts.downWindows && this.tier > 0) {
      this.bad = 0;
      this.lastChangeAt = now;
      this.tier = (this.tier - 1) as QualityTier;
      return this.tier;
    }
    if (this.good >= this.opts.upWindows && this.tier < this.ceiling
      && now - this.lastChangeAt >= this.opts.upgradeCooldownMs) {
      this.good = 0;
      this.lastChangeAt = now;
      this.tier = (this.tier + 1) as QualityTier;
      return this.tier;
    }
    return null;
  }
}
