import type { AppTab } from '../../../core/state/app-ui.service';

export type ShellRuntimeMode = 'legacy' | 'workspace';
export type MigrationWave = 'W5-P1' | 'W5-P2' | 'W5-P3';

export const SHELL_MODE_STORAGE_KEY = 'ppstok.workspace.shellMode.v1';

export interface RouteMigrationEntry {
  readonly tab: AppTab;
  readonly appId: string;
  readonly label: string;
  readonly owner: string;
  readonly wave: MigrationWave;
  readonly deepLinkPath: string;
  readonly rollbackTarget: 'legacy';
  readonly requiresAuth: boolean;
}

const entry = (
  tab: AppTab,
  appId: string,
  label: string,
  owner: string,
  wave: MigrationWave,
  slug: string
): RouteMigrationEntry => ({
  tab,
  appId: `ppstok.${appId}`,
  label,
  owner,
  wave,
  deepLinkPath: `/app/${slug}`,
  rollbackTarget: 'legacy',
  requiresAuth: true
});

export const FRONTEND_ROUTE_MIGRATION_REGISTRY: Readonly<Record<AppTab, RouteMigrationEntry>> = {
  dashboard: entry('dashboard', 'dashboard', 'Kontrol İstasyonu', 'platform-shell', 'W5-P1', 'dashboard'),
  stoklar: entry('stoklar', 'inventory', 'Stok Defteri', 'domain-inventory', 'W5-P1', 'stoklar'),
  stok_sihirbazi: entry('stok_sihirbazi', 'stock-wizard', 'Toplu Stok Sihirbazı', 'domain-inventory', 'W5-P1', 'stok-sihirbazi'),
  mal_kabul: entry('mal_kabul', 'receiving', 'Mal Kabul İstasyonu', 'domain-inventory', 'W5-P1', 'mal-kabul'),
  ai_asistan: entry('ai_asistan', 'ai-assistant', 'AI İş Zekası Asistanı', 'domain-ai', 'W5-P1', 'ai-asistan'),
  siparisler: entry('siparisler', 'orders', 'Sipariş Defteri', 'domain-orders', 'W5-P2', 'siparisler'),
  completed_orders: entry('completed_orders', 'completed-orders', 'Tamamlanan Siparişler', 'domain-orders', 'W5-P2', 'tamamlanan-siparisler'),
  planlama: entry('planlama', 'planning', 'Sipariş Planlama', 'domain-purchasing', 'W5-P2', 'planlama'),
  talep_listesi: entry('talep_listesi', 'requisitions', 'Talepler', 'domain-purchasing', 'W5-P2', 'talepler'),
  cariler: entry('cariler', 'cari', 'Cari Listesi', 'domain-cari', 'W5-P2', 'cariler'),
  cari_hareketleri: entry('cari_hareketleri', 'cari-movements', 'Cari Hareketleri', 'domain-cari', 'W5-P2', 'cari-hareketleri'),
  cari_bakiye: entry('cari_bakiye', 'cari-balances', 'Bakiye & Döküm', 'domain-cari', 'W5-P2', 'cari-bakiye'),
  cari_analiz: entry('cari_analiz', 'cari-analytics', 'Cari Analiz & Risk', 'domain-cari', 'W5-P2', 'cari-analiz'),
  mutabakat: entry('mutabakat', 'reconciliation', 'Mutabakat & Ekstre', 'domain-cari', 'W5-P2', 'mutabakat'),
  fason: entry('fason', 'subcontracting', 'Fason İşler', 'domain-fason', 'W5-P2', 'fason'),
  stok_raporlari: entry('stok_raporlari', 'stock-reports', 'Stok Raporları', 'domain-inventory', 'W5-P3', 'stok-raporlari'),
  stok_analiz: entry('stok_analiz', 'stock-analytics', 'Analiz & Öngörüler', 'domain-inventory', 'W5-P3', 'stok-analiz'),
  araclar: entry('araclar', 'tools', 'Araçlar Modülü', 'platform-tools', 'W5-P3', 'araclar'),
  islerim: entry('islerim', 'workspace-tasks', 'İşlerim', 'platform-tools', 'W5-P3', 'islerim'),
  ai_kategorizasyon: entry('ai_kategorizasyon', 'product-intelligence', 'AI Kategorizasyon Merkezi', 'domain-ai', 'W5-P3', 'ai-kategorizasyon'),
  aisrp_scanner: entry('aisrp_scanner', 'aisrp-scanner', 'AISRP Akıllı Stok Tarayıcı', 'domain-ai', 'W5-P3', 'aisrp-scanner')
};

const DEEP_LINK_INDEX = new Map<string, AppTab>(
  Object.values(FRONTEND_ROUTE_MIGRATION_REGISTRY).map(item => [item.deepLinkPath, item.tab])
);

export function resolveRouteMigrationEntry(tab: AppTab): RouteMigrationEntry {
  return FRONTEND_ROUTE_MIGRATION_REGISTRY[tab];
}

export function listRoutesByWave(wave: MigrationWave): readonly RouteMigrationEntry[] {
  return Object.values(FRONTEND_ROUTE_MIGRATION_REGISTRY).filter(item => item.wave === wave);
}

export function resolveTabFromDeepLink(pathOrHash: string): AppTab | null {
  const cleaned = pathOrHash.trim().replace(/^#/, '').split(/[?#]/)[0].replace(/\/+$/, '');
  return DEEP_LINK_INDEX.get(cleaned) ?? null;
}

export interface ShellModeResolutionInput {
  readonly querySearch?: string;
  readonly storedValue?: string | null;
  readonly defaultMode?: ShellRuntimeMode;
}

function parseShellMode(value: string | null | undefined): ShellRuntimeMode | null {
  if (value === 'legacy' || value === 'workspace') return value;
  return null;
}

export function resolveShellRuntimeMode(input: ShellModeResolutionInput): ShellRuntimeMode {
  if (input.querySearch) {
    const normalized = input.querySearch.startsWith('?') ? input.querySearch.slice(1) : input.querySearch;
    const params = new URLSearchParams(normalized);
    const fromQuery = parseShellMode(params.get('shell'));
    if (fromQuery) return fromQuery;
  }
  const fromStorage = parseShellMode(input.storedValue);
  if (fromStorage) return fromStorage;
  return input.defaultMode ?? 'legacy';
}
