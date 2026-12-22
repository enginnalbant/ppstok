# Faz 5.1 — Migrasyon Planı (ONAY BEKLİYOR)

Kaynak: `docs/liquid-glass/01-audit/06-component-inventory.md` (243 bileşen, 16 modül). Faz 3 Glasscn kiti ve Faz 4 motoru hazır.

## Parti sırası (düşük risk / çok paylaşılan → modüller)
| Parti | Kapsam | Bileşen | Politika | Risk |
|---|---|---:|---|---|
| P1 | Paylaşılan ilkeller: modal/dialog barrel (`modals.barrel.ts`), toast, buton/input/select kullanımları, `tools` | ~1 + ortak | `glass-modal`, `glass-control` | Düşük |
| P2 | `shell` kalan 17 bileşen: Header, Dock, Workspace switcher, snap göstergesi, komut paleti | 17 | toolbar/floating/prominent; **GL yalnız burada** | Orta |
| P3 | `dashboard`, `product-intelligence` kartları | 22 | `glass-standard/elevated`; tablolar opak | Düşük |
| P4 | `ai-assistant` + `aisrp` (5.5 AI yüzeyleri, onay yüzeyi zorunlu) | 17 | `glass-elevated/modal` | Orta |
| P5 | `planning`, `islerim` | 24 | modal cam; formlar/tablolar opak CSS | Orta |
| P6 | `orders`, `fason` | 31 | opak CSS tablolar | Yüksek |
| P7 | `cari`, `purchasing` | 50 | opak CSS (finans) | Yüksek |
| P8 | `mal-kabul`, `local-db` | 13 | opak CSS | Orta |
| P9 | `inventory` (stok) | 67 | opak CSS ≥0.85, WebGL yok; ayrıca 2–3 alt parti | En yüksek |
Her parti: kapsam = modülün `*.component.ts` + şablonlar; etkilenen dosyalar parti başında `index:query -- impact` ile listelenir; **geri alma** = parti başına ayrı git commit/dal (commit yalnızca sizin onayınızla), eski bileşen silinmeden önce referans kanıtı.

## Eski → yeni eşleme
| Eski | Yeni |
|---|---|
| `pp-glass-*` CSS sınıfları (`pp-glass-subtle/frosted`) | `ppGlassSurface` profil direktifi |
| Ham `<button>` / `<input>` / `<select>` | `GlassButton`, `GlassInput`, `GlassSelect`, FormField |
| Elle yazılmış modal/çekmece | `GlassDialog`, `GlassDrawer`, `ConfirmDialog` |
| Tablolar | `GlassDataGrid` (opak, tabular-nums, klavye) |
| Sabit `z-index`, `rgba()`, hex | LayerEngine `resolveOverlay` + token |
| Material Icons span | `app-glass-icon` (ICON_REGISTRY) |
Davranış farkı riskleri: odak halkası/klavye sırası, overlay z-sırası, tablo sütun hizası. Önlem: parti öncesi davranış testi + ekran görüntüsü.

## Parti döngüsü
Davranış kilidi → dönüşüm → kullanılmayan stil kanıtı → tsc/test/build/index → parti raporu → **DUR**. Tarama raporu için `check:glasscn-tokens` kapsamı feature klasörlerine genişletilecek (şu an yalnız glasscn). Mevcut durumda 30 feature dosyasında hex/rgba/z-index var.

## Açık engeller
1. Tarayıcı alt ajanı kotası bitti → öncesi/sonrası ekran görüntüsü ve görsel regresyon şu an alınamıyor.
2. İlk paket bütçesi 10.38 kB aşık; migrasyon bunu büyütebilir.
3. Persisted layout geriye uyumluluk testi (5.4) P2'de yazılacak.
