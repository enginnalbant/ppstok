import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LiquidGlassRuntimeEngine } from '../liquid-glass/liquid-glass-runtime.engine';
import type { EffectsMode } from '../liquid-glass/engine/glass-quality.utils';
import type { AccentFamily, DensityToken, ThemeModeToken, TransparencyModeToken } from '../design-system/design-tokens.utils';
import type { AppearancePreferences } from '../logic/appearance-studio.utils';
import { WALLPAPER_CATALOG } from '../logic/z0-wallpaper-engine.utils';

@Component({
  selector: 'app-appearance-studio',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()'
  },
  template: `
    @if (open()) {
      <!-- Z6 structural modal layer (NO liquid glass on layer; Liquid Glass on studio dialog component) -->
      <div class="pp-layer-modal fixed inset-0 flex items-center justify-center p-4"
           data-layer="Z6" style="background: rgba(15, 23, 42, 0.44);" (click)="cancelled.emit()">
        <section role="dialog" aria-modal="true" aria-label="Görünüm Stüdyosu"
                 class="pp-glass-frosted w-full max-w-xl rounded-2xl overflow-hidden"
                 (click)="$event.stopPropagation()">
          <header class="px-5 py-3.5 flex items-center justify-between border-b" style="border-color: var(--pp-border-subtle);">
            <div class="flex items-center gap-2">
              <span class="material-icons text-base" aria-hidden="true">tune</span>
              <h2 class="text-sm font-bold">Görünüm Stüdyosu</h2>
            </div>
            <button type="button" (click)="cancelled.emit()" aria-label="Kapat" class="p-1 rounded-lg pp-glass-subtle cursor-pointer">
              <span class="material-icons text-sm">close</span>
            </button>
          </header>

          <div class="p-5 space-y-4 text-xs">
            <div class="space-y-1.5">
              <div class="font-semibold" style="color: var(--pp-text-secondary);">Tema Modu</div>
              <div class="flex gap-2">
                @for (m of themes; track m.id) {
                  <button type="button" (click)="patch.emit({ themeMode: m.id })"
                          class="px-3 py-1.5 rounded-xl font-medium cursor-pointer pp-glass-subtle"
                          [style.background]="draft().themeMode === m.id ? 'var(--pp-accent)' : ''"
                          [style.color]="draft().themeMode === m.id ? 'var(--pp-accent-fg)' : ''">
                    {{ m.label }}
                  </button>
                }
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="font-semibold" style="color: var(--pp-text-secondary);">Z0 Ortam &amp; Duvar Kağıdı</div>
              <div class="grid grid-cols-2 gap-2">
                @for (wp of wallpapers; track wp.id) {
                  <button type="button" (click)="patch.emit({ wallpaperId: wp.id })"
                          class="flex items-center gap-2 p-2 rounded-xl text-left cursor-pointer pp-glass-subtle"
                          [style.border-color]="draft().wallpaperId === wp.id ? 'var(--pp-accent)' : ''">
                    <span class="w-7 h-7 rounded-lg shrink-0 border" [style.background]="wp.cssBackground"></span>
                    <span class="truncate font-medium">{{ wp.label }}</span>
                  </button>
                }
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="space-y-1.5">
                <div class="font-semibold" style="color: var(--pp-text-secondary);">Yoğunluk</div>
                <div class="flex flex-wrap gap-1.5">
                  @for (d of densities; track d) {
                    <button type="button" (click)="patch.emit({ density: d })"
                            class="px-2.5 py-1 rounded-lg cursor-pointer pp-glass-subtle"
                            [style.background]="draft().density === d ? 'var(--pp-accent)' : ''"
                            [style.color]="draft().density === d ? 'var(--pp-accent-fg)' : ''">{{ d }}</button>
                  }
                </div>
              </div>
              <div class="space-y-1.5">
                <div class="font-semibold" style="color: var(--pp-text-secondary);">Cam Saydamlığı</div>
                <div class="flex gap-1.5">
                  @for (tr of transparencies; track tr.id) {
                    <button type="button" (click)="patch.emit({ transparencyMode: tr.id })"
                            class="px-2.5 py-1 rounded-lg cursor-pointer pp-glass-subtle"
                            [style.background]="draft().transparencyMode === tr.id ? 'var(--pp-accent)' : ''"
                            [style.color]="draft().transparencyMode === tr.id ? 'var(--pp-accent-fg)' : ''">{{ tr.label }}</button>
                  }
                </div>
              </div>
            </div>
            <div class="space-y-1.5">
              <div class="font-semibold" style="color: var(--pp-text-secondary);">Efektler (Kalite: Seviye {{ gl.tier() }})</div>
              <div class="flex gap-1.5" role="radiogroup" aria-label="Efektler">
                @for (e of effects; track e.id) {
                  <button type="button" role="radio" [attr.aria-checked]="gl.effectsMode() === e.id" (click)="gl.setEffectsMode(e.id)"
                          class="px-2.5 py-1 rounded-lg cursor-pointer pp-glass-subtle"
                          [style.background]="gl.effectsMode() === e.id ? 'var(--pp-accent)' : ''"
                          [style.color]="gl.effectsMode() === e.id ? 'var(--pp-accent-fg)' : ''">{{ e.label }}</button>
                }
              </div>
            </div>
          </div>

          <footer class="px-5 py-3 flex items-center justify-between border-t" style="border-color: var(--pp-border-subtle);">
            <button type="button" (click)="resetRequested.emit()" class="px-3 py-1.5 rounded-xl text-xs cursor-pointer pp-glass-subtle">Varsayılana Sıfırla</button>
            <div class="flex items-center gap-2">
              <button type="button" (click)="cancelled.emit()" class="px-3 py-1.5 rounded-xl text-xs cursor-pointer pp-glass-subtle">İptal</button>
              <button type="button" (click)="applied.emit()" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                      style="background: var(--pp-accent); color: var(--pp-accent-fg);">Uygula</button>
            </div>
          </footer>
        </section>
      </div>
    }
  `
})
export class AppearanceStudioComponent {
  readonly open = input<boolean>(false);
  readonly draft = input.required<AppearancePreferences>();
  readonly patch = output<Partial<AppearancePreferences>>();
  readonly applied = output<void>();
  readonly cancelled = output<void>();
  readonly resetRequested = output<void>();

  readonly gl = inject(LiquidGlassRuntimeEngine);
  readonly effects: readonly { id: EffectsMode; label: string }[] = [
    { id: 'full', label: 'Tam' }, { id: 'reduced', label: 'Azaltılmış' },
    { id: 'off', label: 'Kapalı' }, { id: 'auto', label: 'Otomatik' }
  ];
  readonly wallpapers = WALLPAPER_CATALOG;
  readonly themes: readonly { id: ThemeModeToken; label: string }[] = [
    { id: 'dark-graphite', label: 'Koyu Grafit' },
    { id: 'light', label: 'Açık Tema' }
  ];
  readonly densities: readonly DensityToken[] = ['compact', 'standard', 'comfortable'];
  readonly transparencies: readonly { id: TransparencyModeToken; label: string }[] = [
    { id: 'standard', label: 'Liquid Glass' },
    { id: 'reduced', label: 'Opak (Erişilebilir)' }
  ];
  readonly accents: readonly AccentFamily[] = ['sapphire', 'teal', 'emerald', 'violet'];

  onEscape(): void {
    if (this.open()) this.cancelled.emit();
  }
}
