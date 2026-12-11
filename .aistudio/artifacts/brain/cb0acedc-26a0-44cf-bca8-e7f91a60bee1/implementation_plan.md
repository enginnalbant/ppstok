# Aurolis Ürün Zekâsı Motoru (Product Intelligence Engine)

Aurolis Business Suite bünyesinde ürünleri yalnızca adlarının ilk kelimesine veya ham metin eşleşmesine göre değil; ürün kimliği, ürün ailesi, alt tip, teknik nitelikler, malzemeler, standartlar, ölçüler ve semantik ilişkiler üzerinden anlayan, kontrollü kategori evrimi ve doğrulanmış geri bildirimle sürekli öğrenen bağımsız bir Ürün Zekâsı altyapısı tasarlayıp devreye alıyoruz. Bu yapı, mevcut stok ve satınalma modüllerinden bağımsız bir ortak iş kabiliyeti olarak hem tarayıcıda anlık WASM motoruyla hem de kendi kendine barındırılan Rust Axum API + PostgreSQL/pgvector servisiyle çalışır.

---

## Kullanıcı Onayı ve Kritik Kararlar

> [!IMPORTANT]
> Aşama 1'de onayladığınız üç temel mimari karar bu planın omurgasını oluşturur. Uygulamaya geçmeden önce aşağıdaki kesinleşmiş tercihleri ve önerilen varsayılan yönetişim eşiklerini gözden geçirip onaylayın.

- **Onaylanan Karar 1 — Çalışma Zamanı Mimarisi (Hibrit Rust Çekirdeği):** Tüm anlama, çıkarma, skorlama, kümeleme, bilgi grafiği, öğrenme hafızası, yönetişim ve değerlendirme mantığı saf Rust çekirdeğinde yazılacak; aynı çekirdek hem tarayıcı içi canlı Angular deneyimi için WASM olarak derlenecek hem de kendi kendine barındırılan PostgreSQL + `pgvector` destekli Rust Axum HTTP servisini güçlendirecektir.
- **Onaylanan Karar 2 — 5. Kademe LLM Sağlayıcısı:** Belirsiz ve çok anlamlı ürünler için yerel Ollama / `llama.cpp` çıkarımı kullanılacak; yerel model erişilemediğinde veya hızlı çevrimdışı modda sistem deterministik + semantik kurallarla kesintisiz çalışmaya devam edecektir.
- **Onaylanan Karar 3 — İlk Teslimat Kapsamı:** Onay sonrasında doğrulamalı fazlar hâlinde **tam dikey dilim (Full Vertical Slice)** teslim edilecektir: saf Rust zekâ çekirdeği, WASM bağlamları, Axum API ve PostgreSQL/pgvector şeması, Zorunlu Senaryolar A–G değerlendirme test takımı, 11 bölümlü **AI Kategorizasyon Merkezi** arayüzü ve 11 temel mimari doküman.
- **Önerilen Varsayılan — Güven ve Kategori Oluşturma Eşikleri:**
  - Otomatik sınıflandırmaya uygunluk: `%95–%100` (kimlik veya hiyerarşi çakışması varsa skor yüksek olsa bile engellenir).
  - Yapılandırılabilir onay / öneri: `%80–%94`; İnsan incelemesi: `%60–%79`; Sınıflandırılmamış bırakma: `<%60`.
  - Kategori popülasyon rehberi: `1` ürün (otomatik oluşturma yok), `2–4` ürün (mevcut kategoriyi tercih et), `5–9` ürün (alt tip önerisi değerlendir), `10+` ürün (semantik tutarlılık kanıtlanırsa yeni kategori öner). Tüm eşikler **Kurallar ve Politikalar** ekranından değiştirilebilir.
- **Önerilen Varsayılan — Üretim Verisi Koruma Kapısı:** AI motoru hiçbir zaman onaylı stok kartlarını veya üretim kategorilerini doğrudan ezmez; her yapısal değişiklik önizleme, etki analizi, sürümleme ve tek tıkla geri alma (rollback) zorunluluğuna tabidir.

---

## 1. Genel Bakış ve Temel Kavram

### Ne Yapar?
Ürün Zekâsı Motoru, sisteme giren her ürünü (stok adı, açıklaması, SKU, barkod, marka, üretici, mevcut nitelikler ve geçmiş kayıtlar) 11 aşamalı bir zekâ boru hattından geçirir. Bir ürünün adını yalnızca kelime dizisi olarak görmek yerine; **ürün kimliğini** (örn. `Vida`), **ürün ailesini** (örn. `Bağlantı Elemanları`), **alt tipini** (örn. `Bombe Başlı Vida`), **teknik parametrelerini** (örn. `Malzeme: Paslanmaz Çelik`, `Çap: M8`, `Boy: 30 mm`, `Standart: DIN 7985`) ve **ilişkili ürün/aksesuar bağlarını** (örn. `Reformer Yay Seti` → `Pilates Ekipmanları / Reformer Aksesuarları`) ayrıştırır.

