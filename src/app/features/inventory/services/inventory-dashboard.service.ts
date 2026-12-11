import { Injectable, computed, inject, signal } from '@angular/core';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { DashboardWidgetConfig, DashboardWidgetId, IntelligenceInsight, InventorySubView } from '../../../models';
import { computeInventoryAnalyticsReport, type InventoryAnalyticsReport } from '../engines/analytics-engine.utils';
import { evaluateRuleBasedIntelligence, INVENTORY_EXTENSION_POINTS } from '../engines/intelligence-engine.utils';
import { mergeUnifiedLedger } from '../engines/ledger-engine.utils';
import { filterProductsUnified } from '../engines/product-engine.utils';
import { computeIncomingDeliveries, computePurchaseRequirements } from '../engines/purchasing-engine.utils';
import { computePartStockSummary, computeStockHealthDistribution, type PartStockSummary } from '../engines/stock-engine.utils';
import { computeProductMovementStatsMap } from '../engines/stock-receipt-feed.utils';
import { buildLocationTree, computeWarehouseUtilization, flattenLocationTree } from '../engines/warehouse-engine.utils';
import { buildProductInspectModel, type ProductInspectModel } from '../engines/inventory-view-helpers.utils';
import { InventoryEventBusService } from '../events/inventory-event-bus.service';
import { InventoryEngineService } from './inventory-engine.service';

@Injectable({ providedIn: 'root' })
export class InventoryDashboardService {
  readonly store = inject(AppStoreService);
  readonly engine = inject(InventoryEngineService);
  readonly eventBus = inject(InventoryEventBusService);

  readonly activeSubView = signal<InventorySubView>('overview');
  readonly unifiedSearchQuery = signal<string>('');
  readonly selectedCategoryFilter = signal<string>('all');
  readonly selectedStatusFilter = signal<string>('all');
  readonly selectedSupplierFilter = signal<string>('all');
  readonly includeArchived = signal<boolean>(false);
  readonly selectedWarehouseId = signal<string>('all');
  readonly reportRangeDays = signal<number>(30);
  readonly productsViewMode = signal<'table' | 'cards'>('table');
  readonly productSortBy = signal<'code' | 'name' | 'stock' | 'safety'>('name');
  readonly productSortDir = signal<'asc' | 'desc'>('asc');
  readonly inspectedPartId = signal<string | null>(null);
  readonly isWidgetCustomizerOpen = signal<boolean>(false);
  readonly lastRefreshedAt = signal<string>(new Date().toISOString());
  readonly isRefreshing = signal<boolean>(false);
  readonly extensionPoints = INVENTORY_EXTENSION_POINTS;

  readonly locationPathMap = computed<Map<string, string>>(() => new Map(this.engine.locations().map(l => [l.id, l.pathString])));
  readonly activeParts = computed(() => this.store.stokKartlari().filter(p => !p.archived));

  readonly partSummaries = computed<PartStockSummary[]>(() => {
    const items = this.store.invDb.stockItems();
    const orders = this.store.siparisler();
    const ratio = this.engine.settings().lowStockWarningRatio;
    return this.activeParts().map(p => computePartStockSummary(p, items, orders, ratio));
  });

  readonly partSummaryMap = computed(() => new Map(this.partSummaries().map(s => [s.partId, s])));
  readonly productMovementStatsMap = computed(() => computeProductMovementStatsMap(this.store.stokHareketleri()));
  readonly healthDistribution = computed(() => computeStockHealthDistribution(this.partSummaries()));
  readonly criticalSummaries = computed(() =>
    this.partSummaries().filter(s => s.health === 'out' || s.health === 'critical').sort((a, b) => a.available - b.available)
  );

