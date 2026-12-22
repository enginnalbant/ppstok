import {
  evaluateAccess,
  type AccessContext,
  type AppPermissionAction
} from '../../../core/domain/access-control.utils';
import type { AppTab } from '../../../core/state/app-ui.service';
import type {
  AppAccessResolution,
  AppCatalogValidationReport,
  AppCategory,
  AppDefinition,
  AppInstancePolicy,
  AppMemoryPolicy,
  AppPresentation
} from './workspace-app-catalog.types';

export type {
  AppAccessResolution,
  AppCatalogValidationReport,
  AppCategory,
  AppDefinition,
  AppInstancePolicy,
  AppMemoryPolicy,
  AppPresentation
};

interface AppSpecSeed {
  id: string;
  tab?: AppTab;
  label: string;
  aliases: readonly string[];
  primaryTask: string;
  icon: string;
  route: string;
  category: AppCategory;
  componentName: string;
  action?: AppPermissionAction;
  preferred?: AppPresentation;
  allowed?: readonly AppPresentation[];
  policy?: AppInstancePolicy;
  memory?: AppMemoryPolicy;
  shortcut?: string;
  pinned?: boolean;
}

const def = (s: AppSpecSeed): AppDefinition => ({
  id: `ppstok.${s.id}`,
  tab: s.tab,
  label: s.label,
  aliases: s.aliases,
  primaryTask: s.primaryTask,
  icon: s.icon,
  route: s.route,
  category: s.category,
  loader: async () => ({ appId: `ppstok.${s.id}`, componentName: s.componentName, tab: s.tab }),
  minSize: { width: 420, height: 340 },
  defaultSize: { width: 980, height: 680 },
  preferredPresentation: s.preferred ?? 'window',
  allowedPresentations: s.allowed ?? ['window', 'full-page'],
  instancePolicy: s.policy ?? 'singleton-focus',
  memoryPolicy: s.memory ?? 'retain-on-minimize',
  shortcut: s.shortcut,
  permission: {
    requiredAction: s.action ?? 'read',
    enforcedByServer: true,
    hideInDockIsNotAuthorization: true
  },
  pinnedByDefault: s.pinned ?? false
});

