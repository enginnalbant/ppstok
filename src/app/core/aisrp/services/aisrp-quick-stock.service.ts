import { Injectable, inject } from '@angular/core';
import { AppStoreService } from '../../state/app-store.service';
import type { StokHareketi, StokKarti } from '../../../models';
import {
  buildQuickCardEditPlan,
  buildQuickScanMovement,
  getRecentMovementsForProduct,
  type QuickCardEditPatch,
} from '../sessions/scan-action-helpers.utils';

export interface QuickStockActionResult {
  readonly ok: boolean;
  readonly message: string;
  readonly resultingQty?: number;
}

/**
 * Authoritative quick stock action service used by the Single-Scan Product Popup
 * and the Multi-Scan Live List to query real-time balances, last 3 movements,
 * and persist Stock In / Stock Out / Card Edit operations to Firestore.
 */
@Injectable({ providedIn: 'root' })
export class AisrpQuickStockService {
  private readonly store = inject(AppStoreService);

  getLiveProduct(productId: string | null): StokKarti | null {
    if (!productId) return null;
    return this.store.stokKartlari().find(p => p.id === productId) ?? null;
  }

  getLiveStockQty(productId: string): number {
    const card = this.store.stokKartlari().find(p => p.id === productId);
    return card ? Number(card.initialQty) || 0 : 0;
  }

  getLastThreeMovements(product: StokKarti | null): StokHareketi[] {
    if (!product) return [];
    return getRecentMovementsForProduct(product, this.store.stokHareketleri(), 3);
  }

  async executeQuickMovement(
    productId: string,
    type: 'Giriş' | 'Çıkış',
    quantity: number,
    notes?: string
  ): Promise<QuickStockActionResult> {
    const card = this.getLiveProduct(productId);
    if (!card) return { ok: false, message: 'Stok kartı bulunamadı.' };
    const plan = buildQuickScanMovement(card, type, quantity, { notes });
    if (!plan.ok || !plan.updatedCard || !plan.movement) {
      return { ok: false, message: plan.error ?? 'İşlem hazırlanamadı.' };
    }
    try {
      await this.store.db.saveStok(plan.updatedCard);
      await this.store.db.saveStokHareketi(plan.movement);
      return {
        ok: true,
        resultingQty: plan.updatedCard.initialQty,
        message: `${card.productCode}: ${type === 'Giriş' ? '+' : '-'}${quantity} ${card.unit} işlendi (Yeni stok: ${plan.updatedCard.initialQty})`,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Stok hareketi kaydedilemedi.' };
    }
  }

  async saveQuickCardEdit(productId: string, patch: QuickCardEditPatch): Promise<QuickStockActionResult> {
    const card = this.getLiveProduct(productId);
    if (!card) return { ok: false, message: 'Stok kartı bulunamadı.' };
    const { updatedCard, movement } = buildQuickCardEditPlan(card, patch);
    try {
      await this.store.db.saveStok(updatedCard);
      if (movement) await this.store.db.saveStokHareketi(movement);
      return {
        ok: true,
        resultingQty: updatedCard.initialQty,
        message: `${updatedCard.productCode} stok kartı güncellendi.`,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Stok kartı kaydedilemedi.' };
    }
  }
}
