export type ZLayerId = 'Z0' | 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5' | 'Z6' | 'Z7' | 'Z8' | 'Z9';

export interface ZLayerPolicy {
  readonly id: ZLayerId;
  readonly tokenName: string;
  readonly zIndex: number;
  readonly owner: string;
  readonly receivesPointerEvents: boolean;
  readonly blocksBelow: boolean;
  readonly participatesInFocus: boolean;
  readonly includedInPrint: boolean;
  /**
   * Non-negotiable product rule: structural layers (Z0..Z9) NEVER receive liquid glass.
   * Only UI components mounted ON TOP of layers may use liquid glass materials.
   */
  readonly allowLayerLiquidGlass: false;
  readonly allowsGlassComponentsOnTop: boolean;
}

export const Z_LAYER_COMPOSITION_MAP: Readonly<Record<ZLayerId, ZLayerPolicy>> = {
  Z0: { id: 'Z0', tokenName: '--layer-env', zIndex: 0, owner: 'shell-environment', receivesPointerEvents: false, blocksBelow: false, participatesInFocus: false, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: false },
  Z1: { id: 'Z1', tokenName: '--layer-workspace', zIndex: 10, owner: 'shell-workspace-stage', receivesPointerEvents: true, blocksBelow: false, participatesInFocus: true, includedInPrint: true, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z2: { id: 'Z2', tokenName: '--layer-window', zIndex: 100, owner: 'window-manager', receivesPointerEvents: true, blocksBelow: false, participatesInFocus: true, includedInPrint: true, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z3: { id: 'Z3', tokenName: '--layer-window-local', zIndex: 300, owner: 'window-portal-host', receivesPointerEvents: true, blocksBelow: false, participatesInFocus: true, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z4: { id: 'Z4', tokenName: '--layer-chrome', zIndex: 400, owner: 'shell-chrome', receivesPointerEvents: true, blocksBelow: false, participatesInFocus: true, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z5: { id: 'Z5', tokenName: '--layer-global-overlay', zIndex: 500, owner: 'overlay-coordinator', receivesPointerEvents: true, blocksBelow: false, participatesInFocus: true, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z6: { id: 'Z6', tokenName: '--layer-modal', zIndex: 600, owner: 'overlay-coordinator', receivesPointerEvents: true, blocksBelow: true, participatesInFocus: true, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z7: { id: 'Z7', tokenName: '--layer-critical', zIndex: 700, owner: 'system-blocker', receivesPointerEvents: true, blocksBelow: true, participatesInFocus: true, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z8: { id: 'Z8', tokenName: '--layer-dev', zIndex: 800, owner: 'dev-diagnostics', receivesPointerEvents: true, blocksBelow: false, participatesInFocus: false, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: true },
  Z9: { id: 'Z9', tokenName: '--layer-os', zIndex: 9999, owner: 'browser-os', receivesPointerEvents: true, blocksBelow: true, participatesInFocus: true, includedInPrint: false, allowLayerLiquidGlass: false, allowsGlassComponentsOnTop: false }
};

export function resolveLayerPolicy(id: ZLayerId): ZLayerPolicy {
  return Z_LAYER_COMPOSITION_MAP[id];
}

export function isLayerAbove(higher: ZLayerId, lower: ZLayerId): boolean {
  return Z_LAYER_COMPOSITION_MAP[higher].zIndex > Z_LAYER_COMPOSITION_MAP[lower].zIndex;
}

export function assertNoLiquidGlassOnLayer(id: ZLayerId, requestedLiquidGlassOnLayer: boolean): void {
  if (requestedLiquidGlassOnLayer) {
    throw new Error(`Structural layer ${id} cannot apply liquid glass directly; apply liquid glass to components mounted on top of ${id}.`);
  }
}

export function validateLayerStackOrder(): boolean {
  const ordered: readonly ZLayerId[] = ['Z0', 'Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7', 'Z8', 'Z9'];
  for (let i = 1; i < ordered.length; i++) {
    const prev = Z_LAYER_COMPOSITION_MAP[ordered[i - 1]];
    const curr = Z_LAYER_COMPOSITION_MAP[ordered[i]];
    if (curr.zIndex <= prev.zIndex || curr.allowLayerLiquidGlass !== false) return false;
  }
  return true;
}