export const WORKSPACE_APP_CATALOG: readonly AppDefinition[] = [
  def({ id: 'dashboard', tab: 'dashboard', label: 'Kontrol İstasyonu', aliases: ['panel', 'özet', 'dashboard'], primaryTask: 'Operasyonel riskleri ve günlük akışı izle', icon: 'dashboard', route: '/app/dashboard', category: 'overview', componentName: 'DashboardComponent', shortcut: 'Alt+1', pinned: true }),
  def({ id: 'inventory', tab: 'stoklar', label: 'Stok Defteri', aliases: ['envanter', 'depo', 'ürün', 'hareket'], primaryTask: 'Ürün stoklarını, lokasyonları ve hareket defterini yönet', icon: 'inventory_2', route: '/app/stoklar', category: 'inventory', componentName: 'InventoryComponent', policy: 'multi-instance', shortcut: 'Alt+2', pinned: true }),
  def({ id: 'stock-wizard', tab: 'stok_sihirbazi', label: 'Toplu Stok Sihirbazı', aliases: ['csv', 'toplu', 'import', 'hareket'], primaryTask: 'CSV ve metin listelerinden toplu stok hareketi işle', icon: 'sync', route: '/app/stok-sihirbazi', category: 'inventory', componentName: 'StockWizardComponent', action: 'write_stock', pinned: true }),
  def({ id: 'receiving', tab: 'mal_kabul', label: 'Mal Kabul İstasyonu', aliases: ['teslim', 'giriş', 'irsaliye', 'receiving'], primaryTask: 'Siparişli, fason veya serbest mal kabul fişi oluştur', icon: 'inventory', route: '/app/mal-kabul', category: 'inventory', componentName: 'MalKabulComponent', action: 'write_stock', shortcut: 'Alt+3', pinned: true }),
  def({ id: 'ai-assistant', tab: 'ai_asistan', label: 'AI İş Zekası Asistanı', aliases: ['ai', 'asistan', 'rag', 'sohbet'], primaryTask: 'Kanıtlı BI analizi, belge arama ve onaylı aksiyon önerisi', icon: 'auto_awesome', route: '/app/ai-asistan', category: 'ai', componentName: 'AiAssistantComponent', preferred: 'panel', allowed: ['panel', 'window', 'sheet', 'full-page'], shortcut: 'Alt+A', pinned: true }),
  def({ id: 'orders', tab: 'siparisler', label: 'Sipariş Defteri', aliases: ['sipariş', 'orders', 'tedarik'], primaryTask: 'Aktif satın alma siparişlerini ve teslim durumunu yönet', icon: 'shopping_cart', route: '/app/siparisler', category: 'procurement', componentName: 'OrdersComponent', shortcut: 'Alt+4', pinned: true }),
  def({ id: 'completed-orders', tab: 'completed_orders', label: 'Tamamlanan Siparişler', aliases: ['arşiv', 'kapalı sipariş'], primaryTask: 'Sonuçlanmış sipariş geçmişini incele', icon: 'task_alt', route: '/app/tamamlanan-siparisler', category: 'procurement', componentName: 'CompletedOrdersComponent' }),
  def({ id: 'planning', tab: 'planlama', label: 'Sipariş Planlama', aliases: ['planlama', 'projeksiyon', 'teklif'], primaryTask: 'Tedarik projeksiyonları ve teklif karşılaştırması yap', icon: 'event_note', route: '/app/planlama', category: 'procurement', componentName: 'PlanningComponent', action: 'approve_order' }),
  def({ id: 'requisitions', tab: 'talep_listesi', label: 'Talepler', aliases: ['talep', 'satınalma', 'istek'], primaryTask: 'Departman satın alma taleplerini topla ve onayla', icon: 'ballot', route: '/app/talepler', category: 'procurement', componentName: 'RequisitionsComponent' }),
  def({ id: 'cari', tab: 'cariler', label: 'Cari Listesi', aliases: ['tedarikçi', 'firma', 'cari'], primaryTask: 'Tedarikçi ve cari hesap kartlarını yönet', icon: 'groups', route: '/app/cariler', category: 'finance', componentName: 'CariListComponent', pinned: true }),
  def({ id: 'cari-movements', tab: 'cari_hareketleri', label: 'Cari Hareketleri', aliases: ['fatura', 'ödeme', 'tahsilat'], primaryTask: 'Fatura, ödeme ve dekont hareketlerini izle', icon: 'receipt_long', route: '/app/cari-hareketleri', category: 'finance', componentName: 'CariMovementsComponent' }),
  def({ id: 'cari-balances', tab: 'cari_bakiye', label: 'Bakiye & Döküm', aliases: ['bakiye', 'borç', 'alacak', 'vade'], primaryTask: 'Açık bakiyeleri ve vadesi geçen tutarları takip et', icon: 'account_balance_wallet', route: '/app/cari-bakiye', category: 'finance', componentName: 'CariBalancesComponent' }),
  def({ id: 'cari-analytics', tab: 'cari_analiz', label: 'Cari Analiz & Risk', aliases: ['otif', 'risk', 'performans'], primaryTask: 'Tedarikçi OTIF performans ve bağımlılık riskini değerlendir', icon: 'shield', route: '/app/cari-analiz', category: 'finance', componentName: 'CariAnalyticsComponent' }),
  def({ id: 'reconciliation', tab: 'mutabakat', label: 'Mutabakat & Ekstre', aliases: ['mutabakat', 'ekstre', 'mektup'], primaryTask: 'Resmi mutabakat mektupları ve ekstreleri doğrula', icon: 'fact_check', route: '/app/mutabakat', category: 'finance', componentName: 'MutabakatComponent', action: 'export_data' }),
  def({ id: 'subcontracting', tab: 'fason', label: 'Fason İşler', aliases: ['fason', 'atölye', 'üretim'], primaryTask: 'Atölye fason iş emirleri ve teslimatlarını yönet', icon: 'precision_manufacturing', route: '/app/fason', category: 'operations', componentName: 'FasonComponent' }),
  def({ id: 'stock-reports', tab: 'stok_raporlari', label: 'Stok Raporları', aliases: ['rapor', 'değerleme', 'tüketim'], primaryTask: 'Depo varlık değerleme ve tüketim raporlarını üret', icon: 'assessment', route: '/app/stok-raporlari', category: 'inventory', componentName: 'StockReportsComponent', action: 'export_data' }),
  def({ id: 'stock-analytics', tab: 'stok_analiz', label: 'Analiz & Öngörüler', aliases: ['abc', 'xyz', 'eoq', 'öngörü'], primaryTask: 'ABC/XYZ sınıflandırma ve yeniden sipariş öngörülerini incele', icon: 'analytics', route: '/app/stok-analiz', category: 'inventory', componentName: 'StockAnalyticsComponent' }),
  def({ id: 'tools', tab: 'araclar', label: 'Araçlar Modülü', aliases: ['araçlar', 'çevirmen', 'metin'], primaryTask: 'Yardımcı metin, çeviri ve yer imi araçlarını kullan', icon: 'construction', route: '/app/araclar', category: 'operations', componentName: 'ToolsComponent', memory: 'suspend-on-minimize' }),
  def({ id: 'workspace-tasks', tab: 'islerim', label: 'İşlerim', aliases: ['görev', 'notlar', 'sevkiyat', 'ajanda'], primaryTask: 'Kişisel görev, hatırlatıcı ve sevkiyat takibini yürüt', icon: 'schedule', route: '/app/islerim', category: 'operations', componentName: 'IslerimComponent' }),
  def({ id: 'product-intelligence', tab: 'ai_kategorizasyon', label: 'AI Kategorizasyon Merkezi', aliases: ['taksonomi', 'aile keşfi', 'bilgi grafiği'], primaryTask: 'Semantik ürün sınıflandırma ve taksonomi evrimini yönet', icon: 'category', route: '/app/ai-kategorizasyon', category: 'ai', componentName: 'ProductIntelligenceComponent' }),
  def({ id: 'aisrp-scanner', tab: 'aisrp_scanner', label: 'AISRP Akıllı Stok Tarayıcı', aliases: ['barkod', 'qr', 'gs1', 'ocr', 'kamera'], primaryTask: 'Kamera, barkod/QR ve OCR ile stok kartı tanımla', icon: 'qr_code_scanner', route: '/app/aisrp-scanner', category: 'ai', componentName: 'AisrpScannerComponent', allowed: ['window', 'sheet', 'full-page'] }),
  def({ id: 'activity-center', label: 'Aktivite Merkezi', aliases: ['bildirim', 'uyarı', 'outbox', 'activity'], primaryTask: 'Kritik stok uyarıları, onay kuyruğu ve senkronizasyon durumunu izle', icon: 'notifications', route: '/app/activity-center', category: 'system', componentName: 'ActivityCenterComponent', preferred: 'panel', allowed: ['panel', 'sheet', 'window'], shortcut: 'Alt+N' }),
  def({ id: 'appearance-studio', label: 'Görünüm Stüdyosu', aliases: ['tema', 'cam', 'yoğunluk', 'appearance', 'studio'], primaryTask: 'Tema, yoğunluk, cam materyali ve çalışma alanı tercihlerini önizle', icon: 'tune', route: '/app/appearance-studio', category: 'system', componentName: 'AppearanceStudioComponent', preferred: 'window', allowed: ['window', 'sheet'], shortcut: 'Alt+,' })
];