### Hedef Kullanıcılar ve Kullanım Bağlamı
- **Katalog ve Stok Yöneticileri:** Yeni veya toplu aktarılan ürünleri (Excel, barkod, tedarikçi listeleri) tek tek manuel sınıflandırmak yerine kanıt temelli önerileri hızlıca onaylar veya düzeltir.
- **Satınalma ve Operasyon Uzmanları:** Farklı tedarikçilerden farklı adlarla gelen eşdeğer teknik ürünleri (örn. Türkçe/İngilizce karışık veya kısaltmalı adlar) aynı ürün ailesi altında tutarlı biçimde görür.
- **Sistem Yöneticileri ve Kalite Sorumluları:** Kategori ağacının şişmesini önler, mükerrer kategori önerilerini yakalar, güven kalibrasyonunu izler, politika değişikliklerini kıyaslama (benchmark) veri setinde test edip onaylar ve gerektiğinde eski kategori sürümlerine geri döner.

### Faz 0 Mevcut Sistem Denetimi Özeti
Mevcut depo incelendiğinde şu temel bulgular tespit edilmiştir:
- **Mevcut Veri Kaynakları:** Canlı arayüzde stok kartları ve parça kategorileri (sadece düz metin kategori adı ve basit üst-alt ilişkisi) bulunuyor; ayrıca öz-barındırılan Docker yapısında izole bir çekirdek PostgreSQL veritabanı ve `pgvector` destekli 21 tablolu bir AI PostgreSQL veritabanı şeması halihazırda konumlandırılmış durumda.
- **Mevcut Sınıflandırma Açığı:** Kategorizasyon şu anda yalnızca manuel açılır liste seçimine ve toplu stok sihirbazındaki basit metin ön-ek gruplamasına dayanıyor. Kategori yaşam döngüsü, sürümleme, birleştirme/bölme önizlemesi, geri alma, doğrulanmış öğrenme hafızası ve bilgi grafiği tabanlı sınıflandırma mevcut değil.
- **Sahiplik ve Güvenlik İlkesi:** Mevcut veri sahipliği politikası gereği çekirdek veritabanı tek yetkili kaynak (Source of Truth) olarak kalmalı, AI veritabanı ile çapraz yabancı anahtar (cross-DB FK) kurulmamalı ve AI katmanı devre dışı kalsa bile temel ERP akışları kesintisiz çalışmalıdır.

### Temel Değer
- **Ön-Ek Tuzağından Kurtuluş:** "Combo Cadillac Reformer", "Cadillac Reformer Ahşap" ve "Reformer Yay Seti" aynı kör sepete atılmaz; ekipman sistemi ile aksesuar bileşeni anlam bazlı ayrıştırılır.
- **Mükerrer Kategori Freni:** Tekil ürünler için gereksiz kategori açılmaz; her yeni kategori önerisi mevcut ağaç ve ürün aileleriyle kanıtlı olarak kıyaslanır.
- **Biriken Kurumsal Hafıza:** Kullanıcı her düzeltme yaptığında motor yalnızca o ürün adını ezberlemez; yeterli kanıt oluştuğunda altta yatan terminolojiyi, eşanlamlılığı veya sınıflandırma örüntüsünü doğrulanmış bilgi katmanına taşır.

---

## 2. Kullanıcı Deneyimi ve Görsel Tasarım

### Temel Kullanıcı Akışları
AI Kategorizasyon Merkezi, mevcut Aurolis uygulamasının içinde ayrı bir web uygulaması açmadan doğal bir üst düzey modül olarak yaşar ve 11 işlevsel bölüme ayrılır:

