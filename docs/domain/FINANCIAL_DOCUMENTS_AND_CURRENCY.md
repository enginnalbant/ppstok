# Alan Kılavuzu: Finansal Belgeler, Para Birimi ve İçe Aktarım Doğruluğu

Bu belge sipariş, fatura/ödeme özeti, PDF dışa aktarımı ve cari hesap tutarlarının tekil hesaplama ilkelerini tanımlar.

## 1. Para Birimi Politikası
- Desteklenen ISO kodları: `TRY` (`₺`, `TL`), `USD` (`$`), `EUR` (`€`) — kaynak: `src/app/core/domain/currency.utils.ts` ve `rust/siparis-core/src/currency.rs`.
- Bilinmeyen para birimleri (ör. `GBP`, `BTC`, geçersiz metin) sessizce `TRY` varsayılmaz; `UnsupportedCurrencyError` / `UNSUPPORTED_CURRENCY` üretir.
- Tüm finansal ara toplamlar ve ödenecek tutarlar `roundKurus` ile 2 ondalığa yuvarlanır.

## 2. Tekil Sipariş Hesaplama Akışı (`computeOrderFinancialSummary`)
Ekran özetleri (`order-summary.utils.ts`), Detay PDF (`order-detail-pdf.utils.ts`), Bekleyen Sipariş PDF'si (`pending-orders-pdf-rows.utils.ts`) ve Cari hesaplamaları (`cari-statements.utils.ts`) ortak motoru kullanır:
1. Satır brüt tutarı: `quantity * unitPrice`
2. İskonto: `discountRate` uygulanır (`rawTotal - discountAmount = vatBase`)
3. KDV ve Tevkifat: `vatAmount = vatBase * vatRate`, `tevkifatAmount = vatAmount * tevkifatRate`
4. Net ödenecek: `vatBase + vatAmount - tevkifatAmount`
5. TRY eşleniği: Açık belgede güncel/belge kuru; kesinleşmiş (`finalizedAt`) belgede kilitli `fxSnapshot.rateToTry` ve `finalizedPayableTry`.

## 3. Kesinleştirme ve Değiştirilemezlik (`finalizeOrderFinancials`)
- Bir sipariş kapatıldığında `fxSnapshot` (`currency`, `rateToTry`, `fxDate`, `fxSource`, `lockedAt`), `finalizedAt`, `finalizedPayableAmount` ve `finalizedPayableTry` kalıcı olarak sabitlenir.
- Zaten kesinleşmiş bir belgenin tekrar kesinleştirilmesi `VALIDATION_ERROR` ile reddedilir.

## 4. Sayısal İçe Aktarım (2 Aşamalı İnceleme)
- `parseLocalizedNumber` Türkçe (`1.250,50`) ve İngilizce (`1,250.50`) biçimlerini ayrıştırır.
- `csv-import-review.utils.ts` belirsiz veya geçersiz sayısal hücreleri kullanıcı inceleme/red listesine ayırır (`bulkCountReviewRows`, `bulkCountRejectedRows`); bozuk değer asla sessizce `0` olarak stok veya maliyete yazılmaz.
