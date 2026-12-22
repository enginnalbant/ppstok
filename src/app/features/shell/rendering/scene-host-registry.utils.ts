export type SceneBackendKind = 'webgpu' | 'webgl2' | 'css-fallback';
export type SceneHostBoundary = 'z0-environment' | 'visualization-window';

export interface SceneDescriptor {
  readonly sceneId: string;
  readonly boundary: SceneHostBoundary;
  readonly minCapability: 'css' | 'webgl2' | 'webgpu';
  readonly accessibleTextSummary: string;
  readonly has2DFallback: boolean;
  readonly lazyLoader: () => Promise<{ dispose: () => void }>;
}

export interface SceneRuntimeContext {
  readonly webgpu: boolean;
  readonly webgl2: boolean;
  readonly prefersReducedMotion: boolean;
  readonly tabHidden: boolean;
  readonly powerSave: boolean;
  readonly devicePixelRatio: number;
  readonly maxPixelRatio?: number;
}

export interface MountedSceneHandle {
  readonly sceneId: string;
  readonly backend: SceneBackendKind;
  readonly paused: boolean;
  readonly effectivePixelRatio: number;
  readonly accessibleTextSummary: string;
  readonly readOnlyProjection: true;
  readonly disposed: boolean;
}

export class SceneRegistry {
  private readonly scenes = new Map<string, SceneDescriptor>();

  register(descriptor: SceneDescriptor): void {
    if (!descriptor.accessibleTextSummary.trim()) {
      throw new Error(`Scene '${descriptor.sceneId}' must provide a non-empty accessibleTextSummary.`);
    }
    if (descriptor.boundary === 'visualization-window' && !descriptor.has2DFallback) {
      throw new Error(`3D visualization scene '${descriptor.sceneId}' must declare a keyboard-readable 2D fallback.`);
    }
    this.scenes.set(descriptor.sceneId, descriptor);
  }

  get(sceneId: string): SceneDescriptor | undefined {
    return this.scenes.get(sceneId);
  }

  list(): readonly SceneDescriptor[] {
    return [...this.scenes.values()];
  }
}

export function resolveSceneBackend(
  minCapability: SceneDescriptor['minCapability'],
  ctx: SceneRuntimeContext
): SceneBackendKind {
  if (ctx.prefersReducedMotion || ctx.powerSave) return 'css-fallback';
  if (minCapability === 'css') return 'css-fallback';
  if (ctx.webgpu) return 'webgpu';
  if (ctx.webgl2 && minCapability !== 'webgpu') return 'webgl2';
  return 'css-fallback';
}

export function clampScenePixelRatio(dpr: number, maxPixelRatio = 1.5): number {
  if (!Number.isFinite(dpr) || dpr <= 0) return 1;
  return Math.min(Math.max(dpr, 1), maxPixelRatio);
}

/**
 * Owns lazy mounting, pause/resume on hidden tabs, device loss fallback, and deterministic disposal.
 */
export class SceneHostController {
  private readonly registry: SceneRegistry;
  private activeHandle: MountedSceneHandle | null = null;
  private activeDisposer: (() => void) | null = null;

  constructor(registry: SceneRegistry) {
    this.registry = registry;
  }

  async mount(sceneId: string, ctx: SceneRuntimeContext): Promise<MountedSceneHandle> {
    this.dispose();
    const descriptor = this.registry.get(sceneId);
    if (!descriptor) {
      throw new Error(`Unknown sceneId: '${sceneId}'`);
    }
    const backend = resolveSceneBackend(descriptor.minCapability, ctx);
    const paused = ctx.tabHidden || ctx.prefersReducedMotion || ctx.powerSave || backend === 'css-fallback';
    const effectivePixelRatio = clampScenePixelRatio(ctx.devicePixelRatio, ctx.maxPixelRatio ?? 1.5);

    if (backend !== 'css-fallback') {
      const instance = await descriptor.lazyLoader();
      this.activeDisposer = instance.dispose;
    }

    this.activeHandle = {
      sceneId,
      backend,
      paused,
      effectivePixelRatio,
      accessibleTextSummary: descriptor.accessibleTextSummary,
      readOnlyProjection: true,
      disposed: false
    };
    return this.activeHandle;
  }

  setVisibility(tabHidden: boolean): MountedSceneHandle | null {
    if (!this.activeHandle) return null;
    this.activeHandle = {
      ...this.activeHandle,
      paused: tabHidden || this.activeHandle.backend === 'css-fallback'
    };
    return this.activeHandle;
  }

  handleDeviceLoss(): MountedSceneHandle | null {
    if (!this.activeHandle) return null;
    if (this.activeDisposer) {
      this.activeDisposer();
      this.activeDisposer = null;
    }
    this.activeHandle = { ...this.activeHandle, backend: 'css-fallback', paused: true };
    return this.activeHandle;
  }

  dispose(): void {
    if (this.activeDisposer) {
      this.activeDisposer();
      this.activeDisposer = null;
    }
    if (this.activeHandle) {
      this.activeHandle = { ...this.activeHandle, paused: true, disposed: true };
    }
  }

  getActiveHandle(): MountedSceneHandle | null {
    return this.activeHandle;
  }
}
