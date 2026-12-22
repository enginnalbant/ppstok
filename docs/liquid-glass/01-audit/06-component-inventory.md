# 1.6 PPSTOK Bileşen Envanteri (243 Mevcut Bileşen + Eksikler)

> **Tam 243 bileşenlik makine okunur tablo:** `docs/liquid-glass/01-audit/06-component-inventory.csv`

## 1. Modül Bazlı Dağılım (Toplam: `243` `@Component`)
| Modül | Bileşen Sayısı | Baskın Kategori | Hedef Malzeme Politikası |
|---|---:|---|---|
| `features/inventory` | 67 | Data / Form / Overlay | İş-kritik tablo/form: **Opak CSS (≥0.85), WebGL YOK** |
| `features/purchasing` | 30 | Data / Form / Overlay | Tablo/sihirbaz: **Opak CSS (≥0.85)**; modal: `glass-modal` |
| `features/cari` | 20 | Data / Surface / Overlay | Cari ekstre/ödeme: **Opak CSS (≥0.85)**; özet kart: `glass-standard` |
| `features/islerim` | 19 | Surface / Form / Data | Planlama kartları: `glass-standard`; sevkiyat tablosu: **Opak CSS** |
| `features/shell` | 17 | Workspace / Navigation / Overlay | `glass-toolbar`, `glass-floating`, `glass-prominent`, `glass-modal` (**Opsiyonel LiquidGL adayı**) |
| `features/orders` | 16 | Data / Surface / Overlay | Sipariş listesi/formu: **Opak CSS**; KPI: `glass-standard` |
| `features/fason` | 15 | Data / Form / Overlay | Fason takip: **Opak CSS (≥0.85)** |
| `features/product-intelligence` | 14 | AI / Surface | Analiz kartları: `glass-elevated`; tablolar: **Opak CSS** |
| `features/ai-assistant` | 10 | AI / Overlay | AI panel/onay kartı: `glass-elevated` / `glass-modal` |
| `features/dashboard` | 8 | Surface | KPI ve özet kartlar: `glass-standard` |
| `features/aisrp` | 7 | AI / Surface | Kamera/tanıma üst katmanları: `glass-toolbar` + okunaklı metin |
| `features/local-db` | 7 | Data / Overlay | Geliştirici/DB ekranı: **Opak CSS** |
| `features/mal-kabul` | 6 | Form / Data | Mal kabul fişleri: **Opak CSS (≥0.85), WebGL YOK** |
| `features/planning` | 5 | Overlay / Form | Planlama modalları: `glass-modal` + opak form içi |
| `app-root` (`src/app/app.ts`) | 1 | Workspace | Kabuk yönlendirici (`?shell=workspace` / `legacy`) |
| `features/tools` | 1 | Surface | Yardımcı araçlar: `glass-standard` |

## 2. Eksik Ama Gerekli Çalışma Alanı Bileşenleri
Mevcut `features/shell/` içinde temel kabuk, `CommandPaletteComponent` ve `AppearanceStudioComponent` mevcuttur; ancak tam masaüstü çalışma alanı deneyimi için şu bileşenler **eksik / planlıdır**:
1. **Window Snap Indicator (`window-snap-indicator.component.ts`):** Pencere kenara sürüklendiğinde sol/sağ/üst yarım ekran önizleme çerçevesi (Z4).
2. **Split Resize Divider (`split-divider.component.ts`):** İki pencere arasında klavye (`ArrowLeft`/`ArrowRight`) ve fareyle oran ayarlayan tutamaç.
3. **Workspace Switcher Popover (`workspace-switcher.component.ts`):** Çoklu masaüstleri arasında önizlemeli geçiş ve yeniden adlandırma (Z6).
4. **Glass Toast / System Notification Host (`glass-toast-host.component.ts`):** `Z9` katmanında `aria-live` uyumlu bildirim yığını.
5. **Glass Tooltip Directive (`glass-tooltip.directive.ts`):** `Z7` katmanında `@angular/cdk/overlay` tabanlı, gecikmeli ve klavye-odak destekli ipucu.
6. **Glass Context Menu Host (`glass-context-menu.component.ts`):** `Z6` katmanında klavye oklarıyla gezilebilen bağımsız sağ-tık menüsü.
7. **Glass Card / Panel / Input / Select / Switch Primitifleri:** Glasscn'den Angular-native'e port edilecek `glass-subtle`..`glass-control` profilli ortak UI kiti.
