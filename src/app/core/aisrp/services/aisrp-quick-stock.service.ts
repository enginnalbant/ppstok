import { Injectable, inject } from '@angular/core';
import { AppStoreService } from '../../state/app-store.service';
import { buildFreshActivePartId } from '../../domain/inventory-scope.utils';
import type { StokHareketi, StokKarti } from '../../../models';
import { AisrpReferenceCatalogService } from './aisrp-reference-catalog.service';
import {
  buildQuickCardEditPlan, computeAuthoritativeStockSummary, getRecentMovementsForProduct,
  getReconciledLastTransactions, type AuthoritativeStockSummary, type QuickCardEditPatch, type ReconciledTransactionItem,
} from '../sessions/scan-action-helpers.utils';
import {
  buildAtomicQuickReceiptOps, formatAisrpReceiptNumber, type QuickReceiptDraftLine,
} from '../sessions/atomic-quick-receipt.utils';

export interface QuickStockActionResult {
  readonly ok: boolean;
  readonly message: string;
  readonly receiptNumber?: string;
  readonly resultingQty?: number;
  readonly createdPartId?: string;
}

export interface FreshCameraIntakeDraft {
  readonly productCode: string;
  readonly productName: string;
  readonly barcode?: string;
  readonly quantity: number;
  readonly unit: string;
  readonly unitCost: number;
  readonly safetyStock: number;
  readonly notes?: string;
}

@Injectable({ providedIn: 'root' })
export class AisrpQuickStockService {
  private readonly store = inject(AppStoreService);
  private readonly refCatalog = inject(AisrpReferenceCatalogService);
  private inFlightKeys = new Set<string>();

  /** O(1) lookup across live active-scope inventory AND the packaged Reference Catalog Guide. */
  getLiveProduct(productId: string | null): StokKarti | null {
    if (!productId) return null;
    return this.store.stokKartlari().find(p => p.id === productId) ?? this.refCatalog.getById(productId) ?? null;
  }

  getProductInventorySummary(productId: string | null): AuthoritativeStockSummary | null {
    const card = this.getLiveProduct(productId);
    if (!card) return null;
    if (card.inventoryScopeId !== this.store.activeInventoryScopeId()) {
      return {
        totalStock: 0, reservedStock: 0, availableStock: 0,
        safetyStock: Number(card.safetyStock) || 0, unit: card.unit || 'Adet',
        isOutOfStock: true, isCritical: false, locations: [], source: 'legacy_fallback',
      };
    }
    return computeAuthoritativeStockSummary(
      card, this.store.invDb.stockItems(), this.store.invDb.warehouses(), this.store.invDb.stockLocations()
    );
  }

  getLiveStockQty(productId: string): number { return this.getProductInventorySummary(productId)?.totalStock ?? 0; }
  getLastThreeTransactions(product: StokKarti | null): ReconciledTransactionItem[] {
    return product ? getReconciledLastTransactions(product, this.store.invDb.inventoryLedger(), this.store.stokHareketleri(), 3) : [];
  }
  getLastThreeMovements(product: StokKarti | null): StokHareketi[] {
    return product ? getRecentMovementsForProduct(product, this.store.stokHareketleri(), 3) : [];
  }

