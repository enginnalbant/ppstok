import type { AppTab } from '../../../core/state/app-ui.service';
import type { InventorySubView } from '../../../models';

export type ShellQuickNavId = 'dashboard' | InventorySubView | 'analysis' | 'wizard';

export interface ShellQuickNavItem {
  id: ShellQuickNavId;
  label: string;
  icon: string;
}

export interface ShellPageMeta {
  title: string;
  subtitle: string;
}

export interface ShellCommandItem {
  id: string;
  label: string;
  category: string;
  icon: string;
  tab: AppTab;
  subTab?: string;
  invSubView?: InventorySubView;
  keywords: string;
}

export const SHELL_QUICK_NAV_ITEMS: readonly ShellQuickNavItem[] = [
  { id: 'dashboard', label: 'Gösterge Paneli', icon: 'verified' },
  { id: 'overview', label: 'Stok Defteri', icon: 'inventory_2' },
  { id: 'products', label: 'Ürünler & Hareketler', icon: 'swap_horiz' },
  { id: 'receipts', label: 'Fişler', icon: 'receipt_long' },
  { id: 'analysis', label: 'Analiz & Öngörüler', icon: 'auto_awesome' },
  { id: 'wizard', label: 'Toplu Güncelleme', icon: 'sync' },
  { id: 'settings', label: 'Ayarlar', icon: 'settings' }
];

export const SHELL_COMMAND_CATALOG: readonly ShellCommandItem[] = [
  { id: 'dashboard', label: 'Genel Gösterge Paneli', category: 'Genel', icon: 'dashboard', tab: 'dashboard', keywords: 'panel özet kontrol istasyonu dashboard' },
  { id: 'ai', label: 'AI İş Zekası Asistanı', category: 'Yapay Zeka', icon: 'auto_awesome', tab: 'ai_asistan', keywords: 'ai asistan zeka sohbet analiz' },
  { id: 'ai_kat', label: 'AI Kategorizasyon Merkezi', category: 'Yapay Zeka', icon: 'category', tab: 'ai_kategorizasyon', keywords: 'urun zekasi kategori siniflandirma bilgi grafigi aile kesfi' },
  { id: 'aisrp', label: 'AISRP Akıllı Stok Tarayıcı', category: 'Yapay Zeka', icon: 'qr_code_scanner', tab: 'aisrp_scanner', keywords: 'aisrp barkod qr gs1 ocr etiket kamera tarayici semantik arama' },
  { id: 'talepler', label: 'Talepler', category: 'Satınalma', icon: 'ballot', tab: 'talep_listesi', keywords: 'talep istek satınalma' },
  { id: 'planlama', label: 'Sipariş Planlama', category: 'Satınalma', icon: 'event_note', tab: 'planlama', keywords: 'planlama projeksiyon teklif' },
  { id: 'siparisler', label: 'Sipariş Defteri', category: 'Satınalma', icon: 'shopping_cart', tab: 'siparisler', keywords: 'sipariş aktif sözleşme' },
  { id: 'fason', label: 'Fason İşler', category: 'Satınalma', icon: 'precision_manufacturing', tab: 'fason', keywords: 'fason atölye üretim' },
  { id: 'mal_kabul', label: 'Mal Kabul İstasyonu', category: 'Satınalma', icon: 'inventory', tab: 'mal_kabul', keywords: 'mal kabul teslim giriş' },
  { id: 'completed', label: 'Tamamlanan Siparişler', category: 'Satınalma', icon: 'task_alt', tab: 'completed_orders', keywords: 'tamamlanan arşiv geçmiş' },
  { id: 'stoklar', label: 'Stok Defteri', category: 'Stoklar', icon: 'inventory_2', tab: 'stoklar', invSubView: 'overview', keywords: 'stok defter envanter depo' },
  { id: 'stok_urunler', label: 'Ürünler & Hareketler', category: 'Stoklar', icon: 'swap_horiz', tab: 'stoklar', invSubView: 'products', keywords: 'ürünler hareketler barkod' },
  { id: 'stok_fisler', label: 'Stok Fişleri', category: 'Stoklar', icon: 'receipt_long', tab: 'stoklar', invSubView: 'receipts', keywords: 'fiş irsaliye makbuz' },
  { id: 'stok_rapor', label: 'Stok Raporları', category: 'Stoklar', icon: 'assessment', tab: 'stok_raporlari', keywords: 'stok rapor değerleme' },
  { id: 'stok_analiz', label: 'Analiz & Öngörüler', category: 'Stoklar', icon: 'analytics', tab: 'stok_analiz', keywords: 'analiz abc xyz öngörü eoq' },
  { id: 'stok_sihirbaz', label: 'Toplu Stok Sihirbazı', category: 'Sihirbaz', icon: 'auto_awesome', tab: 'stok_sihirbazi', keywords: 'toplu stok güncelleme csv sihirbaz' },
  { id: 'cariler', label: 'Cari Listesi', category: 'Cariler', icon: 'groups', tab: 'cariler', keywords: 'cari tedarikçi firma rehber' },
  { id: 'cari_hareket', label: 'Cari Hareketleri', category: 'Cariler', icon: 'receipt_long', tab: 'cari_hareketleri', keywords: 'cari hareket fatura ödeme tahsilat' },
  { id: 'cari_bakiye', label: 'Bakiye & Döküm', category: 'Cariler', icon: 'account_balance_wallet', tab: 'cari_bakiye', keywords: 'bakiye borç alacak vade' },
  { id: 'cari_analiz', label: 'Cari Analiz & Risk', category: 'Cariler', icon: 'shield', tab: 'cari_analiz', keywords: 'otif performans risk bağımlılık' },
  { id: 'mutabakat', label: 'Mutabakat & Ekstre', category: 'Cariler', icon: 'fact_check', tab: 'mutabakat', keywords: 'mutabakat ekstre mektup' },
  { id: 'islerim_dash', label: 'İşlerim Dashboard', category: 'İşlerim', icon: 'dashboard', tab: 'islerim', subTab: 'dashboard', keywords: 'işlerim görev takvim' },
  { id: 'islerim_not', label: 'Notlar & Hatırlatıcılar', category: 'İşlerim', icon: 'schedule', tab: 'islerim', subTab: 'planlama', keywords: 'not defteri hatırlatıcı ajanda' },
  { id: 'islerim_sablon', label: 'Yazışma Şablonları', category: 'İşlerim', icon: 'description', tab: 'islerim', subTab: 'sablonlar', keywords: 'şablon eposta mektup' },
  { id: 'islerim_sevk', label: 'Sevkiyatlar', category: 'İşlerim', icon: 'local_shipping', tab: 'islerim', subTab: 'sevkiyatlar', keywords: 'sevkiyat lojistik nakliye' },
  { id: 'araclar', label: 'Araçlar Modülü', category: 'Araçlar', icon: 'construction', tab: 'araclar', subTab: 'dashboard', keywords: 'araçlar çevirmen metin yer imi' }
];

