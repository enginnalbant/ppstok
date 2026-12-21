import type { CollectionName, InventoryCollectionName } from './firestore-helpers';
import type { CollectionQuerySpec } from './firestore-pagination.utils';

export type CollectionGroupId = 'core' | 'inventory_ops' | 'purchasing' | 'fason' | 'mutabakat' | 'workspace';

export const CORE_COLLECTIONS: readonly CollectionName[] = [
  'cariler',
  'siparisler',
  'stoklar',
  'talepler',
  'cariHareketleri',
  'reminders'
];

export const GROUP_COLLECTIONS: Record<CollectionGroupId, readonly CollectionName[]> = {
  core: CORE_COLLECTIONS,
  inventory_ops: ['stokHareketleri', 'stokSayimRaporlar'],
  purchasing: ['plannedOrders'],
  fason: ['fasonIsler', 'cariFasonFiyatlar'],
  mutabakat: ['mutabakatlar'],
  workspace: ['notebooks', 'notes', 'todos', 'events', 'bookmarks', 'jobShipments', 'sablonlar']
};

export const COLLECTION_QUERY_SPECS: Record<CollectionName, CollectionQuerySpec> = {
  cariler: { pageSize: 200, direction: 'asc' },
  siparisler: { orderByField: 'date', direction: 'desc', pageSize: 100 },
  stoklar: { pageSize: 300, direction: 'asc' },
  plannedOrders: { orderByField: 'plannedDate', direction: 'desc', pageSize: 100 },
  talepler: { orderByField: 'date', direction: 'desc', pageSize: 100 },
  cariHareketleri: { orderByField: 'date', direction: 'desc', pageSize: 100 },
  fasonIsler: { orderByField: 'sentDate', direction: 'desc', pageSize: 100 },
  mutabakatlar: { orderByField: 'updateDate', direction: 'desc', pageSize: 100 },
  stokHareketleri: { orderByField: 'date', direction: 'desc', pageSize: 100 },
  stokSayimRaporlar: { orderByField: 'date', direction: 'desc', pageSize: 50 },
  cariFasonFiyatlar: { pageSize: 150, direction: 'asc' },
  jobShipments: { orderByField: 'createdAt', direction: 'desc', pageSize: 100 },
  sablonlar: { pageSize: 100, direction: 'asc' },
  notebooks: { pageSize: 50, direction: 'asc' },
  notes: { pageSize: 100, direction: 'desc' },
  todos: { pageSize: 100, direction: 'desc' },
  events: { pageSize: 100, direction: 'desc' },
  reminders: { pageSize: 100, direction: 'desc' },
  bookmarks: { pageSize: 100, direction: 'asc' }
};

export const INVENTORY_QUERY_SPECS: Record<InventoryCollectionName, CollectionQuerySpec> = {
  partCategories: { pageSize: 100, direction: 'asc' },
  warehouses: { pageSize: 50, direction: 'asc' },
  stockLocations: { pageSize: 150, direction: 'asc' },
  stockItems: { orderByField: 'updatedAt', direction: 'desc', pageSize: 150 },
  supplierParts: { pageSize: 150, direction: 'asc' },
  purchaseQuotations: { pageSize: 100, direction: 'desc' },
  inventoryLedger: { orderByField: 'timestamp', direction: 'desc', pageSize: 80 },
  inventoryEvents: { orderByField: 'timestamp', direction: 'desc', pageSize: 80 },
  inventorySettings: { pageSize: 10, direction: 'asc' },
  stockReceipts: { orderByField: 'createdAt', direction: 'desc', pageSize: 50 },
  inventoryCounters: { pageSize: 20, direction: 'asc' }
};

export const SCOPED_INVENTORY_COLLECTIONS: ReadonlySet<InventoryCollectionName> = new Set([
  'stockItems',
  'inventoryLedger',
  'inventoryEvents',
  'stockReceipts'
]);

export function resolveGroupsForTab(tab: string): {
  dbGroups: CollectionGroupId[];
  needsInventoryEngine: boolean;
} {
  switch (tab) {
    case 'stoklar':
    case 'stok_raporlari':
    case 'stok_analiz':
    case 'stok_sihirbazi':
    case 'aisrp_scanner':
    case 'ai_kategorizasyon':
      return { dbGroups: ['inventory_ops', 'purchasing'], needsInventoryEngine: true };
    case 'planlama':
    case 'talep_listesi':
      return { dbGroups: ['purchasing', 'inventory_ops'], needsInventoryEngine: false };
    case 'fason':
      return { dbGroups: ['fason', 'inventory_ops'], needsInventoryEngine: false };
    case 'mal_kabul':
      return { dbGroups: ['fason', 'inventory_ops'], needsInventoryEngine: true };
    case 'cariler':
    case 'cari_hareketleri':
    case 'cari_bakiye':
    case 'cari_analiz':
    case 'mutabakat':
      return { dbGroups: ['fason', 'mutabakat'], needsInventoryEngine: false };
    case 'islerim':
    case 'araclar':
      return { dbGroups: ['workspace'], needsInventoryEngine: false };
    case 'ai_asistan':
      return { dbGroups: ['inventory_ops', 'purchasing', 'fason', 'mutabakat'], needsInventoryEngine: true };
    default:
      return { dbGroups: ['core'], needsInventoryEngine: false };
  }
}
