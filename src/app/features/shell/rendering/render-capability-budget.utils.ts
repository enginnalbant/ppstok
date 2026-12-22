export type CapabilityTier = 'full' | 'enhanced' | 'standard' | 'safe' | 'offline-limited';

export interface CapabilityProbeInput {
  readonly webgpu: boolean;
  readonly webgl2: boolean;
  readonly backdropFilter: boolean;
  readonly prefersReducedMotion: boolean;
  readonly prefersReducedTransparency: boolean;
  readonly highContrast: boolean;
  readonly lowPowerOrMemoryPressure: boolean;
  readonly offlineStorageLimited: boolean;
  readonly gpuDeviceLost?: boolean;
}

export interface GpuSurfaceBudget {
  readonly maxConcurrentLenses: number;
  readonly maxScenePixelRatio: number;
  readonly pauseAfterHiddenMs: number;
  readonly targetFps: 60 | 30 | 0;
}

export interface PerformanceBudgetSpec {
  readonly initialRouteJsKbMax: number;
  readonly clsMax: number;
  readonly lcpMsMax: number;
  readonly interactionP95MsMax: number;
  readonly longTaskDemotionMs: number;
  readonly rowWorkloads: readonly number[];
  readonly windowCounts: readonly number[];
  readonly lensCounts: readonly number[];
}

export const RENDER_PERFORMANCE_BUDGETS: PerformanceBudgetSpec = {
  initialRouteJsKbMax: 250,
  clsMax: 0.1,
  lcpMsMax: 2500,
  interactionP95MsMax: 100,
  longTaskDemotionMs: 100,
  rowWorkloads: [2500, 10000, 50000],
  windowCounts: [2, 6, 12],
  lensCounts: [0, 2, 5]
};

export const CAPABILITY_TIER_BUDGETS: Readonly<Record<CapabilityTier, GpuSurfaceBudget>> = {
  full: { maxConcurrentLenses: 3, maxScenePixelRatio: 1.5, pauseAfterHiddenMs: 0, targetFps: 60 },
  enhanced: { maxConcurrentLenses: 2, maxScenePixelRatio: 1.25, pauseAfterHiddenMs: 0, targetFps: 60 },
  standard: { maxConcurrentLenses: 0, maxScenePixelRatio: 1, pauseAfterHiddenMs: 0, targetFps: 30 },
  safe: { maxConcurrentLenses: 0, maxScenePixelRatio: 1, pauseAfterHiddenMs: 0, targetFps: 0 },
  'offline-limited': { maxConcurrentLenses: 0, maxScenePixelRatio: 1, pauseAfterHiddenMs: 0, targetFps: 30 }
};

export function resolveCapabilityTier(probe: CapabilityProbeInput): CapabilityTier {
  if (probe.prefersReducedTransparency || probe.highContrast || probe.prefersReducedMotion || probe.lowPowerOrMemoryPressure) {
    return 'safe';
  }
  if (probe.offlineStorageLimited) {
    return 'offline-limited';
  }
  if (!probe.gpuDeviceLost && probe.webgpu && probe.webgl2) {
    return 'full';
  }
  if (!probe.gpuDeviceLost && probe.webgl2) {
    return 'enhanced';
  }
  if (probe.backdropFilter) {
    return 'standard';
  }
  return 'safe';
}

export function demoteCapabilityTierOnLongTask(
  currentTier: CapabilityTier,
  observedLongTaskMs: number
): { nextTier: CapabilityTier; demoted: boolean; reason?: string } {
  if (observedLongTaskMs <= RENDER_PERFORMANCE_BUDGETS.longTaskDemotionMs) {
    return { nextTier: currentTier, demoted: false };
  }
  const order: readonly CapabilityTier[] = ['full', 'enhanced', 'standard', 'safe'];
  const idx = order.indexOf(currentTier);
  if (idx === -1 || idx === order.length - 1) {
    return { nextTier: currentTier, demoted: false };
  }
  return {
    nextTier: order[idx + 1],
    demoted: true,
    reason: `Ana iş parçacığı görev süresi (${observedLongTaskMs}ms > ${RENDER_PERFORMANCE_BUDGETS.longTaskDemotionMs}ms) nedeniyle görsel katman düşürüldü.`
  };
}

export function evaluateBudgetCompliance(metrics: {
  initialRouteJsKb: number;
  cls: number;
  lcpMs: number;
  interactionP95Ms: number;
}): { passed: boolean; violations: readonly string[] } {
  const violations: string[] = [];
  if (metrics.initialRouteJsKb > RENDER_PERFORMANCE_BUDGETS.initialRouteJsKbMax) {
    violations.push(`initialRouteJsKb ${metrics.initialRouteJsKb} > ${RENDER_PERFORMANCE_BUDGETS.initialRouteJsKbMax}`);
  }
  if (metrics.cls > RENDER_PERFORMANCE_BUDGETS.clsMax) {
    violations.push(`cls ${metrics.cls} > ${RENDER_PERFORMANCE_BUDGETS.clsMax}`);
  }
  if (metrics.lcpMs > RENDER_PERFORMANCE_BUDGETS.lcpMsMax) {
    violations.push(`lcpMs ${metrics.lcpMs} > ${RENDER_PERFORMANCE_BUDGETS.lcpMsMax}`);
  }
  if (metrics.interactionP95Ms > RENDER_PERFORMANCE_BUDGETS.interactionP95MsMax) {
    violations.push(`interactionP95Ms ${metrics.interactionP95Ms} > ${RENDER_PERFORMANCE_BUDGETS.interactionP95MsMax}`);
  }
  return { passed: violations.length === 0, violations };
}
