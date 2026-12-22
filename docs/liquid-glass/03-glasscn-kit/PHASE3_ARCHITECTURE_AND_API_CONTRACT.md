# Faz 3 — Glasscn Bileşen Temeli Mimari Kararları ve API Sözleşmesi

> **Kapsam:** Angular 21 native Glasscn bileşen kiti (Dalga A–E), `AccessibilityEngine`, token-only doğrulama kapısı ve `?shell=catalog` etkileşimli vitrini.
> **Kapsam Dışı:** Mevcut ERP modüllerinin toplu migrasyonu ve yoğun veri tablolarında WebGL kullanımı.

## 1. Mimari Kararlar (3.1)

| Konu | Karar | Gerekçe |
|---|---|---|
| **Bileşen Tipi** | `standalone: true`, `ChangeDetectionStrategy.OnPush`, signal tabanlı `input()` / `output()` / `model()` | Angular 21 standardı; zoneless/OnPush uyumu, sıfır React runtime. |
| **Kompozisyon Deseni** | Çoklu `<ng-content select="...">` yuvaları + `hostDirectives` (`GlassSurfaceDirective`, `GlassFocusRingDirective`, `GlassStateLayerDirective`) | Glasscn React slot/compound bileşen deseninin Angular-native karşılığı. |
| **Ortak Yapı Taşları** | `[ppGlassSurface]` (9 profil), `[ppGlassFocusRing]` (2px odak halkası), `[ppGlassStateLayer]` (9 durum matrisi), `<pp-glass-icon>` (hibrit 1.5px SVG + Lucide), `SurfaceLayerService` (Z0–Z9 katman kaydı) | Bileşenlerde kopyala-yapıştır stil ve sabit `z-index` yasağını garanti eder. |
| **Katman Politikası** | Yapısal katmanlar (`Z0`–`Z9`) cam almaz; yalnızca mount edilen bileşen yüzeyleri `[ppGlassSurface]` profili alır. | Görme netliği, performans ve Şartname §A/§G uyumu. |
| **İş-Kritik Alanlar** | `GlassDataGrid` ve form girdileri CSS tabanlı yüksek kontrastlı (`≥ 0.85` veya WCAG AA) yüzey kullanır; WebGL yasaktır. | Şartname §I ve okunabilirlik alt sınırı. |
| **Erişilebilirlik** | `AccessibilityEngine` (`prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, `forced-colors`, kullanıcı override, odak tuzağı ve odak geri dönüş yığını). | WAI-ARIA APG uyumu ve yüksek kontrastta opak yüzey garantisi. |

## 2. Bileşen API Sözleşme Tablosu (Dalga A–E)

| Dalga | Bileşen | Selector | Profil | Varyant / Boyut | Durum Matrisi | ARIA Rolü & Klavye Haritası | Durum |
|---|---|---|---|---|---|---|---|
| **A** | GlassSurface | `[ppGlassSurface]`, `app-glass-surface` | 9 profil | `glass-subtle..control` | 9 durum | `region` / nötr | Uygulandı |
| **A** | Card / Panel / Section | `pp-glass-card`, `pp-glass-panel`, `pp-glass-section` | `standard`, `subtle` | `elevated`, `interactive` | default/hover/selected | `region` / `article` | Uygulandı |
| **A** | Button / IconButton / Group | `pp-glass-button`, `pp-glass-button-group` | `control` / `interactive` | `primary`, `secondary`, `ghost`, `danger` × `sm`, `md`, `lg` | 9 durum | `button`, `group`; `Enter`/`Space`, `Tab` | Uygulandı |
| **A** | Badge / Divider / Progress | `pp-glass-badge`, `pp-glass-divider`, `pp-glass-progress-skeleton` | `subtle`, `control` | `neutral`, `info`, `success`, `warning`, `danger` | default/loading | `status`, `separator`, `progressbar` | Uygulandı |
| **B** | Text/Search/Number/Date Input | `pp-glass-input`, `pp-glass-datepicker` | `control` | `text`, `search`, `number`, `date` | 9 durum | `textbox`/`searchbox`/`spinbutton`; `Tab`, `Esc` | Uygulandı |
| **B** | Textarea / FormField | `pp-glass-textarea`, `pp-glass-form-field` | `control` | `sm`, `md`, `lg` | 9 durum | `aria-describedby`, `aria-invalid` | Uygulandı |
| **B** | Select / Combobox | `pp-glass-select`, `pp-glass-combobox` | `control` + `elevated` (Z6) | aramalı / standart | 9 durum | `combobox`, `listbox`, `option`; `↑↓`, `Home/End`, `Enter`, `Esc`, type-ahead | Uygulandı |
| **B** | Checkbox / Radio / Switch / Slider / Segmented | `pp-glass-checkbox`, `pp-glass-radio-group`, `pp-glass-switch`, `pp-glass-slider`, `pp-glass-segmented` | `control` | `sm`, `md` | 9 durum | `checkbox`, `radiogroup`, `switch`, `slider`; `Space`, `←→↑↓`, `Home/End` | Uygulandı |
| **C** | Tooltip | `pp-glass-tooltip` | `elevated` (Z7) | `top`, `bottom` | default/open | `tooltip`, `aria-describedby`; `Esc` | Uygulandı |
| **C** | Popover / Dropdown / ContextMenu | `pp-glass-popover`, `pp-glass-dropdown`, `pp-glass-context-menu` | `elevated` (Z6) | aksiyon listesi | 9 durum | `dialog`/`menu`/`menuitem`; `↑↓`, `Home/End`, `Enter`, `Esc` | Uygulandı |
| **C** | Dialog / ConfirmDialog / Drawer / SidePanel | `pp-glass-dialog`, `pp-glass-confirm-dialog`, `pp-glass-drawer` | `modal` (Z8) / `floating` (Z4) | `modal`, `side`, `sm..lg` | open/loading/error | `dialog`, `alertdialog`, `aria-modal`; odak tuzağı + geri dönüş + `Esc` | Uygulandı |
| **C** | Toast / CommandPalette | `pp-glass-toast-host`, `app-command-palette` | `floating` (Z9) / `modal` (Z8) | `info`, `success`, `warning`, `error` | live region | `status`/`alert`, `Ctrl+K`, `↑↓`, `Enter`, `Esc` | Uygulandı |
| **D** | Header / Tabs / Breadcrumbs / NavMenu | `pp-glass-header`, `pp-glass-tabs`, `pp-glass-breadcrumbs`, `pp-glass-nav-menu` | `toolbar` (Z5) / `subtle` | `compact`, `default` | selected/focus | `banner`, `tablist`, `navigation`; `←→`, `Home/End` | Uygulandı |
| **D** | DataGrid / Pagination / Filters / Empty / Status / Summary | `pp-glass-data-grid`, `pp-glass-pagination`, `pp-glass-filters`, `pp-glass-empty-state`, `pp-glass-status`, `pp-glass-data-summary` | CSS-only opak (`≥0.85`) | `compact`, `default` | selected/loading/empty | `grid`/`table`, `tabular-nums`, sticky header, `↑↓`, `Space` | Uygulandı |
| **E** | Workspace & AI İskeletleri | `pp-glass-window-surface`, `pp-glass-titlebar`, `pp-glass-window-controls`, `pp-glass-split-divider`, `pp-glass-snap-indicator`, `pp-glass-workspace-switcher`, `pp-glass-ai-surface`, `pp-glass-prompt-input`, `pp-glass-action-preview`, `pp-glass-tool-indicator`, `pp-glass-explanation-confirm` | `prominent`, `floating`, `toolbar` | iskelet API | default/selected/loading | `region`, `separator`, `toolbar`, `status` (motor bağlama Faz 4–5) | Kısmi (İskelet) |

## 3. Token-Only Kuralı ve Katalog Stratejisi
- `npm run check:glasscn-tokens` (`scripts/check-glasscn-tokens.mjs`) tüm `src/app/features/shell/glasscn/*.ts` dosyalarında sabit hex renk (`#...`), `rgba(...)`, sabit `backdrop-filter: blur(...)` ve sabit `box-shadow:` kullanımını yasaklar.
- `?shell=catalog` rotası `app.html` üzerinden koşullu olarak (`shellMode() === 'catalog'`) render edilir ve canlı bileşen matrisine ek olarak **sıfır özel CSS ile** kurulmuş bir `Stok Listesi + Filtre + Detay Paneli` doğrulama ekranı sunar.
