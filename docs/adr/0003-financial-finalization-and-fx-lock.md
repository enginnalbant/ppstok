# ADR-0003: Tekil Finansal Hesaplama Motoru, Döviz Kuru Kilidi ve 2 Aşamalı Sayısal İçe Aktarım

- **Durum:** Kabul Edildi
- **Bağlam:** Ekran özetleri, sipariş detay PDF'si, bekleyen siparişler PDF'si ve cari hareket hesapları ayrı formüller kullandığında kuruş yuvarlama ve güncel/tarihsel kur farkları oluşuyordu; ayrıca bilinmeyen para birimleri sessizce `TRY` kabul edilebiliyordu.

## Karar
1. **Tekil Hesaplama Kaynağı:** Ekran, Detay PDF, Bekleyen PDF ve Cari ekstreleri tek saf motor olan `computeOrderFinancialSummary` (`src/app/core/domain/financial-document.utils.ts`) üzerinden hesaplanır; tüm ara ve nihai tutarlar `roundKurus` ile 2 ondalığa sabitlenir.
2. **Sıkı Para Birimi Normalizasyonu:** Yalnızca `TRY` (`₺`/`TL`), `USD` (`$`) ve `EUR` (`€`) desteklenir (`src/app/core/domain/currency.utils.ts` + Rust eşleniği). Bilinmeyen sembol/kod sessizce dönüştürülmez, `UnsupportedCurrencyError` fırlatır.
3. **Kesinleştirme ve Döviz Kuru Kilidi:** `finalizeOrderFinancials` kapanan siparişte `fxSnapshot`, `finalizedAt`, `finalizedPayableAmount` ve `finalizedPayableTry` alanlarını dondurur. Sonraki canlı kur değişiklikleri kesinleşmiş belgelerin TRY veya döviz tutarını geriye dönük değiştiremez.
4. **2 Aşamalı Sayısal İçe Aktarım İncelemesi:** CSV/XLSX stok ve toplu sayım içe aktarımları `parseLocalizedNumber` (TR `1.250,50` ve EN `1,250.50`) ve `csv-import-review.utils.ts` üzerinden geçer; belirsiz veya geçersiz sayısal hücreler sessizce `0` yapılmaz, inceleme/red listesine ayrılır.

## Sonuçlar
- Aynı sipariş için ekran, PDF dışa aktarımları ve cari hesap özeti kuruş bazında birebir eşleşir.
- Tarihsel finansal raporlar canlı döviz kuru dalgalanmalarından etkilenmez.
