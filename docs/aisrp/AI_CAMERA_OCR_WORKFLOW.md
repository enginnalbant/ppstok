# AISRP — AI · OCR · Akıllı Kamera İş Akış Şeması ve Mimari

## 1. 7 Aşamalı Canlı Tanıma Hattı

```mermaid
flowchart LR
  S1["1. Kamera Kare Yakalama<br/>Adaptif FPS + Odak"] --> S2["2. Ön İşleme<br/>Unsharp + Otsu S/B + Ters Renk"]
  S2 --> S3["3. Sahne & Bölge Tespiti<br/>BarcoPro 3-Bölge ROI"]
  S3 --> S4["4. Çok-Geçişli OCR & Barkod<br/>ZXing/Native + Tesseract v7"]
  S4 --> S5["5. Katalog Grameri & Nitelik<br/>PP Profil + Ölçü/Malzeme"]
  S5 --> S6["6. AI 5-Eksen Karşılaştırma<br/>Kod · Barkod · Ad · Nitelik · Aile"]
  S6 --> S7{"7. Güven Kapısı"}
  S7 -->|Yüksek Güven >=92%| AUTO["Otomatik Doğrulandı"]
  S7 -->|Orta / Çakışma| CONF["Operatör Onayı + Öğrenme"]
  S7 -->|Kanıt Yetersiz| NONE["Boş Dön (Sıfır Rastgele Stok)"]
```

## 2. Tekli Tarama vs Sıralı Tarama İş Akışı

```mermaid
flowchart TD
  CAM["Canlı Kamera + AI Gözlemci"] --> VER{"Doğrulanan Ürün"}
  VER -->|Tekli Mod| LOCK["Kareyi Dondur & Kilitle"]
  LOCK --> ACT["Ürün İncele / Stok Hareketi / Yeni Tarama"]
  VER -->|Sıralı Mod| DEDUP{"3.5 sn Tekrar Koruması"}
  DEDUP -->|Yeni Ürün| ADD["Oturum Listesine +1 Ekle & Bildirim"]
  DEDUP -->|Aynı Ürün| SKIP["Tekrarı Bastır"]
  ADD --> CAM
```

## 3. 5 Eksenli AI Karşılaştırma Ağırlıkları
- **Stok Kodu / Barkod (%55):** Tam eşleşme veya katalog grameri kontrollü OCR düzeltmesi (`O/0`, `I/1`, `S/5`, `B/8`, `Z/2`).
- **Ürün Adı (%30):** Türkçe karakter koruyucu + ASCII katlamalı token örtüşmesi.
- **Teknik Nitelik (%10):** Ölçü (`M8x30`, `100*100`), çap (`Ø50`), malzeme ve renk uyumu; çakışan ölçü anında elenir.
- **Katalog Ailesi (%5):** Uzunluk + yapı + önek tam profil uyumu (`PP01..PP59`).