  readonly filteredProducts = computed(() => {
    const base = filterProductsUnified(
      this.store.stokKartlari(),
      { query: this.unifiedSearchQuery(), category: this.selectedCategoryFilter(), supplierId: this.selectedSupplierFilter(), includeArchived: this.includeArchived() },
      this.store.invDb.supplierParts(), this.store.invDb.stockItems(), this.locationPathMap()
    );
    const stFilter = this.selectedStatusFilter();
    const sumMap = this.partSummaryMap();
    const filtered = stFilter === 'all' ? base : base.filter(p => sumMap.get(p.id)?.health === stFilter);
    const sortBy = this.productSortBy();
    const dir = this.productSortDir() === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'code') return a.productCode.localeCompare(b.productCode, 'tr') * dir;
      if (sortBy === 'stock') return ((a.initialQty || 0) - (b.initialQty || 0)) * dir;
      if (sortBy === 'safety') return ((a.safetyStock || 0) - (b.safetyStock || 0)) * dir;
      return a.productName.localeCompare(b.productName, 'tr') * dir;
    });
  });

  readonly effectiveStockItems = computed(() => {
    const existing = this.store.invDb.stockItems();
    const trackedIds = new Set(existing.map(i => i.partId));
    const whId = this.engine.warehouses()[0]?.id || 'wh_main';
    const locId = this.engine.locations().find(l => l.warehouseId === whId)?.id || 'loc_wh1_a1';
    const projected = this.activeParts()
      .filter(p => (p.initialQty || 0) > 0 && !trackedIds.has(p.id))
      .map(p => ({
        id: `legacy_${p.id}`, partId: p.id, productCode: p.productCode, productName: p.productName,
        warehouseId: whId, locationId: p.defaultLocationId || locId,
        quantity: p.initialQty || 0, reservedQty: 0, status: 'OK' as const, updatedAt: ''
      }));
    return projected.length > 0 ? [...existing, ...projected] : existing;
  });

  readonly warehouseUtilizations = computed(() =>
    computeWarehouseUtilization(this.engine.warehouses(), this.engine.locations(), this.effectiveStockItems(), this.activeParts(), this.engine.settings().warehouseCapacityWarningPct)
  );

  readonly selectedWarehouseTree = computed(() => {
    const whId = this.selectedWarehouseId();
    const targets = whId === 'all' ? this.engine.warehouses() : this.engine.warehouses().filter(w => w.id === whId);
    return targets.map(w => ({ warehouse: w, nodes: flattenLocationTree(buildLocationTree(w.id, this.engine.locations(), this.effectiveStockItems())) }));
  });

  readonly unifiedLedger = computed(() => mergeUnifiedLedger(this.store.invDb.inventoryLedger(), this.store.stokHareketleri()));
  readonly purchaseRequirements = computed(() => computePurchaseRequirements(this.activeParts(), this.store.invDb.stockItems(), this.store.siparisler()));
  readonly incomingDeliveries = computed(() => computeIncomingDeliveries(this.store.siparisler()));

  readonly analyticsReport = computed<InventoryAnalyticsReport>(() =>
    computeInventoryAnalyticsReport(
      this.store.stokKartlari(), this.effectiveStockItems(), this.engine.warehouses(), this.engine.locations(),
      this.unifiedLedger(), this.store.siparisler(), this.store.invDb.supplierParts(), this.reportRangeDays()
    )
  );

  readonly intelligenceInsights = computed<IntelligenceInsight[]>(() =>
    evaluateRuleBasedIntelligence({
      parts: this.store.stokKartlari(), stockItems: this.effectiveStockItems(), warehouses: this.engine.warehouses(),
      locations: this.engine.locations(), ledger: this.unifiedLedger(), orders: this.store.siparisler(),
      quotations: this.store.invDb.purchaseQuotations(), settings: this.engine.settings()
    })
  );

  readonly orderedWidgets = computed<DashboardWidgetConfig[]>(() => [...this.engine.settings().dashboardWidgets].sort((a, b) => a.order - b.order));
  readonly visibleWidgets = computed<DashboardWidgetConfig[]>(() => this.orderedWidgets().filter(w => w.visible));

  readonly kpiOverview = computed(() => {
    const report = this.analyticsReport();
    const whs = this.warehouseUtilizations();
    const avgWhUtil = whs.length > 0 ? Math.round(whs.reduce((s, w) => s + w.utilizationPct, 0) / whs.length) : 0;
    const lowStockCount = this.partSummaries().filter(s => s.health === 'critical' || s.health === 'warning').length;
    const outOfStockCount = this.partSummaries().filter(s => s.health === 'out').length;
    const totalAvailableUnits = this.partSummaries().reduce((sum, s) => sum + Math.max(0, s.available), 0);
    return {
      totalSkus: report.totalSkuCount, totalUnits: report.totalUnits, totalAvailableUnits, totalValue: report.totalValue,
      criticalCount: this.criticalSummaries().length, lowStockCount, outOfStockCount,
      incomingCount: this.incomingDeliveries().length, purchaseReqCount: this.purchaseRequirements().length,
      avgWarehouseUtilPct: avgWhUtil, activeAlertCount: this.intelligenceInsights().filter(i => i.severity !== 'info').length
    };
  });

  readonly inspectedModel = computed<ProductInspectModel | null>(() => {
    const id = this.inspectedPartId();
    if (!id) return null;
    const part = this.store.stokKartlari().find(p => p.id === id);
    if (!part) return null;
    const summary = this.partSummaryMap().get(id)
      ?? computePartStockSummary(part, this.store.invDb.stockItems(), this.store.siparisler(), this.engine.settings().lowStockWarningRatio);
    return buildProductInspectModel(
      part, summary, this.effectiveStockItems(), this.locationPathMap(), this.store.stokHareketleri(), this.unifiedLedger()
    );
  });

  openInspect(partId: string): void { this.inspectedPartId.set(partId); }
  closeInspect(): void { this.inspectedPartId.set(null); }
  setSubView(view: InventorySubView): void { this.activeSubView.set(view); }
  drillToView(view: InventorySubView, query?: string): void {
    if (query !== undefined) this.unifiedSearchQuery.set(query);
    this.activeSubView.set(view);
  }
  refreshDashboard(): void {
    this.isRefreshing.set(true);
    setTimeout(() => { this.lastRefreshedAt.set(new Date().toISOString()); this.isRefreshing.set(false); }, 180);
  }
  async toggleWidget(id: DashboardWidgetId): Promise<void> {
    const s = this.engine.settings();
    await this.engine.updateSettings({ ...s, dashboardWidgets: s.dashboardWidgets.map(w => (w.id === id ? { ...w, visible: !w.visible } : w)) });
  }
  async moveWidget(id: DashboardWidgetId, direction: -1 | 1): Promise<void> {
    const s = this.engine.settings();
    const list = [...s.dashboardWidgets].sort((a, b) => a.order - b.order);
    const idx = list.findIndex(w => w.id === id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
    await this.engine.updateSettings({ ...s, dashboardWidgets: list.map((w, i) => ({ ...w, order: i + 1 })) });
  }
}
