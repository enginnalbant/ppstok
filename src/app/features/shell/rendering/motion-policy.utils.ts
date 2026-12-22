export type MotionEngineKind = 'none' | 'css' | 'motion' | 'anime';
export type MotionDurationToken = 'instant' | 'micro' | 'standard' | 'panel' | 'spatial' | 'long-form';
export type MotionEasingToken = 'enter' | 'exit' | 'spring' | 'linear-data';

export type SemanticMotionEvent =
  | 'button-hover'
  | 'dock-hover'
  | 'window-open'
  | 'window-close'
  | 'window-drag'
  | 'split-snap'
  | 'palette-open'
  | 'toast-feedback'
  | 'onboarding-sequence';

export interface MotionPreset {
  readonly event: SemanticMotionEvent;
  readonly engine: MotionEngineKind;
  readonly durationToken: MotionDurationToken;
  readonly easingToken: MotionEasingToken;
  readonly properties: readonly ('transform' | 'opacity')[];
  readonly interruptible: boolean;
}

export interface MotionPolicyContext {
  readonly prefersReducedMotion: boolean;
  readonly tabHidden: boolean;
  readonly powerSave: boolean;
}

export interface ResolvedMotionPlan {
  readonly event: SemanticMotionEvent;
  readonly engine: MotionEngineKind;
  readonly durationMs: number;
  readonly easing: string;
  readonly interruptible: boolean;
  readonly reduced: boolean;
}

export const MOTION_DURATION_MS: Readonly<Record<MotionDurationToken, number>> = {
  instant: 0,
  micro: 90,
  standard: 180,
  panel: 240,
  spatial: 320,
  'long-form': 480
};

export const MOTION_EASING_CSS: Readonly<Record<MotionEasingToken, string>> = {
  enter: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
  spring: 'cubic-bezier(0.22, 1, 0.36, 1)',
  'linear-data': 'linear'
};

export const ANIMATION_REGISTRY: Readonly<Record<SemanticMotionEvent, MotionPreset>> = {
  'button-hover': { event: 'button-hover', engine: 'css', durationToken: 'micro', easingToken: 'enter', properties: ['opacity', 'transform'], interruptible: true },
  'dock-hover': { event: 'dock-hover', engine: 'css', durationToken: 'micro', easingToken: 'spring', properties: ['transform'], interruptible: true },
  'window-open': { event: 'window-open', engine: 'motion', durationToken: 'panel', easingToken: 'spring', properties: ['opacity', 'transform'], interruptible: true },
  'window-close': { event: 'window-close', engine: 'css', durationToken: 'standard', easingToken: 'exit', properties: ['opacity', 'transform'], interruptible: true },
  'window-drag': { event: 'window-drag', engine: 'none', durationToken: 'instant', easingToken: 'linear-data', properties: ['transform'], interruptible: true },
  'split-snap': { event: 'split-snap', engine: 'motion', durationToken: 'standard', easingToken: 'spring', properties: ['transform'], interruptible: true },
  'palette-open': { event: 'palette-open', engine: 'css', durationToken: 'micro', easingToken: 'enter', properties: ['opacity', 'transform'], interruptible: true },
  'toast-feedback': { event: 'toast-feedback', engine: 'css', durationToken: 'standard', easingToken: 'enter', properties: ['opacity', 'transform'], interruptible: true },
  'onboarding-sequence': { event: 'onboarding-sequence', engine: 'anime', durationToken: 'long-form', easingToken: 'enter', properties: ['opacity', 'transform'], interruptible: true }
};

export function resolveMotionPlan(event: SemanticMotionEvent, ctx: MotionPolicyContext): ResolvedMotionPlan {
  const preset = ANIMATION_REGISTRY[event];
  if (event === 'window-drag' || ctx.tabHidden) {
    return { event, engine: 'none', durationMs: 0, easing: 'linear', interruptible: true, reduced: true };
  }
  if (ctx.prefersReducedMotion || ctx.powerSave) {
    const fallbackMs = preset.durationToken === 'instant' ? 0 : 80;
    return {
      event,
      engine: fallbackMs === 0 ? 'none' : 'css',
      durationMs: fallbackMs,
      easing: MOTION_EASING_CSS.enter,
      interruptible: true,
      reduced: true
    };
  }
  return {
    event,
    engine: preset.engine,
    durationMs: MOTION_DURATION_MS[preset.durationToken],
    easing: MOTION_EASING_CSS[preset.easingToken],
    interruptible: preset.interruptible,
    reduced: false
  };
}

/**
 * Guarantees one animation owner per DOM element/property and cancels stale timelines.
 */
export class MotionOwnerRegistry {
  private readonly owners = new Map<string, { engine: MotionEngineKind; cancel: () => void }>();

  claim(elementKey: string, property: 'transform' | 'opacity', engine: MotionEngineKind, cancel: () => void): boolean {
    const key = `${elementKey}::${property}`;
    const existing = this.owners.get(key);
    let cancelledPrevious = false;
    if (existing) {
      existing.cancel();
      cancelledPrevious = true;
    }
    this.owners.set(key, { engine, cancel });
    return cancelledPrevious;
  }

  release(elementKey: string, property: 'transform' | 'opacity'): void {
    this.owners.delete(`${elementKey}::${property}`);
  }

  cancelAll(): void {
    for (const entry of this.owners.values()) {
      entry.cancel();
    }
    this.owners.clear();
  }

  getActiveOwnerCount(): number {
    return this.owners.size;
  }
}
