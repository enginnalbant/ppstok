/** Phase 4.6 — MotionEngine ownership matrix: exactly one owner per (element, property) pair. */
export type MotionOwner = 'css' | 'motion' | 'animejs' | 'liquidgl' | 'three';

export interface MotionOwnership {
  readonly element: string;
  readonly property: string;
  readonly owner: MotionOwner;
  readonly note: string;
}

export const MOTION_OWNERSHIP: readonly MotionOwnership[] = [
  { element: 'control/hover-focus', property: 'background,border,box-shadow,opacity', owner: 'css', note: 'state layers, token transitions' },
  { element: 'popover/menu/tooltip', property: 'opacity,transform(enter/exit)', owner: 'css', note: 'CSS transitions ≤180ms' },
  { element: 'window', property: 'transform,opacity (open/close/snap)', owner: 'motion', note: 'spring/ease via motion package' },
  { element: 'window', property: 'left/top while dragging', owner: 'css', note: 'pointer-driven transform, no tween' },
  { element: 'dock', property: 'transform (magnify)', owner: 'motion', note: 'per-icon, reduced-motion → none' },
  { element: 'stagger/sequence', property: 'opacity,transform (list reveal)', owner: 'animejs', note: 'decorative only, never data tables' },
  { element: 'lens(liquid-gl)', property: 'u_refraction,u_frost,u_specular,u_tint', owner: 'liquidgl', note: 'set only through LiquidGlassEngine; tilt/fluid disabled' },
  { element: 'z0-wallpaper', property: 'shader time / camera', owner: 'three', note: 'Z0EnvironmentEngine owns it' }
];

/** Returns conflicting duplicates (same element+property owned twice) — must be empty. */
export function findOwnershipConflicts(matrix: readonly MotionOwnership[] = MOTION_OWNERSHIP): string[] {
  const seen = new Map<string, MotionOwner>();
  const conflicts: string[] = [];
  for (const m of matrix) {
    const key = `${m.element}|${m.property}`;
    const prev = seen.get(key);
    if (prev && prev !== m.owner) conflicts.push(key);
    seen.set(key, m.owner);
  }
  return conflicts;
}
