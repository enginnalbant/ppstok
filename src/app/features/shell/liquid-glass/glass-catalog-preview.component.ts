import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GlassAlertComponent } from '../glasscn/glass-alert.component';
import { GlassCardComponent } from '../glasscn/glass-card.component';
import { GlassDialogComponent } from '../glasscn/glass-dialog.component';
import { GlassIconComponent } from '../glasscn/glass-icon.component';
import { GlassInputComponent } from '../glasscn/glass-input.component';
import { GlassPopoverComponent } from '../glasscn/glass-popover.component';
import { GlassProgressComponent, GlassSkeletonComponent } from '../glasscn/glass-progress-skeleton.component';
import { GlassSelectComponent, type GlassSelectOption } from '../glasscn/glass-select.component';
import { GlassSwitchComponent } from '../glasscn/glass-switch.component';
import { GlassTabsComponent, type GlassTabItem } from '../glasscn/glass-tabs.component';
import { GlassToastHostComponent } from '../glasscn/glass-toast-host.component';
import { GlassToastService } from '../glasscn/glass-toast.service';
import { GlassCatalogStockDemoComponent } from '../glasscn/glass-catalog-stock-demo.component';
import { AccessibilityEngine } from './accessibility.engine';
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
  imports: [
    Z0EnvironmentComponent, GlassSurfaceDirective, GlassIconComponent, GlassCardComponent,
    GlassInputComponent, GlassSelectComponent, GlassSwitchComponent, GlassTabsComponent,
    GlassDialogComponent, GlassPopoverComponent, GlassToastHostComponent,
    GlassProgressComponent, GlassSkeletonComponent, GlassAlertComponent,
    GlassCatalogStockDemoComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './glass-catalog-preview.component.html'
})
export class GlassCatalogPreviewComponent {
  readonly theme = inject(GlassThemeEngine);
  readonly wallpaper = inject(WallpaperEngine);
  readonly layers = inject(SurfaceLayerService);
  readonly a11y = inject(AccessibilityEngine);
  private readonly toast = inject(GlassToastService);

  readonly profiles: readonly GlassMaterialProfile[] = VALID_GLASS_PROFILES;
  readonly densities: readonly GlassDensityMode[] = ['compact', 'default', 'comfortable'];
  readonly catalogTabs: readonly GlassTabItem[] = [
    { id: 'all', label: 'Tümü' },
    { id: 'profiles', label: '9 Malzeme Profili' },
    { id: 'components', label: 'Glasscn Bileşen Kiti' },
    { id: 'stock-demo', label: 'Stok Ekranı Demosu' }
  ];
  readonly fontOptions = [
    { id: 'inter', label: 'Inter', stack: "'Inter Variable', ui-sans-serif, system-ui, sans-serif" },
    { id: 'jakarta', label: 'Plus Jakarta', stack: "'Plus Jakarta Sans Variable', ui-sans-serif, system-ui, sans-serif" },
    { id: 'plex', label: 'IBM Plex', stack: "'IBM Plex Sans Variable', ui-sans-serif, system-ui, sans-serif" }
  ] as const;
  readonly warehouseOptions: readonly GlassSelectOption[] = [
    { value: 'ana', label: 'Ana Depo (İstanbul)' },
    { value: 'fason', label: 'Fason Depo (Kocaeli)' },
    { value: 'sevkiyat', label: 'Sevkiyat Alanı' }
  ];
  readonly iconNames = ['search', 'command', 'layers', 'sparkles', 'package', 'truck', 'sliders', 'shield', 'database', 'file-text'] as const;

  readonly standardBlurPx = signal(14);
  readonly activeSection = signal('all');
  readonly activeFont = signal('inter');
  readonly skuQuery = signal('SKU-1042');
  readonly selectedWarehouse = signal('ana');
  readonly autoReorder = signal(true);
  readonly dialogOpen = signal(false);

  selectPreset(id: Z0WallpaperPresetId): void { this.wallpaper.setPreset(id); }

  toggleTheme(): void {
    this.theme.setTheme(this.theme.activeTheme() === 'light-soft' ? 'dark-graphite' : 'light-soft');
  }

  toggleHighContrast(): void {
    this.a11y.setHighContrastOverride(!this.a11y.highContrast());
  }

  selectFont(id: string, stack: string): void {
    this.activeFont.set(id);
    if (typeof document !== 'undefined') document.documentElement.style.setProperty('--lg-font-sans', stack);
  }

  onStandardBlurInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.standardBlurPx.set(val);
    this.theme.overrideProfileToken('glass-standard', { blurPx: val });
  }

  triggerToast(): void {
    this.toast.show('success', 'Stok Güncellendi', 'SKU-1042 kaydı Z9 bildirim katmanında onaylandı.');
  }
}
