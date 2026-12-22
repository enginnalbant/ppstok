import type { GlassMaterialProfile } from '../liquid-glass-tokens.utils';
import { MAX_GL_SURFACES, type QualityTier } from './glass-quality.utils';
import { mapProfileToLensParams, type LensParams } from './lens-params.utils';

export interface LensHandle { destroy(): void; }
export type LensFactory = (target: string, params: LensParams, zIndex: number | undefined) => Promise<LensHandle | null>;

export interface SurfaceOptions {
  readonly priority?: number;      // modal 100 > focused window 80 > floating 50 > other 10
  readonly businessCritical?: boolean;
  readonly zIndex?: number;
}

interface SurfaceRecord {
  readonly id: string;
  readonly target: string;
  profile: GlassMaterialProfile;
  opts: SurfaceOptions;
  visible: boolean;
  handle: LensHandle | null;
  pending: number;   // generation of in-flight creation (0 = none)
}

export interface EngineCounters { created: number; destroyed: number; live: number; surfaces: number; }

/**
 * Phase 4.2 — framework-free LiquidGlassEngine core.
 * Registry + reconcile (dirty-flag, coalesced). liquidGL owns its own rAF loop; the engine guarantees that
 * every lens whose surface is hidden / over budget / unregistered / paused is destroyed, so with 0 live
 * lenses no liquidGL renderer or canvas stays alive.
 */
export class LiquidGlassCore {
  private readonly surfaces = new Map<string, SurfaceRecord>();
  private tier: QualityTier = 3;
  private intensity = 1;
  private paused = false;
  private reducedMotion = false;
  private dirty = false;
  private gen = 0;
  private disposed = false;
  private created = 0;
  private destroyed = 0;
  private readonly onChange: () => void;
  private readonly factory: LensFactory;
  private readonly schedule: (fn: () => void) => void;

  constructor(
    factory: LensFactory,
    schedule: (fn: () => void) => void = fn => queueMicrotask(fn),
    onChange: () => void = () => undefined
  ) { this.factory = factory; this.schedule = schedule; this.onChange = onChange; }

  registerSurface(id: string, target: string, profile: GlassMaterialProfile, opts: SurfaceOptions = {}): void {
    if (this.disposed) return;
    const prev = this.surfaces.get(id);
    if (prev) { this.updateSurface(id, { profile, opts }); return; }
    this.surfaces.set(id, { id, target, profile, opts, visible: true, handle: null, pending: 0 });
    this.markDirty();
  }

  updateSurface(id: string, patch: { profile?: GlassMaterialProfile; opts?: SurfaceOptions; visible?: boolean }): void {
    const s = this.surfaces.get(id);
    if (!s) return;
    if (patch.profile) s.profile = patch.profile;
    if (patch.opts) s.opts = patch.opts;
    if (patch.visible !== undefined) s.visible = patch.visible;
    this.dropHandle(s);       // params changed → recreate (liquid-gl has no live param setter besides setTint)
    this.markDirty();
  }

  unregisterSurface(id: string): void {
    const s = this.surfaces.get(id);
    if (!s) return;
    this.dropHandle(s);
    this.surfaces.delete(id);
    this.markDirty();
  }

  setGlobalIntensity(v: number): void { this.intensity = Math.min(1, Math.max(0, v)); this.recreateAll(); }
  setQualityTier(t: QualityTier): void { if (t !== this.tier) { this.tier = t; this.recreateAll(); } }
  setReducedMotion(v: boolean): void { if (v !== this.reducedMotion) { this.reducedMotion = v; this.recreateAll(); } }
  pause(): void { this.paused = true; this.markDirty(); }
  resume(): void { this.paused = false; this.markDirty(); }

  /** WebGL/WebGPU context lost: tear everything down; caller falls back to Tier 1 until restore. */
  handleContextLost(): void { this.tier = this.tier > 1 ? 1 : this.tier; this.recreateAll(); }

  /** Unregister every surface (engine stays usable). */
  clear(): void {
    for (const s of this.surfaces.values()) this.dropHandle(s);
    this.surfaces.clear();
    this.onChange();
  }

  dispose(): void {
    this.disposed = true;
    for (const s of this.surfaces.values()) this.dropHandle(s);
    this.surfaces.clear();
    this.onChange();
  }

  getTier(): QualityTier { return this.tier; }
  counters(): EngineCounters {
    return { created: this.created, destroyed: this.destroyed, live: this.created - this.destroyed, surfaces: this.surfaces.size };
  }
  activeIds(): string[] { return [...this.surfaces.values()].filter(s => s.handle).map(s => s.id); }

  private recreateAll(): void { for (const s of this.surfaces.values()) this.dropHandle(s); this.markDirty(); }

  private markDirty(): void {
    if (this.dirty || this.disposed) return;
    this.dirty = true;
    this.schedule(() => { this.dirty = false; void this.reconcile(); });
  }

  private dropHandle(s: SurfaceRecord): void {
    s.pending = 0;
    if (!s.handle) return;
    try { s.handle.destroy(); } catch { /* teardown is best-effort */ }
    s.handle = null;
    this.destroyed++;
  }

  private async reconcile(): Promise<void> {
    if (this.disposed) return;
    const budget = this.paused ? 0 : MAX_GL_SURFACES[this.tier];
    const eligible = [...this.surfaces.values()]
      .filter(s => s.visible && !s.opts.businessCritical)
      .sort((a, b) => (b.opts.priority ?? 10) - (a.opts.priority ?? 10));
    const winners = new Set(eligible.slice(0, budget).map(s => s.id));
    for (const s of this.surfaces.values()) if (!winners.has(s.id)) this.dropHandle(s);   // overflow → Tier-1 CSS
    await Promise.all(eligible.filter(s => winners.has(s.id) && !s.handle && !s.pending).map(s => this.create(s)));
    this.onChange();
  }

  private async create(s: SurfaceRecord): Promise<void> {
    const mine = ++this.gen;
    s.pending = mine;
    const params = mapProfileToLensParams(s.profile, this.tier, this.intensity, this.reducedMotion);
    let handle: LensHandle | null = null;
    try { handle = await this.factory(s.target, params, s.opts.zIndex); } catch { handle = null; }
    if (!handle) { if (s.pending === mine) s.pending = 0; return; }
    if (this.disposed || s.pending !== mine || !this.surfaces.has(s.id)) {   // stale: surface changed while creating
      this.created++;
      this.destroyed++;
      try { handle.destroy(); } catch { /* ignore */ }
      return;
    }
    s.pending = 0;
    s.handle = handle;
    this.created++;
  }
}