export const SHELL_TAB_META_MAP: Record<AppTab, ShellPageMeta> = {
  dashboard: { title: 'Kontrol İstasyonu', subtitle: 'Tedarik süreçleri, bütçe hacimleri ve riskli stok seviyeleri' },
  siparisler: { title: 'Sipariş Defteri', subtitle: 'Aktif tedarik sözleşmeleri ve mal kabul durumu' },
  completed_orders: { title: 'Tamamlanan Siparişler', subtitle: 'Teslimatı sonuçlandırılmış sipariş arşivi' },
  planlama: { title: 'Sipariş Planlama', subtitle: 'Projeksiyonlar, teklif karşılaştırmaları ve onay akışları' },
  talep_listesi: { title: 'Talepler', subtitle: 'Departman satın alma istekleri ve acil ihtiyaçlar' },
  stoklar: { title: 'Stok Defteri', subtitle: 'Ürün kartları, depo yerleşimleri ve hareket kayıtları' },
  stok_raporlari: { title: 'Stok Raporları', subtitle: 'Depo varlık değerleri ve tüketim raporları' },
  stok_analiz: { title: 'Analiz & Öngörüler', subtitle: 'ABC/XYZ, tüketim trendleri ve yeniden sipariş öngörüleri' },
  stok_sihirbazi: { title: 'Toplu Stok Sihirbazı', subtitle: 'CSV ve metin listelerinden toplu stok eşleştirme' },
  cariler: { title: 'Cari Listesi', subtitle: 'Tedarikçi firma kartları, iletişim ve vergi sicili' },
  cari_hareketleri: { title: 'Cari Hareketleri', subtitle: 'Fatura, ödeme, tahsilat ve dekont hareket dökümü' },
  cari_bakiye: { title: 'Bakiye & Döküm', subtitle: 'Açık bakiyeler, vadesi geçen tutarlar ve risk durumu' },
  cari_analiz: { title: 'Cari Analiz & Risk', subtitle: 'Tedarikçi OTIF performansı ve bağımlılık analizi' },
  mutabakat: { title: 'Mutabakat & Ekstre', subtitle: 'Hesap ekstreleri ve resmi mutabakat mektupları' },
  fason: { title: 'Fason İşler', subtitle: 'Atölye üretimi, teslim alma ve fason cari takibi' },
  mal_kabul: { title: 'Mal Kabul İstasyonu', subtitle: 'Siparişli ve serbest mal kabul depo girişleri' },
  araclar: { title: 'Araçlar Modülü', subtitle: 'Metin düzenleyici, çevirmen ve yer imleri' },
  islerim: { title: 'İşlerim', subtitle: 'Görevler, notlar, şablonlar ve sevkiyat takibi' },
  ai_asistan: { title: 'AI İş Zekası Asistanı', subtitle: 'Operasyonel karar destek ve yerel BI sohbet alanı' },
  ai_kategorizasyon: { title: 'AI Kategorizasyon Merkezi', subtitle: 'Semantik ürün anlama, aile keşfi, bilgi grafiği ve yönetişimli kategori evrimi' },
  aisrp_scanner: { title: 'AISRP Akıllı Stok Tarayıcı', subtitle: 'Barkod, QR, GS1, Etiket OCR, Bilgi Grafiği ve Semantik Stok Tanıma Merkezi' }
};