  /** Creates a brand-new active-scope stock card + opening receipt atomically (never touches legacy rows). */
  async createFreshActiveStockEntry(draft: FreshCameraIntakeDraft): Promise<QuickStockActionResult> {
    const code = draft.productCode.trim().toUpperCase();
    const name = draft.productName.trim();
    const qty = Number(draft.quantity);
    if (!code || !name || !Number.isFinite(qty) || qty <= 0) {
      return { ok: false, message: 'Stok kodu, ürün adı ve pozitif miktar zorunludur.' };
    }
    const scopeId = this.store.activeInventoryScopeId();
    const lockKey = `fresh:${scopeId}:${code}`;
    if (this.inFlightKeys.has(lockKey)) return { ok: false, message: 'Bu ürün için kayıt zaten işleniyor.' };
    this.inFlightKeys.add(lockKey);
    try {
      const existingActive = this.store.stokKartlari().find(p => p.productCode.trim().toUpperCase() === code);
      if (existingActive) {
        return await this.executeAtomicReceipt([{ partId: existingActive.id, quantity: qty, unitCost: draft.unitCost }], 'Giriş', draft.notes || 'Kamera stok girişi');
      }
      const nowIso = new Date().toISOString();
      const uid = `${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      const freshPartId = buildFreshActivePartId(scopeId, code, uid);
      const freshPart: StokKarti = {
        id: freshPartId, productCode: code, productName: name,
        barcode: draft.barcode?.trim() || undefined, unit: draft.unit.trim() || 'Adet',
        purchasePrice: Math.max(0, Number(draft.unitCost) || 0),
        safetyStock: Math.max(0, Number(draft.safetyStock) || 0),
        initialQty: 0, notes: draft.notes?.trim() || undefined,
        catalogOnly: false, enteredViaCamera: true, activatedAt: nowIso, inventoryScopeId: scopeId,
      };
      const res = await this.executeAtomicReceipt(
        [{ partId: freshPartId, quantity: qty, unitCost: freshPart.purchasePrice }],
        'Giriş', draft.notes?.trim() || 'Kamera ile ilk stok girişi', new Map([[freshPartId, freshPart]])
      );
      return { ...res, createdPartId: res.ok ? freshPartId : undefined };
    } finally { this.inFlightKeys.delete(lockKey); }
  }

  async executeAtomicReceipt(
    drafts: readonly QuickReceiptDraftLine[],
    type: 'Giriş' | 'Çıkış' | 'Düzeltme',
    notes?: string,
    freshParts?: ReadonlyMap<string, StokKarti>
  ): Promise<QuickStockActionResult> {
    if (drafts.length === 0) return { ok: false, message: 'İşlem yapılacak doğrulanmış ürün bulunamadı.' };
    const scopeId = this.store.activeInventoryScopeId();
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const uid = `${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
    const receiptId = `rc_cam_${uid}`;
    const idempotencyKey = `idem_${receiptId}`;
    const settings = this.store.invDb.inventorySettingsList()[0];
    const defLoc = this.store.invDb.stockLocations()[0]?.id || 'loc_wh1_a1';
    const defWh = this.store.invDb.warehouses()[0]?.id || 'wh_merkez';
    const fallbackSeq = this.store.invDb.stockReceipts().length;
    const referenceParts = new Map<string, StokKarti>(freshParts ?? []);
    const resolvedDrafts: QuickReceiptDraftLine[] = drafts.map(d => {
      if (referenceParts.has(d.partId)) return d;
      const active = this.store.stokKartlari().find(p => p.id === d.partId);
      if (active) return d;
      const ref = this.refCatalog.getById(d.partId);
      if (!ref) return d;
      const freshId = buildFreshActivePartId(scopeId, ref.productCode, `${uid}_${d.partId.slice(-4)}`);
      referenceParts.set(freshId, { ...ref, id: freshId, initialQty: 0, catalogOnly: false, enteredViaCamera: true, activatedAt: nowIso, inventoryScopeId: scopeId });
      return { ...d, partId: freshId };
    });
    let receiptNumber = ''; let firstResultQty: number | undefined;
    try {
      await this.store.invDb.executeReceiptTx({
        receiptId, year, fallbackSeq,
        partIds: resolvedDrafts.map(d => d.partId),
        stockItemIds: resolvedDrafts.map(d => `si_${d.partId}_${defLoc}`),
        nowIso,
        buildOps: (liveParts, liveStockItems, nextSeq) => {
          receiptNumber = formatAisrpReceiptNumber(year, nextSeq);
          const built = buildAtomicQuickReceiptOps({
            receiptId, receiptNumber, type, drafts: resolvedDrafts,
            description: notes?.trim() || `AISRP ${type} (${resolvedDrafts.length} kalem)`,
            idempotencyKey, nowIso, actor: settings?.defaultActor || 'Kamera Operatörü',
            allowNegativeStock: Boolean(settings?.allowNegativeStock),
            barcodePrefix: settings?.barcodePrefix || 'INV',
            defaultWarehouseId: defWh, defaultLocationId: defLoc, inventoryScopeId: scopeId,
            liveParts, referenceParts, liveStockItems, existingLedger: this.store.invDb.inventoryLedger(),
          });
          firstResultQty = built.updatedParts[0]?.initialQty;
          return built.ops;
        },
      });
      return { ok: true, receiptNumber, resultingQty: firstResultQty, message: `${receiptNumber} fişi atomik olarak kaydedildi (${resolvedDrafts.length} kalem · ${type}).` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Atomik stok fişi kaydedilemedi.' };
    }
  }

  executeQuickMovement(productId: string, type: 'Giriş' | 'Çıkış' | 'Düzeltme', quantity: number, notes?: string): Promise<QuickStockActionResult> {
    return this.executeAtomicReceipt([{ partId: productId, quantity }], type, notes);
  }

  async saveQuickCardEdit(productId: string, patch: QuickCardEditPatch): Promise<QuickStockActionResult> {
    const scopeId = this.store.activeInventoryScopeId();
    const card = this.getLiveProduct(productId);
    if (!card) return { ok: false, message: 'Stok kartı bulunamadı.' };
    const isAlreadyActive = card.inventoryScopeId === scopeId;
    const targetId = isAlreadyActive ? card.id : buildFreshActivePartId(scopeId, card.productCode, String(Date.now()));
    const prevQty = isAlreadyActive ? this.getLiveStockQty(card.id) : 0;
    const qtyChanged = patch.initialQty !== undefined && Number.isFinite(patch.initialQty) && patch.initialQty !== prevQty;
    const { updatedCard } = buildQuickCardEditPlan({ ...card, id: targetId }, { ...patch, initialQty: prevQty });
    const activated: StokKarti = { ...updatedCard, id: targetId, catalogOnly: false, enteredViaCamera: true, activatedAt: card.activatedAt || new Date().toISOString(), inventoryScopeId: scopeId };
    try {
      await this.store.db.saveStok(activated);
      if (qtyChanged && patch.initialQty !== undefined) {
        const tx = await this.executeAtomicReceipt([{ partId: targetId, quantity: patch.initialQty }], 'Düzeltme', 'Kamera pop-up sayım/düzeltme', new Map([[targetId, activated]]));
        if (!tx.ok) return tx;
        return { ok: true, receiptNumber: tx.receiptNumber, resultingQty: tx.resultingQty, message: `${activated.productCode} yeni aktif kapsamda kaydedildi (${tx.receiptNumber}).` };
      }
      return { ok: true, resultingQty: prevQty, message: `${activated.productCode} aktif stoğa eklendi.` };
    } catch (err) { return { ok: false, message: err instanceof Error ? err.message : 'Stok kartı kaydedilemedi.' }; }
  }
}
