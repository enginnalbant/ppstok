import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GlassSurfaceDirective } from './glass-surface.directive';
import { GlassThemeEngine } from './glass-theme.engine';
import { VALID_GLASS_PROFILES, type GlassDensityMode, type GlassMaterialProfile } from './liquid-glass-tokens.utils';
import { SurfaceLayerService } from './surface-layer.service';
import { WallpaperEngine } from './wallpaper.engine';
import { Z0EnvironmentComponent } from './z0-environment.component';
import type { Z0WallpaperPresetId } from './wallpaper-presets.utils';

@Component({
  selector: 'app-glass-catalog-preview',
  standalone: true,
  imports: [Z0EnvironmentComponent, GlassSurfaceDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-z0-environment />
    <div class="relative min-h-screen p-6 space-y-6" [style.z-index]="layers.resolveZIndex('Z1')">
      <header ppGlassSurface="glass-toolbar" surfaceLayer="Z5" surfaceRole="catalog-header"
              class="rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-base font-semibold tracking-tight">PPSTOK Liquid Glass — Faz 2 Doğrulama Kataloğu</h1>
          <p class="text-xs opacity-75">Türkçe &amp; Latin Extended: ğüşıİöçĞÜŞÖÇ · <span class="lg-tabular-nums font-mono">12.450,75 TRY</span></p>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-xs">
          @for (p of wallpaper.presets; track p.id) {
            <button type="button" ppGlassSurface="glass-control" surfaceLayer="Z5"
                    class="px-2.5 py-1.5 rounded-lg font-medium"
                    [attr.aria-pressed]="wallpaper.activePresetId() === p.id"
                    (click)="selectPreset(p.id)">{{ p.label }}</button>
          }
          <button type="button" ppGlassSurface="glass-control" surfaceLayer="Z5"
                  class="px-2.5 py-1.5 rounded-lg font-medium"
                  (click)="toggleTheme()">Tema: {{ theme.activeTheme() }}</button>
          <button type="button" ppGlassSurface="glass-control" surfaceLayer="Z5"
                  class="px-2.5 py-1.5 rounded-lg font-medium"
                  (click)="theme.setReducedEffects(!theme.reducedEffects())">
            Reduced Effects: {{ theme.reducedEffects() ? 'Açık' : 'Kapalı' }}
          </button>
        </div>
      </header>

      <section ppGlassSurface="glass-standard" surfaceLayer="Z2" surfaceRole="token-demo"
               class="rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1">
          <h2 class="text-sm font-semibold">Tek Token Canlı Yayılım Kanıtı (glass-standard blur)</h2>
          <p class="text-xs opacity-75">Bu kaydırıcı yalnızca <code>--lg-glass-standard-blur</code> token'ını değiştirir; tüm <code>glass-standard</code> yüzeyler aynı anda güncellenir.</p>
        </div>
        <div class="flex items-center gap-3 text-xs">
          <label for="std-blur-slider" class="font-medium lg-tabular-nums">Blur: {{ standardBlurPx() }}px</label>
          <input id="std-blur-slider" type="range" min="4" max="32" [value]="standardBlurPx()"
                 (input)="onStandardBlurInput($event)" />
          @for (d of densities; track d) {
            <button type="button" ppGlassSurface="glass-control" surfaceLayer="Z2"
                    class="px-2 py-1 rounded-lg" (click)="theme.setDensity(d)">{{ d }}</button>
          }
        </div>
      </section>

      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        @for (profile of profiles; track profile) {
          <article [ppGlassSurface]="profile" surfaceLayer="Z2" [surfaceRole]="'demo-' + profile"
                   class="rounded-xl p-4 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold">{{ profile }}</span>
              <span class="text-[11px] font-mono lg-tabular-nums opacity-75">
                blur {{ theme.resolveProfile(profile).blurPx }}px · α{{ theme.resolveProfile(profile).fillAlpha }}
              </span>
            </div>
            <p class="text-xs opacity-80">Örnek stok satırı: ğüşıİöçĞÜŞÖÇ — 1.240 adet · 84.500,00 TL</p>
          </article>
        }
      </section>

      <section ppGlassSurface="glass-standard" [businessCritical]="true" surfaceLayer="Z2" surfaceRole="critical-table"
               class="rounded-xl p-4 space-y-2">
        <h2 class="text-sm font-semibold">İş-Kritik Veri Alanı (Opak CSS ≥ 0.85, WebGL Yasak)</h2>
        <p class="text-xs opacity-80 lg-tabular-nums">SKU-1042 · Galvaniz Sac 2mm · Stok: 1.480 kg · Birim: 42,50 TRY</p>
      </section>
    </div>
  `
})
export class GlassCatalogPreviewComponent {
  readonly theme = inject(GlassThemeEngine);
  readonly wallpaper = inject(WallpaperEngine);
  readonly layers = inject(SurfaceLayerService);
  readonly profiles: readonly GlassMaterialProfile[] = VALID_GLASS_PROFILES;
  readonly densities: readonly GlassDensityMode[] = ['compact', 'default', 'comfortable'];
  readonly standardBlurPx = signal(14);

  selectPreset(id: Z0WallpaperPresetId): void {
    this.wallpaper.setPreset(id);
  }

  toggleTheme(): void {
    this.theme.setTheme(this.theme.activeTheme() === 'light-soft' ? 'dark-graphite' : 'light-soft');
  }

  onStandardBlurInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.standardBlurPx.set(val);
    this.theme.overrideProfileToken('glass-standard', { blurPx: val });
  }
}