1. **Genel Bakış (Overview):** Motorun canlı çalışma durumu (WASM / Axum API + Ollama yedek durumu), analiz edilen, sınıflandırılan, sınıflandırılmamış ve onay bekleyen ürün sayıları, kategori çakışmaları, mükerrer kategori adayları, kıyaslama doğruluk oranı ve son öğrenme olayları tek bakışta sunulur.
2. **Ürün Analizi (Product Analysis):** Kullanıcı mevcut bir stok kartını seçer veya ham ürün metni/açıklaması girer; motor anında normalize edilmiş metni, çıkarılan teknik ifadeleri, kanonik ürün kimliğini, ürün ailesini, güven puanlı nitelik tablosunu (kaynak/provenance bilgisiyle), değerlendirilen aday kategorileri, reddedilen alternatifleri ve insan-okunur kanıt özetini gösterir.
3. **Sınıflandırma Kuyruğu (Classification Queue):** Güven bandına (`Otomatik Uygun`, `Öneri`, `İnsan İncelemesi`, `Çakışma / Sınıflandırılmamış`) göre filtrelenen yüksek yoğunluklu tablo. Kullanıcı tekil veya toplu onay verir, düzeltme seçip gerekçe girer (doğrudan öğrenme olayına dönüşür) ve toplu işlem öncesi tam etki önizlemesini görür.
4. **Ürün Ailesi Keşfi (Product Family Discovery):** Benzer teknik kimliğe sahip ürün kümelerini, küme dışı kalan aykırı ürünleri (outlier) ve aile birleştirme/ayırma önerilerini görselleştirir. Kullanıcı bir ürün ailesini mevcut kategoriye bağlayabilir veya kontrollü kategori önerisi başlatabilir.
5. **Kategori Yönetimi (Category Management):** Etkileşimli kategori hiyerarşi ağacı, yaşam döngüsü rozetleri (`DISCOVERED` → `PROPOSED` → `VALIDATING` → `APPROVED` → `ACTIVE` → `MONITORED`, ek olarak `REJECTED`, `MERGE_PENDING`, `SPLIT_PENDING`, `ARCHIVED`, `RESTORED`), mükerrer kategori tespit paneli, birleştirme/bölme/yeniden adlandırma/üst değiştirme önizleme diyaloğu ve sürüm geçmişinden tek tıkla geri alma (rollback).
6. **Bilgi Grafiği (Knowledge Graph):** Ürünler, aileler, kategoriler, standartlar (`DIN 934`, `DIN 7985`), malzemeler, eşanlamlılar ve uyumluluk bağları arasında etkileşimli ilişki gezgini. Her kenar tıklanarak ilişki tipi (`IS_A`, `BELONGS_TO`, `HAS_STANDARD`, `MADE_OF`, `COMPATIBLE_WITH` vb.), güven skoru, doğrulama durumu ve kökeni incelenir.
7. **Öğrenme ve Geri Bildirim (Learning & Feedback):** 5 katmanlı hafıza gezgini (Terminoloji, Ürün Bilgisi, Sınıflandırma Hafızası, İlişki Hafızası, Politika Zekâsı). Doğrulanmış bilgiler ile doğrulanmamış AI keşifleri ve reddedilen öneriler görsel olarak kesin sınırlarla ayrılır; kullanıcı yeni terminoloji/eşanlamlılık adaylarını onaylar veya reddeder.
8. **Model Yönetimi (Model Management):** Aktif Rust kural sürümü, çok dilli gömme (embedding) yapılandırması, yerel Ollama/llama.cpp bağlantı sağlığı, kademeli çıkarım dağılımı (hangi yüzde deterministik/semantik çözüldü, hangi yüzde LLM'e gitti) ve sürüm karşılaştırması.
9. **Kurallar ve Politikalar (Rules & Policies):** Güven eşikleri, kategori popülasyon eşikleri (`1`, `2–4`, `5–9`, `10+`), otomatik onay kısıtları ve çakışma engelleme kuralları için etkileşimli ayar editörü; değişiklikler kaydedilmeden önce kıyaslama veri setine karşı regresyon testinden geçirilir.
10. **Değerlendirme ve Performans (Evaluation & Performance):** İnsan doğrulamalı kıyaslama (benchmark) veri setini ve Zorunlu Senaryolar A–G'yi tek tıkla canlı çalıştırır; kimlik doğruluğu, nitelik hassasiyet/duyarlılık (precision/recall), Top-k kategori doğruluğu, hiyerarşik doğruluk, sahte kategori oluşturma oranı, güven kalibrasyonu ve regresyon kıyaslamasını gerçek ölçümlerle raporlar.
11. **Denetim Geçmişi (Audit History):** Değiştirilemez (append-only) olay günlüğü; her sınıflandırma, kategori mutasyonu, politika güncellemesi, onay, ret ve geri alma işleminin kim tarafından, hangi model/kural sürümüyle ve ne zaman yapıldığını filtrelenebilir tablo olarak sunar.

**Mevcut Modüllerle Doğal Entegrasyon:** Toplu Stok Sihirbazı ve Stok Defteri, yeni eklenen veya eşleşmeyen ürünler için basit kelime ön-eki yerine doğrudan ortak Ürün Zekâsı çekirdeğinden kimlik, aile ve kategori önerisi alır; stok modülü motorun sahibi değil, tüketicisi konumundadır.

### Görsel Kimlik ve Tema
- **Estetik Yön:** Mevcut Aurolis Business Suite tasarım diliyle tam uyumlu, sakin-operasyonel (calm operational) kurumsal SaaS kontrol merkezi. Gereksiz dekoratif efektlerden, sahte "yenilik/skor" panolarından ve alt şerit telemetri bantlarından arındırılmış, karar odaklı arayüz.
- **Renk Paleti ve Atmosfer:**
  - Temiz açık zemin (`--background: #F8FAFC`, yüzeyler `#FFFFFF`) ve ince `1px` nötr sınır çizgileri (`#E2E8F0`) ile tek katmanlı derinlik (kart içinde kart yığılması yok).
  - Ana marka vurgusu Aurolis zümrüt/yeşil-petrol (`--primary: #0F766E` / `#059669`) ve koyu arduvaz tipografi (`#0F172A`, ikincil `#475569`).
  - Semantik durum renkleri yalnızca gerçek veri durumları için kullanılır: Yeşil (`#16A34A`) onaylı/aktif/yüksek güven, Kehribar (`#D97706`) inceleme/öneri/uyarı, Kızıl (`#DC2626`) kimlik çakışması/hata/reddedildi.
- **Tipografi ve Hiyerarşi:**
  - Başlıklar ve gezinme için `Plus Jakarta Sans`, yoğun tablolar ve form içerikleri için `12px–14px` okunaklı sans gövde; tüm güven yüzdeleri, ölçüler (`M8x30`), sürüm numaraları, sayaçlar ve zaman damgaları için kesinlikle `JetBrains Mono` ve `tabular-nums`.
- **Bileşen Düzeni ve Yoğunluk:**
  - Mevcut sol kenar çubuğu (`240px–280px`) + üst bağlamsal ekmek kırıntısı çubuğu (solda konum yolu, sağda en fazla 1–2 birincil eylem düğmesi) + 11 bölümlü kompakt sekme/alt-gezinme ve ana çalışma alanı.
  - Veri tablolarında `36px–44px` kompakt satır yüksekliği, metinler sola, sayısal/güven değerleri sağa hizalı; gereksiz hap (pill) yığınları yerine temiz satır içi metin ayracı ve yalnızca gerçek durum göstergelerinde tekil kompakt rozetler.

### Etkileşimli Geri Bildirim ve Durum Tamlığı
- Her görünüm dört eksiksiz durumu destekler: **Dolu Durum** (gerçek analiz ve kıyaslama verileri), **Boş Durum** (ne beklendiğini açıklayan net metin + birincil başlatma düğmesi), **Yükleniyor Durumu** (tablo geometrisiyle uyumlu iskelet yer tutucular) ve **Filtrelenmiş Durum** (canlı arama, güven bandı ve yaşam döngüsü filtreleri).
- Toplu onay, kategori birleştirme/bölme ve geri alma işlemleri her zaman etkilenen ürün sayısını ve olası çakışmaları gösteren onay önizleme penceresi ve tamamlanma bildirimi (toast) ile çalışır.

---

## 3. Temel Ürün Kararları ve Ödünleşimler

### Karar 1: Hibrit Rust Çekirdeği (WASM + Axum HTTP API)
- **Seçilen Yaklaşım:** Saf Rust zekâ kütüphanesi tek doğruluk kaynağı olarak yazılır; tarayıcı içi anlık analiz için WASM hedefine, sunucu tarafı toplu işleme ve PostgreSQL/pgvector depolama için ise Tokio + Axum HTTP servisine derlenir.
- **Neden:** Kullanıcı onayına uygun olarak hem tarayıcı ortamında sıfır gecikmeyle canlı, gerçek Rust analizi sağlar hem de kurumsal kendi kendine barındırılan (self-hosted) Axum + PostgreSQL dağıtım şartını eksiksiz karşılar. İki ayrı dilde çift mantık yazma ve tutarsızlık riskini tamamen ortadan kaldırır.
- **Değerlendirilen Alternatifler:** Yalnızca Python FastAPI veya yalnızca TypeScript uygulaması reddedildi; ilki tarayıcı içi canlı ortamda harici sunucu bağımlılığı yaratıyor, ikincisi Rust + Axum mimari gereksinimini karşılamıyordu.

### Karar 2: Çift Veritabanı İzolasyonu ve Kota-Dostu İstemci Katmanı
- **Seçilen Yaklaşım:** Operasyonel stok ve kategori kayıtları çekirdek veritabanında yetkili kalır; AI zekâ tabloları (analiz sonuçları, kanıtlar, terminoloji, doğrulanmış örnekler, bilgi grafiği kenarları, kategori önerileri, sürümler, değerlendirme koşuları ve değiştirilemez denetim günlüğü) izole AI PostgreSQL (`pgvector`) şemasında tutulur. Tarayıcı çalışma modunda ise mevcut canlı Firestore koleksiyonları okunurken AI çalışma alanı durumu kota dostu yerel kalıcı önbellek ve isteğe bağlı Axum API senkronizasyonuyla yönetilir; yalnızca insan onaylı kategori atamaları çekirdek kayıtları günceller.
- **Neden:** Çekirdek ERP verisinin AI deneylerinden etkilenmesini önler, AI servisi kesilse bile uygulamanın çalışmasını korur ve ücretsiz katman Firestore okuma kotasını gereksiz dinleyicilerle tüketmez.
- **Değerlendirilen Alternatifler:** Ayrı bir Neo4j graf veritabanı veya Qdrant eklemek bu aşamada reddedildi; mevcut PostgreSQL + `pgvector` yığını erken aşamada fazladan altyapı yükü olmadan hem vektör hem graf sorgularını karşılar.

### Karar 3: 6 Kademeli Çıkarım Stratejisi (Yerel Ollama + Deterministik Yedek)
- **Seçilen Yaklaşım:** Her ürün için doğrudan LLM çağrısı yapılmaz. Sırayla: (1) Deterministik normalizasyon ve teknik ifade çıkarımı, (2) Çok dilli terminoloji sözlüğü araması, (3) Hibrit semantik + sözlüksel geri getirme, (4) Hafif skorlama ve yapısal uyumluluk analizi, (5) Yalnızca belirsiz/çakışmalı vakalarda yerel Ollama/`llama.cpp` yapısal akıl yürütme (çevrimdışıysa güvenli deterministik yedek), (6) Çözülemeyen vakalarda insan incelemesi.
- **Neden:** Maliyeti ve gecikmeyi dramatik biçimde düşürür, deterministik kuralların tutarlılığını korur ve LLM çıktılarının asla doğrulamasız üretim verisine yazılmamasını garanti eder.

### Karar 4: Muhafazakâr Kategori Yaşam Döngüsü ve Geri Alma Yönetişimi
- **Seçilen Yaklaşım:** Yeni kategori keşfi ile kategori oluşturma birbirinden kesin biçimde ayrılır. Her kategori yaşam döngüsü (`DISCOVERED` → `PROPOSED` → `VALIDATING` → `APPROVED` → `ACTIVE` → `MONITORED`) ve her birleştirme/bölme/yeniden adlandırma işlemi sürüm anlık görüntüsü (snapshot) üretir; tek tıkla önceki sürüme geri dönülebilir.
- **Neden:** "Her farklı ürün adı için yeni kategori açılması" kaynaklı taksonomi kirlenmesini önler ve kurumsal denetlenebilirlik sağlar.

### Karar 5: Doğrulanmış Bilgi ile AI Keşiflerinin Kesin Ayrımı
- **Seçilen Yaklaşım:** 5 katmanlı öğrenme hafızasında yalnızca insan tarafından onaylanmış veya düzeltilmiş kayıtlar `VERIFIED` olarak işaretlenir; AI tarafından üretilen hipotezler `UNVERIFIED` veya `EXPERIMENTAL` havuzunda kalır ve asla yetkili eğitim verisi gibi kullanılmaz. Politika değişiklikleri kıyaslama testini geçmeden etkinleşmez.
- **Neden:** Kendi hatalarını pekiştiren (feedback loop poisoning) yapay zekâ sapmalarını engeller.

---

## 4. Teknik Mimari ve Veri Stratejisi *(Teknik Referans)*

### Sistem Mimarisi ve Bileşen İlişkileri

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     AUROLIS ANGULAR 21 WEB UYGULAMASI                        │
│  ┌───────────────────────────────────────┐  ┌─────────────────────────────┐ │
│  │  AI Kategorizasyon Merkezi (11 Bölüm) │  │  Stok Defteri & Toplu Stok  │ │
│  │  Genel Bakış · Analiz · Kuyruk · Aile │  │  Sihirbazı (Tüketici Modül) │ │
│  │  Kategoriler · Graf · Öğrenme · Model │  └──────────────┬──────────────┘ │
│  │  Politikalar · Değerlendirme · Denetim│                 │                │
│  └───────────────────┬───────────────────┘                 │                │
│                      └──────────────────┬──────────────────┘                │
│                                         ▼                                   │
│          ┌────────────────────────────────────────────────────────┐         │
│          │   Ortak Çekirdek Ürün Zekâsı Servisi (Core Capability) │         │
│          │   (Stok modülünden bağımsız · Politika & Sürüm Kapısı) │         │
│          └─────────────┬────────────────────────────┬─────────────┘         │
└────────────────────────┼────────────────────────────┼───────────────────────┘
                         │ Yerel Anlık Çalıştırma     │ HTTP REST (/api/v1/intelligence/*)
                         ▼                            ▼
┌─────────────────────────────────────┐  ┌────────────────────────────────────┐
│  RUST WASM BAĞLAMI (Tarayıcı İçi)   │  │   RUST AXUM HTTP API & İŞÇİLERİ    │
│  Sıfır gecikmeli analiz, kümeleme,  │  │   Asenkron toplu işler, RBAC,      │
│  graf ve kıyaslama değerlendirmesi  │  │   idempotent kuyruk, gözlemlenme   │
└──────────────────┬──────────────────┘  └───────┬────────────────────┬───────┘
                   │                             │                    │
                   └──────────────┬──────────────┘                    │
                                  ▼                                   ▼
        ┌─────────────────────────────────────────────┐  ┌────────────────────┐
        │     SAF RUST ÜRÜN ZEKÂSI ÇEKİRDEĞİ (Core)   │  │  YEREL LLM (5.Kat) │
        │  [A] Ürün Anlama & İfade/Nitelik Çıkarımı   │  │  Ollama / llama.cpp│
        │  [B] Semantik Geri Getirme & Eşanlamlılık   │  │  + Çevrimdışı      │
        │  [C] Hiyerarşik Sınıflandırma & Skorlama    │  │    Deterministik   │
        │  [D] Ürün Ailesi Keşfi & Artımlı Kümeleme   │  │    Yedek Motor     │
        │  [E] Kategori Zekâsı & Mükerrer Tespiti     │  └────────────────────┘
        │  [F] 5 Katmanlı Sürekli Öğrenme Hafızası    │
        │  [G] Bilgi Grafiği (12 İlişki Tipi)         │
        │  [H] Yönetişim, Sürümleme & Geri Alma       │
        │  [I] Kıyaslama Değerlendirme (Senaryo A–G)  │
        └─────────────────────────┬───────────────────┘
                                  │
           ┌──────────────────────┴──────────────────────┐
           ▼                                             ▼
┌──────────────────────────────┐        ┌─────────────────────────────────────┐
│  ÇEKİRDEK ERP VERİTABANI     │        │   İZOLASYONLU AI VERİTABANI         │
│  (Yetkili Kaynak / SoT)      │        │   PostgreSQL 16 + pgvector (HNSW)   │
│  - Stoklar / Ürünler         │        │   - Analiz & Karar Kanıtları        │
│  - Onaylı Kategoriler        │        │   - Ürün Aileleri & Kategori Sürüm  │
│  (Yalnızca Onaylı Yazım)     │        │   - Terminoloji & Doğrulanmış Örnek │
└──────────────────────────────┘        │   - Bilgi Grafiği Kenarları         │
                                        │   - Model/Kural Kayıt & Denetim     │
                                        └─────────────────────────────────────┘
```

### 11 Aşamalı Ürün Zekâsı İşleme Boru Hattı

```text
[1. Veri Alımı] ──▶ [2. Metin Normalizasyonu] ──▶ [3. İfade Çıkarımı]
 (Ad, Açıklama,      (Dil tespiti TR/EN,           (Tür, Aile, Alt Tip,
  SKU, Barkod,        ölçü standardizasyonu,        Malzeme, Yüzey, DIN/ISO,
  Marka, Nitelik)     orijinal ad korunur)          Ölçü, Model, Marka)
                                                           │
                                                           ▼
[6. Semantik Geri Getirme] ◀── [5. Nitelik Çıkarımı] ◀── [4. Kimlik Çözümleme]
 (Sözlüksel + Vektör +          (Kaynak & güvenle         (Eşanlamlılar,
  Yapısal Hibrit Arama)          yapılandırılmış           kısaltmalar, dil
        │                        nitelik tablosu)          varyasyonları)
        ▼
[7. Sınıflandırma Akıl Yürütmesi] ──▶ [8. Kategori Gereklilik Değerlendirmesi]
 (Aday sıralama, hiyerarşi uyumu,      (Mevcut yeterli mi? Alt tip mi?
  çakışma tespiti, alternatifler)       Yeni aile mi? İnceleme mi?)
                                                   │
                                                   ▼
[11. Öğrenme Geri Bildirimi] ◀── [10. Sınıflandırma İcrası] ◀── [9. Yönetişim Doğrulaması]
 (Onay/düzeltme/ret kaydı,        (Sürüm, güven, kanıt,          (Politika, mükerrerlik,
  5 katmanlı doğrulanmış           model/kural sürümü ve           kimlik çakışması engeli,
  hafıza & regresyon testi)        onay kaynağı kaydı)             yetki kontrolü)
```

### Veri Modeli, Bilgi Grafiği ve Durum Katmanları
- **Operasyonel ve Zekâ Varlıkları (PostgreSQL + pgvector şeması):** Ürünler ve çıkarılan nitelikler (provenance + confidence), ürün aileleri, yaşam döngülü ve sürümlü kategoriler, kategori ilişkileri, ürün sınıflandırma atamaları, sınıflandırma kararları ve kanıt referansları, çok dilli terminoloji ve takma adlar (`terminology`, `terminology_aliases`), semantik ve bilgi grafiği ilişkileri, öğrenme geri bildirim olayları, doğrulanmış örnekler (`verified_examples`), kategori değişiklik önerileri (`category_change_proposals`), sürüm anlık görüntüleri (`category_versions`), model ve kural kayıtları (`model_registry`, `rule_registry`), değerlendirme koşuları (`evaluation_runs`) ve yalnızca eklenebilir denetim olayları (`audit_events`).
- **Bilgi Grafiği Varlık ve İlişki Modeli:** 12 varlık tipi (`Product`, `Product Family`, `Category`, `Subcategory`, `Technical Concept`, `Attribute`, `Standard`, `Material`, `Brand`, `Model`, `Terminology`, `Classification Decision`) arasında güven skoru, köken, doğrulama durumu ve sürüm taşıyan 12 zorunlu ilişki kenarı (`IS_A`, `BELONGS_TO`, `HAS_ATTRIBUTE`, `HAS_STANDARD`, `MADE_OF`, `HAS_VARIANT`, `RELATED_TO`, `SYNONYM_OF`, `PARENT_OF`, `COMPATIBLE_WITH`, `REPLACES`, `DERIVED_FROM`).
- **Yapısal Sınıflandırma Yanıt Sözleşmesi:** Her karar kesin tipli Rust sözleşmesiyle döner (`product_id`, `product_identity`, `product_family`, `proposed_category`, `category_path`, yapılandırılmış `attributes`, çok boyutlu `confidence` kırılımı, `decision`, `requires_review`, kanıt listesi `evidence`, reddedilen `alternatives`, `model_version`, `rule_version`) ve hiçbir zaman özel düşünce zinciri (chain-of-thought) sızdırmaz.

### Etkileşimli Bileşen ve Durum Eşleştirmesi
- **Ürün Analizi & Toplu İşleme Akışı:** Kullanıcı tekil ürün analizi veya katalog toplu sınıflandırması başlattığında, ortak zekâ servisi önce yerel Rust WASM motorunu (veya yapılandırılmışsa Axum API asenkron iş uç noktasını) tetikler; analiz çıktısı anlık olarak durum deposuna yazılır, kuyruk sayaçları güncellenir ve her kararın kanıt ağacı inceleme çekmecesinde açılır.
- **Onay, Düzeltme ve Öğrenme Döngüsü:** Kuyruktan yapılan her "Onayla", "Kategoriyi Düzelt + Gerekçe" veya "Reddet" eylemi atomik bir geri bildirim olayı oluşturur, doğrulanmış öğrenme katmanını günceller, denetim günlüğüne kayıt düşer ve yalnızca onaylı atamaları ilgili ürünün kategori alanına yansıtır.
- **Kategori Yaşam Döngüsü ve Geri Alma:** Yeni kategori önerisi, birleştirme, bölme, yeniden adlandırma veya üst değiştirme başlatıldığında sistem önce etkilenen ürün listesini ve çakışma kontrollerini hesaplayan bir önizleme üretir. Onaylandığında yeni bir kategori sürümü oluşturulur; "Geri Al (Rollback)" tıklandığında önceki sürüm anlık görüntüsü ve ürün atamaları işlem güvenliğiyle geri yüklenir.
- **Politika ve Kıyaslama Regresyon Kapısı:** Kurallar ekranında eşik değiştirildiğinde kullanıcı değişikliği doğrudan canlıya almadan önce değerlendirme motorunu 7 Zorunlu Senaryo (A–G) ve kıyaslama veri seti üzerinde çalıştırır; doğruluk veya yanlış kategori oranı bozulursa uyarı gösterilir.

### Sürümlü REST API Sözleşmeleri (`/api/v1/intelligence/*`)
Axum API servisi, tüm temel akışları tipli sözleşmeler, rol tabanlı yetki kontrolü ve büyük toplu işlemler için idempotent iş kimliği (`job_id`) ile sunar:
- `POST /api/v1/intelligence/analyze-product` — Tekil ürün anlama, ifade ve nitelik çıkarımı.
- `POST /api/v1/intelligence/classify-product` — Tam 11 aşamalı sınıflandırma ve kanıtlı öneri.
- `POST /api/v1/intelligence/classify-batch` — Asenkron, idempotent toplu sınıflandırma işi başlatma ve durum sorgulama.
- `GET /api/v1/intelligence/products/{id}/analysis` & `.../recommendations` — Kayıtlı analiz ve aday öneriler.
- `GET /api/v1/intelligence/categories/candidates` & `POST .../categories/proposals` — Kategori adayları ve kontrollü yapısal öneriler.
- `POST /api/v1/intelligence/categories/{id}/approve-change` & `.../rollback` — Yönetişimli onay ve sürüm geri alma.
- `POST /api/v1/intelligence/feedback` & `GET /api/v1/intelligence/learning/status` — Geri bildirim kaydı ve 5 katmanlı öğrenme durumu.
- `GET /api/v1/intelligence/evaluation/metrics` & `POST /api/v1/intelligence/evaluation/run` — Kıyaslama metrikleri ve canlı değerlendirme koşusu.

### Değerlendirme Kıyaslaması ve Zorunlu Test Senaryoları (A–G)
İnsan doğrulamalı kıyaslama veri seti (Türkçe, İngilizce, karma dilli teknik adlar, kısaltmalar, ölçüler, malzemeler, varyantlar ve çelişkili açıklamalar) hem Rust birim/entegrasyon testlerinde hem de arayüzdeki Değerlendirme bölümünde gerçek çalıştırmayla doğrulanır:
- **Senaryo A (Varyantlar):** `Bombe Başlı Vida M6x20 / M8x30 / M10x40` → Aynı ürün ailesi ve alt tip, farklı boyut/ölçü nitelikleri.
- **Senaryo B (Vida Alt Tipleri):** `Bombe Başlı / Havşa Başlı / Silindir Başlı Vida` → Aynı üst aile, ayrıştırılabilir alt tipler.
- **Senaryo C (Bağlantı Elemanı Kimlikleri):** `DIN 934 Somun`, `DIN 125 Pul`, `Bombe Başlı Vida` → Ortak üst aile altında farklı ürün kimlikleri.
- **Senaryo D (Bileşik İsimler):** `Combo Cadillac Reformer`, `Cadillac Reformer Ahşap`, `Reformer Yay Seti` → Bağlamsal ürün ailesi tanıma, aksesuar ile ana ekipmanın ayrılması.
- **Senaryo E (Tekil Ürün):** Yalnızca bir kez görülen ve mevcut kategorisi olmayan ürün → Gereksiz yeni kategori oluşturulmaz.
- **Senaryo F (Semantik Eşdeğerlik):** Farklı ifadelerle yazılmış aynı teknik kimlik → Eşanlamlı tanıma ve teknik farkların korunması.
- **Senaryo G (Çelişkili Bağlam):** Ürün adı ile teknik açıklaması çelişen kayıt → Çakışma tespiti, otomatik onayın engellenmesi ve zorunlu insan incelemesi.

### Artımlı Teslimat Yol Haritası ve Yaşayan Dokümantasyon
Onayınız sonrasında sistem kontrolsüz tek bir kod dökümü yerine doğrulanmış artımlı aşamalarda inşa edilecektir:
1. **Faz 1–2 (Çekirdek Anlama & Semantik Motor):** Saf Rust normalizasyon, çok dilli TR/EN terminoloji sözlüğü, bileşik ifade ve DIN/ISO/ölçü/malzeme nitelik çıkarıcı, kimlik çözümleme ve hibrit semantik geri getirme.
2. **Faz 3–4 (Sınıflandırma, Aile Keşfi, 5 Katmanlı Öğrenme & Bilgi Grafiği):** Aday skorlama, artımlı kümeleme, kategori gereklilik ve mükerrerlik denetimi, doğrulanmış öğrenme hafızası ve 12 ilişkili bilgi grafiği.
3. **Faz 5 (Yönetişim, Değerlendirme, WASM & Axum API):** Güven kalibrasyonu, yaşam döngüsü sürümleme/geri alma, denetim günlüğü, Zorunlu Senaryo A–G kıyaslama koşucusu, WASM köprüsü, PostgreSQL/pgvector şeması ve Axum HTTP API servisi.
4. **Faz 6–7 (AI Kategorizasyon Merkezi Arayüzü, Entegrasyon & Dokümantasyon):** 11 bölümlü Angular arayüzü, Toplu Stok Sihirbazı & Stok Defteri entegrasyonu, 11 zorunlu yaşayan mimari doküman, mimari kural ve canlı tarayıcı doğrulaması.
