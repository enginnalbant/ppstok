export type ShortcutGroupId = 'all' | 'stok' | 'satinalma' | 'islerim' | 'analiz';

export type ShortcutActionId =
  | 'bulk_count' | 'bulk_stock_wizard' | 'quick_stock_in' | 'quick_stock_out' | 'stock_ledger'
  | 'planning_wizard' | 'requisition_wizard' | 'auto_reorder' | 'quick_order' | 'orders_ledger'
  | 'shipment_wizard' | 'islerim_dashboard' | 'logistics_planning' | 'templates' | 'mutabakat'
  | 'new_fason' | 'mal_kabul' | 'cari_analiz' | 'bulk_import' | 'local_db';

export interface DashboardShortcutItem {
  id: ShortcutActionId;
  group: Exclude<ShortcutGroupId, 'all'>;
  title: string;
  subtitle: string;
  icon: string;
  badgeClass: string;
  tag: string;
  metricKey?: 'critical' | 'reqs' | 'overdueShip' | 'pendingFason' | 'pendingOrders';
}

export const SHORTCUT_GROUP_TABS: { id: ShortcutGroupId; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'stok', label: 'Stok Sihirbazları' },
  { id: 'satinalma', label: 'Satınalma & Planlama' },
  { id: 'islerim', label: 'İşlerim & Sevkiyat' },
  { id: 'analiz', label: 'Departman & Analiz' }
];

const sc = (
  id: ShortcutActionId,
  group: Exclude<ShortcutGroupId, 'all'>,
  title: string,
  subtitle: string,
  icon: string,
  badgeClass: string,
  tag: string,
  metricKey?: DashboardShortcutItem['metricKey']
): DashboardShortcutItem => ({ id, group, title, subtitle, icon, badgeClass, tag, metricKey });

export const DASHBOARD_SHORTCUTS: DashboardShortcutItem[] = [
  sc('bulk_count', 'stok', 'Günlük Sayım Sihirbazı', 'Hızlı toplu stok sayımı ve raporlama', 'assignment_late', 'bg-sky-50 text-sky-600 border-sky-200/70', 'Sık Kullanılan'),
  sc('planning_wizard', 'satinalma', 'Sipariş Planlama Sihirbazı', 'Hammadde ihtiyaçlarını siparişle', 'event_note', 'bg-indigo-50 text-indigo-600 border-indigo-200/70', 'Öneri', 'critical'),
  sc('shipment_wizard', 'islerim', 'Sevkiyat Giriş Sihirbazı', 'CSV/Excel otomatik aktarımı ve takip', 'local_shipping', 'bg-emerald-50 text-emerald-600 border-emerald-200/70', 'Gelen', 'overdueShip'),
  sc('new_fason', 'analiz', 'Fason İş Başlatma', 'Atölyeye yeni yarı mamul gönderme', 'precision_manufacturing', 'bg-violet-50 text-violet-600 border-violet-200/70', 'Atölye', 'pendingFason'),
  sc('bulk_stock_wizard', 'stok', 'Toplu Stok Sihirbazı', 'CSV ile eşleme ve kod güncelleme', 'auto_awesome', 'bg-cyan-50 text-cyan-600 border-cyan-200/70', 'Hızlı'),
  sc('requisition_wizard', 'satinalma', 'Talep Planlama Sihirbazı', 'Gelen talepleri toplu siparişe dönüştür', 'ballot', 'bg-rose-50 text-rose-600 border-rose-200/70', 'Bekleyen', 'reqs'),
  sc('islerim_dashboard', 'islerim', 'İşlerim Gösterge Paneli', 'Yapılacaklar, takvim ve günlük görevler', 'dashboard', 'bg-rose-50 text-rose-500 border-rose-200/70', 'Görevler'),
  sc('mal_kabul', 'analiz', 'Mal Kabul İstasyonu', 'Sevkiyat teslim alma ve kalite kontrol', 'inventory', 'bg-amber-50 text-amber-600 border-amber-200/70', 'Kalite'),
  sc('quick_stock_in', 'stok', 'Hızlı Stok Girişi', 'Depoya anlık giriş faturası / makbuzu', 'add_circle', 'bg-emerald-50 text-emerald-600 border-emerald-200/70', 'Anlık'),
  sc('auto_reorder', 'satinalma', 'Otomatik Reorder Sihirbazı', 'Eksik stokları analiz et, sipariş aç', 'flash_on', 'bg-teal-50 text-teal-600 border-teal-200/70', 'Otomatik'),
  sc('logistics_planning', 'islerim', 'Lojistik Planlama', 'Gelecek dönem planlama ve bütçeler', 'event', 'bg-sky-50 text-sky-600 border-sky-200/70', 'Projeksiyon'),
  sc('cari_analiz', 'analiz', 'Cari & OTIF Analizi', 'Tedarikçi performans analiz ekranı', 'analytics', 'bg-indigo-50 text-indigo-600 border-indigo-200/70', 'Performans'),
  sc('quick_stock_out', 'stok', 'Hızlı Stok Çıkışı', 'Fire, hurda veya üretim çıkış sevki', 'remove_circle', 'bg-rose-50 text-rose-600 border-rose-200/70', 'Sarf'),
  sc('quick_order', 'satinalma', 'Hızlı Manuel Sipariş', 'Doğrudan yeni tedarikçi siparişi ekle', 'add_shopping_cart', 'bg-amber-50 text-amber-600 border-amber-200/70', 'Doğrudan'),
  sc('mutabakat', 'islerim', 'Cari Mutabakat Sistemi', 'Dönem mutabakat kayıtları ve onayları', 'fact_check', 'bg-purple-50 text-purple-600 border-purple-200/70', 'Mutabakat'),
  sc('bulk_import', 'analiz', 'Toplu İçe Aktarım', 'Stok veya cari kartları içe aktarma', 'cloud_upload', 'bg-emerald-50 text-emerald-600 border-emerald-200/70', 'Excel/CSV'),
  sc('stock_ledger', 'stok', 'Stok Kart Defteri', 'Mevcut envanter listesi ve raporlar', 'inventory_2', 'bg-slate-100 text-slate-700 border-slate-200', 'Defter'),
  sc('orders_ledger', 'satinalma', 'Sipariş Takip Defteri', 'Aktif sipariş sözleşmeleri ve tedarik', 'playlist_play', 'bg-blue-50 text-blue-600 border-blue-200/70', 'Aktif', 'pendingOrders'),
  sc('templates', 'islerim', 'Hazır Yazışma Şablonları', 'E-posta, mektup ve onay şablonları', 'assignment', 'bg-zinc-100 text-zinc-700 border-zinc-200', 'Şablon'),
  sc('local_db', 'analiz', 'LocalDB Yönetim Paneli', 'Entegrasyon ve veri bakımı', 'storage', 'bg-amber-50 text-amber-700 border-amber-200/70', 'Veri')
];
