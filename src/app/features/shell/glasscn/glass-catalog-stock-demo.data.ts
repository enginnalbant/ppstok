import type { GlassDataColumn } from './glass-data-grid.component';

export interface DemoStockRow extends Record<string, unknown> {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly category: string;
  readonly qty: number;
  readonly minQty: number;
  readonly unit: string;
  readonly warehouse: string;
}

export const DEMO_STOCK_ROWS: readonly DemoStockRow[] = [
  { id: 's1', sku: 'PP-304-001', name: 'AISI 304 Paslanmaz Boru Ø42', category: 'Metal', qty: 142, minQty: 40, unit: 'mt', warehouse: 'Ana Depo A-01' },
  { id: 's2', sku: 'PP-VAL-018', name: 'Pnömatik Küresel Vana 1"', category: 'Vana', qty: 8, minQty: 15, unit: 'adet', warehouse: 'Ana Depo B-04' },
  { id: 's3', sku: 'PP-CNT-092', name: 'EPDM Flanş Contası DN50', category: 'Sızdırmazlık', qty: 65, minQty: 25, unit: 'adet', warehouse: 'Yedek Parça C-02' },
  { id: 's4', sku: 'PP-MTR-007', name: 'Redüktörlü Motor 2.2 kW', category: 'Elektrik', qty: 3, minQty: 5, unit: 'adet', warehouse: 'Atölye D-01' },
  { id: 's5', sku: 'PP-FLG-114', name: 'Paslanmaz Kaynak Boyunlu Flanş', category: 'Metal', qty: 94, minQty: 30, unit: 'adet', warehouse: 'Ana Depo A-03' }
];

export const DEMO_STOCK_COLUMNS: readonly GlassDataColumn<DemoStockRow>[] = [
  { key: 'sku', label: 'SKU' },
  { key: 'name', label: 'Ürün Adı' },
  { key: 'category', label: 'Kategori' },
  { key: 'qty', label: 'Miktar', numeric: true },
  { key: 'minQty', label: 'Emniyet', numeric: true },
  { key: 'warehouse', label: 'Lokasyon' }
];

export const DEMO_STOCK_CATEGORIES = [
  { value: 'all', label: 'Tüm Kategoriler' },
  { value: 'Metal', label: 'Metal' },
  { value: 'Vana', label: 'Vana' },
  { value: 'Sızdırmazlık', label: 'Sızdırmazlık' },
  { value: 'Elektrik', label: 'Elektrik' }
] as const;

export const DEMO_STOCK_BREADCRUMBS = [
  { id: 'home', label: 'PPSTOK' },
  { id: 'catalog', label: 'Glasscn Katalog' },
  { id: 'stock', label: 'Stok Ekranı Demosu' }
] as const;
