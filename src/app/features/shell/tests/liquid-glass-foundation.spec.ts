import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACCESSIBILITY_FLOOR_CONTRACT,
  GLASS_MATERIAL_PROFILES,
  PRIMITIVE_TOKENS,
  VALID_GLASS_PROFILES,
  buildRootCssVariables
} from '../liquid-glass/liquid-glass-tokens.utils';
import {
  computeThemeRootVariables,
  createDefaultGlassThemeState,
  parseStoredGlassTheme,
  resolveProfileToken,
  validateDensityMode,
  validateEffectIntensity,
  validateProfileOverride,
  validateThemeMode
} from '../liquid-glass/glass-theme-state.utils';
import {
  Z0_TILEABLE_NOISE_DATA_URI,
  Z0_WALLPAPER_PRESETS,
  resolveZ0WallpaperRuntime
} from '../liquid-glass/wallpaper-presets.utils';
import {
  SurfaceRegistryEngine,
  Z_LAYER_INDEX_MAP,
  resolveLayerZIndex,
  resolveOverlayLayer
} from '../liquid-glass/surface-layer.utils';

function srgbChannel(hexByte: number): number {
  const c = hexByte / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function compositeOverBg(fg: [number, number, number], alpha: number, bg: [number, number, number]): [number, number, number] {
  return [
    Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
    Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
    Math.round(fg[2] * alpha + bg[2] * (1 - alpha))
  ];
}

function contrastRatio(rgb1: [number, number, number], rgb2: [number, number, number]): number {
  const lum = (rgb: [number, number, number]) =>
    0.2126 * srgbChannel(rgb[0]) + 0.7152 * srgbChannel(rgb[1]) + 0.0722 * srgbChannel(rgb[2]);
  const l1 = lum(rgb1);
  const l2 = lum(rgb2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('Phase 2: 3-Tier Tokens, GlassThemeEngine & Single-Token Propagation', () => {
  it('generates CSS custom properties for all 9 profiles and propagates single-token overrides', () => {
    assert.equal(VALID_GLASS_PROFILES.length, 9);
    const varsDefault = buildRootCssVariables('light-soft', 'default', 100, false);
    assert.equal(varsDefault['--lg-glass-standard-blur'], '14px');
    assert.equal(varsDefault['--lg-density-row'], '40px');

    const varsOverridden = buildRootCssVariables('light-soft', 'compact', 100, false, {
      'glass-standard': { blurPx: 22 }
    });
    assert.equal(varsOverridden['--lg-glass-standard-blur'], '22px');
    assert.equal(varsOverridden['--lg-density-row'], '32px');

    const varsReduced = buildRootCssVariables('light-soft', 'default', 100, true);
    assert.equal(varsReduced['--lg-glass-standard-blur'], '0px');
    assert.equal(varsReduced['--lg-glass-subtle-fill'], 'rgba(255, 255, 255, 0.92)');
  });

  it('rejects invalid themes, densities, effect intensity, and sub-floor alpha overrides', () => {
    assert.equal(validateThemeMode('light-soft'), true);
    assert.equal(validateThemeMode('neon-pink'), false);
    assert.equal(validateDensityMode('compact'), true);
    assert.equal(validateDensityMode('ultra'), false);
    assert.throws(() => validateEffectIntensity(150));
    assert.throws(() => validateEffectIntensity(-5));
    assert.throws(() => validateProfileOverride('glass-standard', { fillAlpha: 0.2 }));
    assert.throws(() => validateProfileOverride('glass-standard', { blurPx: 80 }));

    const state = createDefaultGlassThemeState();
    assert.equal(resolveProfileToken({ ...state, reducedEffects: true }, 'glass-subtle').fillAlpha >= 0.85, true);
    assert.equal(computeThemeRootVariables(state)['--lg-text-primary'], '#0F172A');
    assert.equal(parseStoredGlassTheme('not-json').theme, 'light-soft');
  });

  it('guarantees WCAG AA contrast (>= 4.5:1 body, >= 3.0:1 UI) across all 9 profiles x 4 Z0 presets', () => {
    const bodyInk = hexToRgb('#0F172A');
    const secondaryInk = hexToRgb('#334155');
    for (const preset of Z0_WALLPAPER_PRESETS) {
      const z0Rgb = hexToRgb(preset.baseFillHex);
      for (const profile of VALID_GLASS_PROFILES) {
        const token = GLASS_MATERIAL_PROFILES[profile];
        const surfaceRgb = compositeOverBg([255, 255, 255], token.fillAlpha, z0Rgb);
        const bodyContrast = contrastRatio(bodyInk, surfaceRgb);
        const secondaryContrast = contrastRatio(secondaryInk, surfaceRgb);
        assert.ok(
          bodyContrast >= ACCESSIBILITY_FLOOR_CONTRACT.minBodyTextContrast,
          `${profile} on ${preset.id} body contrast ${bodyContrast.toFixed(2)} < 4.5`
        );
        assert.ok(
          secondaryContrast >= ACCESSIBILITY_FLOOR_CONTRACT.minBodyTextContrast,
          `${profile} on ${preset.id} secondary contrast ${secondaryContrast.toFixed(2)} < 4.5`
        );
      }
    }
    assert.equal(PRIMITIVE_TOKENS.focusRing.widthPx, 2);
  });
});

describe('Phase 2: WallpaperEngine (Z0), LayerEngine & SurfaceRegistryEngine', () => {
  it('provides 4 soft-white Z0 presets, static default, tileable <64KB noise, and reduced-motion fallback', () => {
    assert.equal(Z0_WALLPAPER_PRESETS.length, 4);
    assert.ok(Z0_WALLPAPER_PRESETS.every(p => p.defaultMotionEnabled === false));
    assert.ok(Z0_TILEABLE_NOISE_DATA_URI.length < 64 * 1024);

    const staticRun = resolveZ0WallpaperRuntime('sis', {
      theme: 'light-soft',
      ambientDriftRequested: true,
      prefersReducedMotion: true,
      lowPowerMode: false,
      reducedEffects: false
    });
    assert.equal(staticRun.driftActive, false);
    assert.ok(staticRun.staticFallbackReason);
  });

  it('enforces Z0-Z9 order, overlay slots, nesting depth, and business-critical WebGL exclusion', () => {
    assert.ok(Z_LAYER_INDEX_MAP.Z0 < Z_LAYER_INDEX_MAP.Z5 && Z_LAYER_INDEX_MAP.Z5 < Z_LAYER_INDEX_MAP.Z8);
    assert.equal(resolveLayerZIndex('Z2', 5), 105);
    assert.equal(resolveOverlayLayer('modal').layer, 'Z8');
    assert.equal(resolveOverlayLayer('toast').layer, 'Z9');

    const registry = new SurfaceRegistryEngine();
    assert.throws(() =>
      registry.register({ surfaceId: 'bad', role: 'bg', profile: 'glass-subtle', layer: 'Z0' })
    );

    const parent = registry.register({ surfaceId: 'dock', role: 'dock', profile: 'glass-floating', layer: 'Z5' });
    const child = registry.register({
      surfaceId: 'dock-btn',
      role: 'button',
      profile: 'glass-control',
      layer: 'Z5',
      parentId: 'dock'
    });
    const critical = registry.register({
      surfaceId: 'stock-table',
      role: 'data-grid',
      profile: 'glass-prominent',
      layer: 'Z2',
      businessCritical: true
    });

    assert.equal(parent.depth, 0);
    assert.equal(parent.liquidGlCandidate, true);
    assert.equal(child.depth, 1);
    assert.equal(child.liquidGlCandidate, false);
    assert.equal(critical.renderPath, 'css-opaque-critical');
    assert.equal(critical.liquidGlCandidate, false);
    assert.equal(registry.getActiveGpuCandidates(3).length, 1);
  });
});
