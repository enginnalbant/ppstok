import type {
  DashboardWidgetConfig,
  InventorySettings,
  PartCategory,
  StockLocation,
  Warehouse
} from '../../../models';

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'overview_kpis', title: 'Envanter Özeti (KPI)', visible: true, order: 1, span: 'full' },
  { id: 'intelligence_alerts', title: 'Kural Tabanlı Akıllı Uyarılar', visible: true, order: 2, span: 'full' },
  { id: 'stock_health', title: 'Stok Sağlık Dağılımı', visible: true, order: 3, span: 'half' },
  { id: 'warehouse_overview', title: 'Depo Kapasite & Doluluk', visible: true, order: 4, span: 'half' },
  { id: 'critical_stock', title: 'Kritik Stoklar & Acil Aksiyon', visible: true, order: 5, span: 'half' },
  { id: 'recent_activities', title: 'Canlı Olay Akışı', visible: true, order: 6, span: 'half' },
  { id: 'purchase_requirements', title: 'Satın Alma Gereksinimleri', visible: true, order: 7, span: 'half' },
  { id: 'incoming_orders', title: 'Beklenen Teslimatlar', visible: true, order: 8, span: 'half' },
  { id: 'movement_timeline', title: 'Stok Hareket Zaman Çizelgesi', visible: true, order: 9, span: 'half' },
  { id: 'supplier_overview', title: 'Tedarikçi Performans Özeti', visible: true, order: 10, span: 'half' }
];

export const DEFAULT_INVENTORY_SETTINGS: InventorySettings = {
  id: 'default',
  allowNegativeStock: false,
  allowBulkStockDelete: true,
  defaultSafetyStock: 10,
  lowStockWarningRatio: 1.25,
  warehouseCapacityWarningPct: 85,
  barcodePrefix: 'INV-',
  defaultActor: 'Envanter Yöneticisi',
  duplicateWindowMs: 1500,
  duplicatePolicy: 'ignore',
  dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS
};

export const STARTER_WAREHOUSES: Warehouse[] = [
  {
    id: 'wh_merkez',
    code: 'WH-01',
    name: 'Merkez Ana Depo',
    address: 'Ana Üretim Tesisi — Kat 1',
    manager: 'Depo Sorumlusu',
    totalCapacity: 5000,
    active: true,
    notes: 'Birincil hammadde ve mamul deposu'
  },
  {
    id: 'wh_uretim',
    code: 'WH-02',
    name: 'Üretim Ara Deposu',
    address: 'Montaj Hattı Yanı',
    manager: 'Üretim Şefi',
    totalCapacity: 1500,
    active: true,
    notes: 'Hızlı tüketim ve hat kenarı tampon stokları'
  }
];

export const STARTER_LOCATIONS: StockLocation[] = [
  {
    id: 'loc_wh1_a',
    warehouseId: 'wh_merkez',
    parentId: null,
    code: 'A-BOLGE',
    name: 'A Bölgesi (Hammadde)',
    pathString: 'WH-01 / A Bölgesi (Hammadde)',
    locationType: 'zone',
    capacity: 3000,
    barcode: 'INV-SL-A-BOLGE',
    structural: true
  },
  {
    id: 'loc_wh1_a1',
    warehouseId: 'wh_merkez',
    parentId: 'loc_wh1_a',
    code: 'A1-RAF',
    name: 'A1 Ana Raf',
    pathString: 'WH-01 / A Bölgesi (Hammadde) / A1 Ana Raf',
    locationType: 'rack',
    capacity: 1500,
    barcode: 'INV-SL-A1-RAF'
  },
  {
    id: 'loc_wh1_b1',
    warehouseId: 'wh_merkez',
    parentId: null,
    code: 'B1-KABUL',
    name: 'Mal Kabul Alanı',
    pathString: 'WH-01 / Mal Kabul Alanı',
    locationType: 'staging',
    capacity: 2000,
    barcode: 'INV-SL-B1-KABUL'
  },
  {
    id: 'loc_wh2_h1',
    warehouseId: 'wh_uretim',
    parentId: null,
    code: 'HAT-01',
    name: 'Montaj Hattı Rafı',
    pathString: 'WH-02 / Montaj Hattı Rafı',
    locationType: 'shelf',
    capacity: 1500,
    barcode: 'INV-SL-HAT-01'
  }
];

export const STARTER_CATEGORIES: PartCategory[] = [
  { id: 'cat_hammadde', name: 'Hammadde', parentId: null, pathString: 'Hammadde', description: 'Üretim temel hammaddeleri' },
  { id: 'cat_baglanti', name: 'Bağlantı Elemanları', parentId: 'cat_hammadde', pathString: 'Hammadde / Bağlantı Elemanları' },
  { id: 'cat_elektrik', name: 'Elektrik & Elektronik', parentId: null, pathString: 'Elektrik & Elektronik' },
  { id: 'cat_ambalaj', name: 'Ambalaj & Sarf', parentId: null, pathString: 'Ambalaj & Sarf' }
];
