import { Injectable, inject } from '@angular/core';
import { buildFreshActivePartId } from '../../../core/domain/inventory-scope.utils';
import { AppStoreService } from '../../../core/state/app-store.service';
import type {
  PartCategory,
  PurchaseQuotationComparison,
  PurchaseQuotationSlot,
  StockLocation,
  StokKarti,
  SupplierPart,
  Warehouse
} from '../../../models';
import { buildCategoryPath, validatePartDeletion } from '../engines/product-engine.utils';
import { upsertQuotationSlot } from '../engines/purchasing-engine.utils';
import { buildLocationPath } from '../engines/warehouse-engine.utils';
import { InventoryEventBusService } from '../events/inventory-event-bus.service';
import { InventoryEngineService } from './inventory-engine.service';

@Injectable({ providedIn: 'root' })
export class InventoryCatalogService {
  private readonly store = inject(AppStoreService);
  private readonly engine = inject(InventoryEngineService);
  private readonly eventBus = inject(InventoryEventBusService);

  async registerMissingPartFromBarcode(input: {
    productCode: string;
    productName?: string;
    barcode?: string;
    todayIsoDate: string;
  }): Promise<StokKarti> {
    const scopeId = this.store.activeInventoryScopeId();
    const productCode = input.productCode.trim();
    const card: StokKarti = {
      id: buildFreshActivePartId(scopeId, productCode, Math.random().toString(36).substring(2, 10)),
      inventoryScopeId: scopeId,
      productCode,
      productName: (input.productName || productCode).trim(),
      barcode: input.barcode?.trim() || undefined,
      unit: 'Adet',
      safetyStock: 0,
      initialQty: 0,
      notes: `[Barkod Paneli ${input.todayIsoDate}]: Eşleşmeyen ürün kullanıcı onayıyla eklendi.`
    };
    await this.store.db.saveStok(card);
    this.eventBus.emit({
      id: `evt_part_${Date.now()}`,
      type: 'ProductCreated',
      producer: 'ProductEngine',
      timestamp: new Date().toISOString(),
      entityId: card.id,
      entityCode: card.productCode,
      summary: `${card.productCode} barkod panelinden aktif kapsama eklendi.`,
      actor: this.engine.settings().defaultActor,
      severity: 'success'
    });
    this.engine.notify('success', `Yeni stok kartı eklendi: ${card.productCode}`);
    return card;
  }

  async saveCategory(name: string, parentId?: string | null, description?: string): Promise<void> {
    if (!name.trim()) return;
    const cat: PartCategory = {
      id: `cat_${Date.now()}`,
      name: name.trim(),
      parentId: parentId || null,
      pathString: buildCategoryPath(name, parentId, this.engine.categories()),
      description: description?.trim() || ''
    };
    await this.store.invDb.saveCategory(cat);
    this.engine.notify('success', `Kategori eklendi: ${cat.pathString}`);
  }

  async archiveOrDeletePart(part: StokKarti, mode: 'archive' | 'delete'): Promise<void> {
    if (mode === 'archive') {
      const next = { ...part, archived: !part.archived };
      await this.store.db.saveStok(next);
      this.eventBus.emit({
        id: `evt_part_${Date.now()}`,
        type: 'ProductUpdated',
        producer: 'ProductEngine',
        timestamp: new Date().toISOString(),
        entityId: part.id,
        entityCode: part.productCode,
        summary: `${part.productCode} ${next.archived ? 'arşivlendi' : 'arşivden çıkarıldı'}.`,
        actor: this.engine.settings().defaultActor,
        severity: 'info'
      });
      this.engine.notify('info', `${part.productCode} ${next.archived ? 'arşivlendi' : 'yeniden aktifleştirildi'}.`);
      return;
    }
    const check = validatePartDeletion(part, this.store.invDb.stockItems(), this.store.siparisler(), this.store.stokKartlari());
    if (!check.canDelete) {
      this.engine.notify('error', check.reasons[0]);
      return;
    }
    await this.store.db.deleteStok(part.id);
    this.engine.notify('success', `${part.productCode} kalıcı olarak silindi.`);
  }

  async saveWarehouse(wh: Omit<Warehouse, 'id'> & { id?: string }): Promise<void> {
    const doc: Warehouse = { ...wh, id: wh.id || `wh_${Date.now()}` };
    await this.store.invDb.saveWarehouse(doc);
    this.engine.notify('success', `Depo kaydedildi: ${doc.name} (${doc.code})`);
  }

  async saveLocation(input: {
    warehouseId: string;
    parentId?: string | null;
    code: string;
    name: string;
    locationType: StockLocation['locationType'];
    capacity: number;
  }): Promise<void> {
    const wh = this.engine.warehouses().find(w => w.id === input.warehouseId);
    const code = input.code.trim().toUpperCase();
    const loc: StockLocation = {
      id: `loc_${Date.now()}`,
      warehouseId: input.warehouseId,
      parentId: input.parentId || null,
      code,
      name: input.name.trim(),
      pathString: buildLocationPath(wh?.code || 'WH', input.name, input.parentId, this.engine.locations()),
      locationType: input.locationType,
      capacity: Math.max(0, Number(input.capacity || 0)),
      barcode: `${this.engine.settings().barcodePrefix}SL-${code}`
    };
    await this.store.invDb.saveLocation(loc);
    this.engine.notify('success', `Konum eklendi: ${loc.pathString}`);
  }

  async saveSupplierPart(sp: Omit<SupplierPart, 'id' | 'lastUpdated' | 'priceHistory'> & { id?: string }): Promise<void> {
    const existing = this.store.invDb.supplierParts().find(x => x.id === sp.id);
    const today = new Date().toISOString().slice(0, 10);
    const history = [...(existing?.priceHistory || [])];
    if (!existing || existing.unitPrice !== sp.unitPrice) {
      history.push({ date: today, unitPrice: sp.unitPrice, currency: sp.currency, sourceRef: sp.supplierSku });
    }
    const item: SupplierPart = { ...sp, id: sp.id || `sp_${Date.now()}`, lastUpdated: today, priceHistory: history.slice(-20) };
    await this.store.invDb.saveSupplierPart(item);
    this.engine.notify('success', `Tedarikçi ürün eşleşmesi kaydedildi: ${item.cariName} — ${item.supplierSku}`);
  }

  async createOrUpdateQuotation(comp: PurchaseQuotationComparison, slot?: PurchaseQuotationSlot): Promise<boolean> {
    let target = comp;
    if (slot) {
      const res = upsertQuotationSlot(comp, slot);
      if (!res.ok || !res.updated) {
        this.engine.notify('error', res.error || 'Teklif eklenemedi.');
        return false;
      }
      target = res.updated;
    }
    await this.store.invDb.saveQuotation(target);
    this.eventBus.emit({
      id: `evt_q_${Date.now()}`,
      type: 'SupplierQuotationAdded',
      producer: 'PurchasingEngine',
      timestamp: new Date().toISOString(),
      entityId: target.id,
      entityCode: target.productCode,
      summary: `${target.productCode} için teklif matrisi güncellendi (${target.quotes.length}/3 teklif).`,
      actor: this.engine.settings().defaultActor,
      severity: 'info'
    });
    this.engine.notify('success', `${target.productCode} teklif karşılaştırması kaydedildi.`);
    return true;
  }
}
