import { Injectable, computed, effect, signal } from '@angular/core';
import type {
  GlassDensityMode,
  GlassMaterialProfile,
  GlassProfileToken,
  GlassThemeMode
} from './liquid-glass-tokens.utils';
import {
  GLASS_THEME_STORAGE_KEY,
  computeThemeRootVariables,
  createDefaultGlassThemeState,
  parseStoredGlassTheme,
  resolveProfileToken,
  validateDensityMode,
  validateEffectIntensity,
  validateProfileOverride,
  validateThemeMode,
  type GlassThemeState
} from './glass-theme-state.utils';

@Injectable({ providedIn: 'root' })
export class GlassThemeEngine {
  private readonly state = signal<GlassThemeState>(this.loadInitialState());

  readonly activeTheme = computed(() => this.state().theme);
  readonly density = computed(() => this.state().density);
  readonly effectIntensity = computed(() => this.state().effectIntensity);
  readonly reducedEffects = computed(() => this.state().reducedEffects);
  readonly rootVariables = computed(() => computeThemeRootVariables(this.state()));

  constructor() {
    effect(() => {
      const current = this.state();
      const vars = this.rootVariables();
      this.applyToDocumentRoot(current, vars);
      this.persist(current);
    });
  }

  setTheme(theme: GlassThemeMode): void {
    if (!validateThemeMode(theme)) {
      throw new Error(`Geçersiz tema: ${String(theme)}`);
    }
    this.state.update(s => ({ ...s, theme }));
  }

  setDensity(density: GlassDensityMode): void {
    if (!validateDensityMode(density)) {
      throw new Error(`Geçersiz yoğunluk: ${String(density)}`);
    }
    this.state.update(s => ({ ...s, density }));
  }

  setEffectIntensity(intensity: number): void {
    const validated = validateEffectIntensity(intensity);
    this.state.update(s => ({ ...s, effectIntensity: validated }));
  }

  setReducedEffects(reduced: boolean): void {
    this.state.update(s => ({ ...s, reducedEffects: Boolean(reduced) }));
  }

  overrideProfileToken(profile: GlassMaterialProfile, patch: Partial<GlassProfileToken>): void {
    const validated = validateProfileOverride(profile, patch);
    this.state.update(s => ({
      ...s,
      overrides: {
        ...s.overrides,
        [profile]: { ...(s.overrides[profile] ?? {}), ...validated }
      }
    }));
  }

  resolveProfile(profile: GlassMaterialProfile): GlassProfileToken {
    return resolveProfileToken(this.state(), profile);
  }

  reset(): void {
    this.state.set(createDefaultGlassThemeState());
  }

  private loadInitialState(): GlassThemeState {
    if (typeof localStorage === 'undefined') return createDefaultGlassThemeState();
    return parseStoredGlassTheme(localStorage.getItem(GLASS_THEME_STORAGE_KEY));
  }

  private persist(state: GlassThemeState): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(GLASS_THEME_STORAGE_KEY, JSON.stringify({
        schemaVersion: state.schemaVersion,
        theme: state.theme,
        density: state.density,
        effectIntensity: state.effectIntensity,
        reducedEffects: state.reducedEffects
      }));
    } catch {
      // Ignore quota/private-mode storage errors
    }
  }

  private applyToDocumentRoot(state: GlassThemeState, vars: Record<string, string>): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-lg-theme', state.theme);
    root.setAttribute('data-lg-density', state.density);
    root.setAttribute('data-lg-reduced-effects', String(state.reducedEffects));
    for (const [key, value] of Object.entries(vars)) {
      root.style.setProperty(key, value);
    }
  }
}
