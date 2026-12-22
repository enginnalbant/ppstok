import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LiquidLensManager } from '../rendering/liquid-lens-manager.utils';
import { MotionOwnerRegistry, resolveMotionPlan } from '../rendering/motion-policy.utils';
import { SceneHostController, SceneRegistry, clampScenePixelRatio } from '../rendering/scene-host-registry.utils';
import {
  CAPABILITY_TIER_BUDGETS,
  demoteCapabilityTierOnLongTask,
  evaluateBudgetCompliance,
  resolveCapabilityTier
} from '../rendering/render-capability-budget.utils';
import { resolveGlassAccessibilityPolicy } from '../rendering/liquid-a11y-policy.utils';

describe('06-rendering: LiquidLensManager', () => {
  const gpuCaps = {
    webgpu: true,
    webgl2: true,
    webgl: true,
    backdropFilter: true,
    capabilityMode: 'gpu-enhanced' as const
  };

  it('rejects structural layers and unregistered surfaces', () => {
    const manager = new LiquidLensManager(2);
    assert.throws(() =>
      manager.register(
        { lensId: 'l-bad', surfaceKey: 'shell.top-header', targetKind: 'structural-layer', variant: 'liquid', zIndex: 10 },
        gpuCaps
      )
    );
    assert.throws(() =>
      manager.register(
        { lensId: 'l-grid', surfaceKey: 'inventory.data-grid', targetKind: 'component', variant: 'liquid', zIndex: 10 },
        gpuCaps
      )
    );
  });

  it('caps concurrent GPU lenses, defaults aberration off, and degrades on context lost', () => {
    const manager = new LiquidLensManager(2);
    const l1 = manager.register(
      { lensId: 'l1', surfaceKey: 'shell.top-header', targetKind: 'component', variant: 'liquid-refract', zIndex: 600 },
      gpuCaps
    );
    const l2 = manager.register(
      { lensId: 'l2', surfaceKey: 'shell.bottom-dock', targetKind: 'component', variant: 'liquid-refract', zIndex: 620 },
      gpuCaps
    );
    const l3 = manager.register(
      { lensId: 'l3', surfaceKey: 'shell.command-palette', targetKind: 'component', variant: 'liquid-refract', zIndex: 700 },
      gpuCaps
    );
    assert.equal(l1.activeEngine, 'webgpu');
    assert.equal(l1.aberration, false);
    assert.equal(l1.pointerTransparent, true);
    assert.equal(l2.activeEngine, 'webgpu');
    assert.equal(l3.activeEngine, 'css-backdrop');
    assert.equal(l3.effectiveVariant, 'liquid');

    const degraded = manager.handleContextLost();
    assert.equal(degraded.length, 3);
    assert.ok(degraded.every(d => d.activeEngine === 'css-backdrop' && d.status === 'context-lost'));

    manager.destroyAll();
    assert.equal(manager.getActiveCount(), 0);
  });
});

describe('06-rendering: MotionPolicy & Owner Registry', () => {
  it('keeps window-drag immediate and respects reduced motion and hidden tab', () => {
    const drag = resolveMotionPlan('window-drag', { prefersReducedMotion: false, tabHidden: false, powerSave: false });
    assert.equal(drag.engine, 'none');
    assert.equal(drag.durationMs, 0);

    const reduced = resolveMotionPlan('window-open', { prefersReducedMotion: true, tabHidden: false, powerSave: false });
    assert.equal(reduced.engine, 'css');
    assert.equal(reduced.reduced, true);
    assert.ok(reduced.durationMs <= 80);

    const hidden = resolveMotionPlan('onboarding-sequence', { prefersReducedMotion: false, tabHidden: true, powerSave: false });
    assert.equal(hidden.engine, 'none');
    assert.equal(hidden.durationMs, 0);
  });

  it('enforces single animation owner per element property and cancels stale timelines', () => {
    const owners = new MotionOwnerRegistry();
    let cancelled = 0;
    owners.claim('win-1', 'transform', 'motion', () => {
      cancelled += 1;
    });
    const replaced = owners.claim('win-1', 'transform', 'css', () => {});
    assert.equal(replaced, true);
    assert.equal(cancelled, 1);
    owners.cancelAll();
    assert.equal(owners.getActiveOwnerCount(), 0);
  });
});

describe('06-rendering: SceneHostController, Capability Budgets & A11y Policy', () => {
  it('enforces accessible text summary, 2D fallback, DPR cap, device-loss fallback, and disposal', async () => {
    const registry = new SceneRegistry();
    assert.throws(() =>
      registry.register({
        sceneId: 'bad-3d',
        boundary: 'visualization-window',
        minCapability: 'webgl2',
        accessibleTextSummary: '3D stok haritası',
        has2DFallback: false,
        lazyLoader: async () => ({ dispose: () => {} })
      })
    );

    let disposedCount = 0;
    registry.register({
      sceneId: 'z0-mesh',
      boundary: 'z0-environment',
      minCapability: 'webgl2',
      accessibleTextSummary: 'Koyu grafit arka plan yüzeyi',
      has2DFallback: true,
      lazyLoader: async () => ({
        dispose: () => {
          disposedCount += 1;
        }
      })
    });

    const host = new SceneHostController(registry);
    const handle = await host.mount('z0-mesh', {
      webgpu: false,
      webgl2: true,
      prefersReducedMotion: false,
      tabHidden: false,
      powerSave: false,
      devicePixelRatio: 3
    });
    assert.equal(handle.backend, 'webgl2');
    assert.equal(handle.effectivePixelRatio, 1.5);
    assert.equal(clampScenePixelRatio(2.5, 1.25), 1.25);

    const lost = host.handleDeviceLoss();
    assert.equal(lost?.backend, 'css-fallback');
    assert.equal(lost?.paused, true);
    assert.equal(disposedCount, 1);
  });

  it('resolves capability tiers, demotes on >100ms long tasks, and enforces OS a11y precedence', () => {
    const full = resolveCapabilityTier({
      webgpu: true,
      webgl2: true,
      backdropFilter: true,
      prefersReducedMotion: false,
      prefersReducedTransparency: false,
      highContrast: false,
      lowPowerOrMemoryPressure: false,
      offlineStorageLimited: false
    });
    assert.equal(full, 'full');
    assert.equal(CAPABILITY_TIER_BUDGETS[full].targetFps, 60);

    const demoted = demoteCapabilityTierOnLongTask('full', 145);
    assert.equal(demoted.demoted, true);
    assert.equal(demoted.nextTier, 'enhanced');

    const budgetCheck = evaluateBudgetCompliance({ initialRouteJsKb: 220, cls: 0.04, lcpMs: 1800, interactionP95Ms: 65 });
    assert.equal(budgetCheck.passed, true);

    const a11y = resolveGlassAccessibilityPolicy(
      { prefersReducedTransparency: true, prefersReducedMotion: false, prefersHighContrast: false, forcedColors: false },
      { enableLiquidEffects: true, transparencyMode: 'standard', highContrast: false, wallpaperLuminance: 0.2 }
    );
    assert.equal(a11y.materialMode, 'opaque-solid');
    assert.equal(a11y.osOverrideActive, true);
    assert.equal(a11y.allowRefraction, false);
  });
});