export function validateAppCatalog(catalog: readonly AppDefinition[]): AppCatalogValidationReport {
  const errors: string[] = [];
  const ids = new Set<string>();
  const routes = new Set<string>();
  for (const app of catalog) {
    if (!app.id || ids.has(app.id)) errors.push(`Duplicate or empty app ID: ${app.id}`);
    ids.add(app.id);
    if (!app.route.startsWith('/app/') || routes.has(app.route)) errors.push(`Invalid or duplicate route: ${app.route}`);
    routes.add(app.route);
    if (!app.icon) errors.push(`Missing icon for ${app.id}`);
    if (!app.primaryTask) errors.push(`Missing primaryTask for ${app.id}`);
    if (typeof app.loader !== 'function') errors.push(`Missing lazy loader for ${app.id}`);
    if (app.minSize.width > app.defaultSize.width || app.minSize.height > app.defaultSize.height) {
      errors.push(`Invalid min/default size for ${app.id}`);
    }
  }
  return { valid: errors.length === 0, totalApps: catalog.length, errors };
}

export function resolveAppByDeepLink(pathOrHash: string): AppDefinition | null {
  const cleaned = pathOrHash.trim().replace(/^#/, '').split(/[?#]/)[0].replace(/\/+$/, '');
  return WORKSPACE_APP_CATALOG.find(app => app.route === cleaned) ?? null;
}

export function resolveAppPresentation(app: AppDefinition, viewportWidth: number): AppPresentation {
  if (viewportWidth < 768) {
    if (app.allowedPresentations.includes('sheet') && app.preferredPresentation === 'panel') return 'sheet';
    if (app.allowedPresentations.includes('full-page')) return 'full-page';
    if (app.allowedPresentations.includes('sheet')) return 'sheet';
  }
  return app.preferredPresentation;
}

export function resolveAppAccessState(app: AppDefinition, ctx: AccessContext): AppAccessResolution {
  const decision = evaluateAccess(ctx, app.permission.requiredAction);
  return decision.allowed
    ? { allowed: true, state: 'ready' }
    : { allowed: false, state: 'permission-denied', reason: decision.reason };
}

export function searchAppCatalog(
  query: string,
  recentIds: readonly string[],
  favoriteIds: readonly string[]
): readonly AppDefinition[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) {
    const rank = (id: string) =>
      favoriteIds.includes(id) ? 0 : recentIds.includes(id) ? 1 : 2;
    return [...WORKSPACE_APP_CATALOG].sort((a, b) => rank(a.id) - rank(b.id));
  }
  return WORKSPACE_APP_CATALOG.filter(
    app =>
      app.label.toLocaleLowerCase('tr-TR').includes(q) ||
      app.primaryTask.toLocaleLowerCase('tr-TR').includes(q) ||
      app.aliases.some(alias => alias.toLocaleLowerCase('tr-TR').includes(q))
  );
}
