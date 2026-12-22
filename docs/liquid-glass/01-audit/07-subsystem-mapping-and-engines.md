# 1.7 Eşleme Tablosu & 1.8 Motor Bağımlılık Haritası

## 1.7 Alt Sistem Eşleme Tablosu
| Repo Alt Sistemi | Orijinal Amaç | Mimari | Bağımlılık | Entegrasyon Gereksinimi | PPSTOK / Angular Karşılığı | Sınırlama / Uyumluluk |
|---|---|---|---|---|---|---|
| `glasscn/lib/glass-variants.ts` | 5 cam sınıfı üretimi | Tailwind v4 utility string haritası | `tailwindcss` | 9 PPSTOK profiline + açık `#F7F8FA` Z0 zeminine kalibrasyon | `GlassThemeEngine` + `src/styles/glass-materials.css` | Koyu-baskın varsayılan yerine açık beyaz taban tokenları kullanılacak. |
| `glasscn/liquid-glass.tsx` | SVG `feDisplacementMap` kırılması | React `forwardRef` + `ResizeObserver` + `<svg>` | `react` | Chromium dışı tarayıcılar için CSS fallback | Opsiyonel CSS/SVG fallback katmanı (`LiquidGlassEngine` içinde) | Safari/Firefox `backdrop-filter: url(#f)` desteklemez (`liquid-glass.tsx:29-38`). |
| `glasscn/components/ui/glasscn/*` | 33 cam UI bileşeni | React + Base UI + `cva` + `cmdk` | `@base-ui/react`, `cmdk`, `motion` | Angular standalone + Signals + `@angular/cdk/overlay` portu | `src/app/features/shell/ui/` (Angular-native primitifler) | React runtime **asla** eklenmez. |
| `liquidGL/package/liquidGL.js` | WebGPU/WebGL2/WebGL1 optik kırılma | Paylaşılan canvas + yerleşik DOM rasterizer | Sıfır runtime bağımlılık (MIT) | Angular servisi + `DestroyRef` + `webglcontextlost` + `reduced-effects` sarmalayıcısı | `LiquidGlassEngine` (Faz 4) | `snapshot` `Z0` ile sınırlandırılmalı; tablo/formlarda **YASAK**. |
| `liquidGL/assets/*` & `apple-design-skill/references/hig/*` | Demo medya & Apple HIG metni | Statik dosyalar | MIT DIŞI | **ENTEGRE EDİLMEZ** | Yok (hariç tutma kapısı) | `verify:frontend-governance` ile engelli. |

## 1.8 Çekirdek Motorlar — Tipli Arayüz Taslakları (Yalnızca İmza)

```ts
export type GlassMaterialProfile =
  | 'glass-subtle' | 'glass-standard' | 'glass-elevated' | 'glass-floating'
  | 'glass-interactive' | 'glass-prominent' | 'glass-modal' | 'glass-toolbar' | 'glass-control';

export interface GlassThemeEngine {
  readonly activeTheme: Signal<'light-soft' | 'dark-graphite'>;
  readonly density: Signal<'compact' | 'default' | 'comfortable'>;
  setTheme(theme: 'light-soft' | 'dark-graphite'): void;
  setDensity(density: 'compact' | 'default' | 'comfortable'): void;
  resolveProfileTokens(profile: GlassMaterialProfile): Readonly<Record<string, string>>;
}

export interface LayerEngine {
  resolveZIndex(layer: 'Z0'|'Z1'|'Z2'|'Z3'|'Z4'|'Z5'|'Z6'|'Z7'|'Z8'|'Z9', offset?: number): number;
}

export interface SurfaceEngine {
  registerSurface(id: string, profile: GlassMaterialProfile, layer: string, businessCritical: boolean): void;
  unregisterSurface(id: string): void;
  getActiveGpuCandidates(): readonly string[];
}

export interface LiquidGlassEngine {
  attach(surfaceId: string, hostEl: HTMLElement, profile: GlassMaterialProfile): () => void;
  updateProfile(surfaceId: string, profile: GlassMaterialProfile): void;
  suspendAll(): void;
  disposeAll(): void;
}

export interface WallpaperEngine {
  readonly activeWallpaperId: Signal<string>;
  readonly staticMode: Signal<boolean>;
  setWallpaper(id: string): void;
}

export interface PerformanceEngine {
  readonly capabilityTier: Signal<'full' | 'enhanced' | 'standard' | 'safe'>;
  readonly maxActiveWebGlSurfaces: Signal<number>;
  reportFrameDuration(ms: number): void;
}

export interface AccessibilityEngine {
  readonly reducedMotion: Signal<boolean>;
  readonly reducedTransparency: Signal<boolean>;
  readonly highContrast: Signal<boolean>;
  readonly reducedEffects: Signal<boolean>;
}
```

## Bağımlılık Yönü (0 Döngüsel Bağımlılık)
```mermaid
flowchart TD
  AX[AccessibilityEngine] --> PE[PerformanceEngine]
  AX --> GT[GlassThemeEngine]
  PE --> LG[LiquidGlassEngine]
  GT --> SE[SurfaceEngine + LayerEngine]
  GT --> WP[WallpaperEngine Z0]
  SE --> LG
  SE --> WE[WindowEngine + WorkspaceEngine]
  WE --> LG
```

- **Ertelenen Motorlar ve Tetikleme Ölçütleri:**
  - `OverlayEngine`: `@angular/cdk/overlay` mevcut Z6–Z9 ihtiyaçlarını karşılıyor; yalnızca iç içe pencere-içi + global portal çakışması CDK ile yönetilemezse açılır.
  - `MotionEngine`: CSS + mevcut `motion-policy.utils.ts` yeterli; yalnızca `motion` veya `animejs` paketi kurulduğunda tekil sarmalayıcı olarak açılır.
  - `InteractionEngine` / `GlasscnComponentEngine`: Angular Signals + CDK DragDrop yeterli; gereksiz soyutlama eklenmez.
