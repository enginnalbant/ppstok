import { Injectable, inject } from '@angular/core';
import { AppStoreService } from '../../state/app-store.service';
import type { StokHareketi, StokKarti } from '../../../models';
import { AisrpReferenceCatalogService } from './aisrp-reference-catalog.service';
import { isLiveVisibleStockCard } from '../catalog-knowledge/reference-catalog.utils';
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
}

@Injectable({ providedIn: 'root' })
export class AisrpQuickStockService {
  private readonly store = inject(AppStoreService);
  private readonly refCatalog = inject(AisrpReferenceCatalogService);

  /** O(1) lookup across live inventory AND the packaged 2,439+ Reference Catalog Guide. */
  getLiveProduct(productId: string | null): StokKarti | null {
    if (!productId) return null;
    return this.refCatalog.getById(productId) ?? this.store.stokKartlari().find(p => p.id === productId) ?? null;
  }

  getProductInventorySummary(productId: string | null): AuthoritativeStockSummary | null {
    const card = this.getLiveProduct(productId);
    if (!card) return null;
    if (!isLiveVisibleStockCard(card, this.store.catalogVaultMode())) {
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

  getLiveStockQty(productId: string): number {
    return this.getProductInventorySummary(productId)?.totalStock ?? 0;
  }

  getLastThreeTransactions(product: StokKarti | null): ReconciledTransactionItem[] {
    if (!product) return [];
    return getReconciledLastTransactions(product, this.store.invDb.inventoryLedger(), this.store.stokHareketleri(), 3);
  }

  getLastThreeMovements(product: StokKarti | null): StokHareketi[] {
    if (!product) return [];
    return getRecentMovementsForProduct(product, this.store.stokHareketleri(), 3);
  }

  async executeAtomicReceipt(
    drafts: readonly QuickReceiptDraftLine[],
    type: 'Giriş' | 'Çıkış' | 'Düzeltme',
    notes?: string
  ): Promise<QuickStockActionResult> {
    if (drafts.length === 0) return { ok: false, message: 'İşlem yapılacak doğrulanmış ürün bulunamadı.' };
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const uid = `${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
    const receiptId = `rc_cam_${uid}`;
    const idempotencyKey = `idem_${receiptId}`;
    const settings = this.store.invDb.inventorySettingsList()[0];
    const defLoc = this.store.invDb.stockLocations()[0]?.id || 'loc_wh1_a1';
    const defWh = this.store.invDb.warehouses()[0]?.id || 'wh_merkez';
    const fallbackSeq = this.store.invDb.stockReceipts().length;
    const referenceParts = new Map<string, StokKarti>();
    for (const d of drafts) {
      const ref = this.refCatalog.getById(d.partId);
      if (ref) referenceParts.set(d.partId, ref);
    }
    let receiptNumber = '';
    let firstResultQty: number | undefined;

    try {
      await this.store.invDb.executeReceiptTx({
        receiptId, year, fallbackSeq,
        partIds: drafts.map(d => d.partId),
        stockItemIds: drafts.map(d => `si_${d.partId}_${defLoc}`),
        nowIso,
        buildOps: (liveParts, liveStockItems, nextSeq) => {
          receiptNumber = formatAisrpReceiptNumber(year, nextSeq);
          const built = buildAtomicQuickReceiptOps({
            receiptId, receiptNumber, type, drafts,
            description: notes?.trim() || `AISRP ${type} (${drafts.length} kalem)`,
            idempotencyKey, nowIso,
            actor: settings?.defaultActor || 'Kamera Operatörü',
            allowNegativeStock: Boolean(settings?.allowNegativeStock),
            barcodePrefix: settings?.barcodePrefix || 'INV',
            defaultWarehouseId: defWh, defaultLocationId: defLoc,
            liveParts, referenceParts, liveStockItems, existingLedger: this.store.invDb.inventoryLedger(),
          });
          firstResultQty = built.updatedParts[0]?.initialQty;
          return built.ops;
        },
      });
      return {
        ok: true, receiptNumber, resultingQty: firstResultQty,
        message: `${receiptNumber} fişi atomik olarak kaydedildi (${drafts.length} kalem · ${type}).`,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Atomik stok fişi kaydedilemedi.' };
    }
  }

  executeQuickMovement(productId: string, type: 'Giriş' | 'Çıkış' | 'Düzeltme', quantity: number, notes?: string): Promise<QuickStockActionResult> {
    return this.executeAtomicReceipt([{ partId: productId, quantity }], type, notes);
  }

  async saveQuickCardEdit(productId: string, patch: QuickCardEditPatch): Promise<QuickStockActionResult> {
    const card = this.getLiveProduct(productId);
    if (!card) return { ok: false, message: 'Stok kartı bulunamadı.' };
    const prevQty = this.getLiveStockQty(productId);
    const qtyChanged = patch.initialQty !== undefined && Number.isFinite(patch.initialQty) && patch.initialQty !== prevQty;
    const { updatedCard } = buildQuickCardEditPlan(card, { ...patch, initialQty: prevQty });
    const activated: StokKarti = { ...updatedCard, catalogOnly: false, enteredViaCamera: true, activatedAt: card.activatedAt || new Date().toISOString() };
    try {
      await this.store.db.saveStok(activated);
      if (qtyChanged && patch.initialQty !== undefined) {
        const tx = await this.executeAtomicReceipt([{ partId: productId, quantity: patch.initialQty }], 'Düzeltme', 'Kamera pop-up sayım/düzeltme');
        if (!tx.ok) return tx;
        return { ok: true, receiptNumber: tx.receiptNumber, resultingQty: tx.resultingQty, message: `${activated.productCode} güncellendi ve ${tx.receiptNumber} düzeltme fişi işlendi.` };
      }
      return { ok: true, resultingQty: prevQty, message: `${activated.productCode} stok kartı güncellendi ve canlı stoğa alındı.` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Stok kartı kaydedilemedi.' };
    }
  }
}
