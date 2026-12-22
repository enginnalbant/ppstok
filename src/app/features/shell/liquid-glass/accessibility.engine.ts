import { Injectable, computed, effect, signal } from '@angular/core';

export interface AccessibilitySnapshot {
  readonly reducedMotion: boolean;
  readonly reducedTransparency: boolean;
  readonly highContrast: boolean;
  readonly forcedColors: boolean;
  readonly opaqueFallbackActive: boolean;
  readonly focusStackDepth: number;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

@Injectable({ providedIn: 'root' })
export class AccessibilityEngine {
  private readonly systemReducedMotion = signal(this.readMedia('(prefers-reduced-motion: reduce)'));
  private readonly systemReducedTransparency = signal(this.readMedia('(prefers-reduced-transparency: reduce)'));
  private readonly systemHighContrast = signal(this.readMedia('(prefers-contrast: more)'));
  private readonly systemForcedColors = signal(this.readMedia('(forced-colors: active)'));

  readonly reducedMotionOverride = signal<boolean | null>(null);
  readonly reducedTransparencyOverride = signal<boolean | null>(null);
  readonly highContrastOverride = signal<boolean | null>(null);

  private readonly focusReturnStack: HTMLElement[] = [];
  private readonly focusStackSize = signal(0);

  readonly reducedMotion = computed(() => this.reducedMotionOverride() ?? this.systemReducedMotion());
  readonly reducedTransparency = computed(() => this.reducedTransparencyOverride() ?? this.systemReducedTransparency());
  readonly highContrast = computed(() => this.highContrastOverride() ?? this.systemHighContrast());
  readonly forcedColors = computed(() => this.systemForcedColors());
  readonly opaqueFallbackActive = computed(
    () => this.reducedTransparency() || this.highContrast() || this.forcedColors()
  );

  readonly snapshot = computed<AccessibilitySnapshot>(() => ({
    reducedMotion: this.reducedMotion(),
    reducedTransparency: this.reducedTransparency(),
    highContrast: this.highContrast(),
    forcedColors: this.forcedColors(),
    opaqueFallbackActive: this.opaqueFallbackActive(),
    focusStackDepth: this.focusStackSize()
  }));

  constructor() {
    this.bindMediaListeners();
    effect(() => {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      root.dataset['ppReducedMotion'] = String(this.reducedMotion());
      root.dataset['ppReducedTransparency'] = String(this.reducedTransparency());
      root.dataset['ppHighContrast'] = String(this.highContrast());
      root.dataset['ppForcedColors'] = String(this.forcedColors());
      root.dataset['ppOpaqueFallback'] = String(this.opaqueFallbackActive());
    });
  }

  setReducedMotionOverride(value: boolean | null): void {
    this.reducedMotionOverride.set(value);
  }

  setReducedTransparencyOverride(value: boolean | null): void {
    this.reducedTransparencyOverride.set(value);
  }

  setHighContrastOverride(value: boolean | null): void {
    this.highContrastOverride.set(value);
  }

  resetOverrides(): void {
    this.reducedMotionOverride.set(null);
    this.reducedTransparencyOverride.set(null);
    this.highContrastOverride.set(null);
  }

  pushFocusReturn(element?: HTMLElement | null): void {
    const target = element ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null);
    if (!target) return;
    this.focusReturnStack.push(target);
    this.focusStackSize.set(this.focusReturnStack.length);
  }

  restoreFocus(): boolean {
    const target = this.focusReturnStack.pop();
    this.focusStackSize.set(this.focusReturnStack.length);
    if (!target || typeof target.focus !== 'function') return false;
    target.focus();
    return true;
  }

  trapFocus(container: HTMLElement | null, event: KeyboardEvent): boolean {
    if (!container || event.key !== 'Tab') return false;
    const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      .filter(el => el.offsetParent !== null || el === document.activeElement);
    if (nodes.length === 0) return false;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return true;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
      return true;
    }
    return false;
  }

  private readMedia(query: string): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches;
  }

  private bindMediaListeners(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const pairs: Array<[string, (v: boolean) => void]> = [
      ['(prefers-reduced-motion: reduce)', v => this.systemReducedMotion.set(v)],
      ['(prefers-reduced-transparency: reduce)', v => this.systemReducedTransparency.set(v)],
      ['(prefers-contrast: more)', v => this.systemHighContrast.set(v)],
      ['(forced-colors: active)', v => this.systemForcedColors.set(v)]
    ];
    for (const [query, setter] of pairs) {
      const mql = window.matchMedia(query);
      const handler = (ev: MediaQueryListEvent) => setter(ev.matches);
      if (typeof mql.addEventListener === 'function') mql.addEventListener('change', handler);
    }
  }
}
