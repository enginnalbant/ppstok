import { Injectable, computed, inject, signal } from '@angular/core';
import type { AtomicWriteOperation } from '../../../core/database/firestore-helpers';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { StockReceipt, StokKarti } from '../../../models';
import { mergeStockReceiptsFeed } from '../engines/stock-receipt-feed.utils';
import { type WizardMovementChoice } from '../engines/stock-receipt-eval.utils';
import {
  computeStockMovementTotals,
  createFallbackStockCard,
  filterStockMovements,
  getMovementsForStock,
  revertMovementQuantityDelta
} from '../logic/stock-movement-filter.utils';
import { StockMovementWizardService } from './stock-movement-wizard.service';

@Injectable({ providedIn: 'root' })
export class StockMovementsService {
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);
  readonly wizard = inject(StockMovementWizardService);

  readonly stockMovementSearchQuery = signal<string>('');
  readonly stockMovementTypeFilter = signal<string>('');
  readonly stockMovementDateFrom = signal<string>('');
  readonly stockMovementDateTo = signal<string>('');
  readonly stockMovementProductCodeFilter = this.ui.stockMovementProductCodeFilter;

  readonly isStockMovementsPopupOpen = signal<boolean>(false);
  readonly selectedStockForMovements = signal<StokKarti | null>(null);
  readonly inspectedReceipt = signal<StockReceipt | null>(null);

  readonly receiptsFeed = computed<StockReceipt[]>(() =>
    mergeStockReceiptsFeed(
      this.store.invDb.stockReceipts(),
      this.store.stokHareketleri(),
      this.store.stokKartlari()
    )
  );

  readonly selectedStockMovements = computed(() => {
    const st = this.selectedStockForMovements();
    if (!st) return [];
    return getMovementsForStock(this.store.stokHareketleri(), st.productCode);
  });

  readonly selectedStockTotals = computed(() =>
    computeStockMovementTotals(this.selectedStockMovements())
  );

  readonly selectedStockTotalIn = computed(() => this.selectedStockTotals().totalIn);
  readonly selectedStockTotalOut = computed(() => this.selectedStockTotals().totalOut);

  readonly filteredStokHareketleri = computed(() => {
    const base = filterStockMovements(
      this.store.stokHareketleri(),
      this.stockMovementSearchQuery(),
      this.stockMovementTypeFilter(),
      this.stockMovementProductCodeFilter(),
      200
    );
    const from = this.stockMovementDateFrom();
    const to = this.stockMovementDateTo();
    if (!from && !to) return base;
    return base.filter(m => (!from || m.date >= from) && (!to || m.date <= to));
  });

  readonly activeFilteredStock = computed(() => {
    const code = this.stockMovementProductCodeFilter();
    if (!code) return null;
    return this.store.stokKartlari().find(s => s.productCode === code) || null;
  });

  openStokHareketiModal(initialType: WizardMovementChoice = 'Giriş', preselectPart?: StokKarti): void {
    this.wizard.open(initialType, preselectPart);
  }

  openReceiptByNumber(fisNo: string, event?: Event): void {
    event?.stopPropagation();
    const found = this.receiptsFeed().find(r => r.receiptNumber === fisNo || r.id === fisNo);
    if (found) this.inspectedReceipt.set(found);
  }

  closeReceiptDetail(): void {
    this.inspectedReceipt.set(null);
  }

  deleteStokHareketi(id: string): void {
    const mv = this.store.stokHareketleri().find(m => m.id === id);
    if (!mv) return;
    if (mv.receiptId) {
      this.ui.showConfirm(
        'Fiş Hareketini Sil',
        'Bu hareket bir stok fişine bağlıdır. Silerseniz ürün stoğu ters işlemle güncellenecek ve fiş denetim geçmişi korunacaktır.',
        () => void this.revertAndDeleteMovement(mv.id, mv.productCode, mv.type, mv.quantity, mv.previousQty)
      );
      return;
    }

    this.ui.showConfirm(
      'Hareketi Sil',
      'Bu stok hareketi kaydını silmek istediğinize emin misiniz? (Stok seviyesi ters işlemle düzeltilecektir)',
      () => void this.revertAndDeleteMovement(mv.id, mv.productCode, mv.type, mv.quantity, mv.previousQty)
    );
  }

  private async revertAndDeleteMovement(
    id: string, productCode: string, type: Parameters<typeof revertMovementQuantityDelta>[1], qty: number, previousQty?: number
  ): Promise<void> {
    const ops: AtomicWriteOperation[] = [{ colName: 'stokHareketleri', id, data: {}, mode: 'delete' }];
    const stk = this.store.stokKartlari().find(s => s.productCode === productCode);
    if (stk) {
      const revertedQty = revertMovementQuantityDelta(stk.initialQty, type, qty, previousQty);
      ops.unshift({ colName: 'stoklar', id: stk.id, data: { ...stk, initialQty: revertedQty } as unknown as Record<string, unknown> });
    }
    await this.store.db.commitAtomic(ops);
  }

  openStockMovementsPopup(stok: StokKarti, event?: Event): void {
    event?.stopPropagation();
    this.selectedStockForMovements.set(stok);
    this.isStockMovementsPopupOpen.set(true);
  }

  viewStokHareketleri(stok: StokKarti, event?: Event): void {
    this.openStockMovementsPopup(stok, event);
  }

  viewStokHareketleriByCode(productCode: string, event?: Event): void {
    event?.stopPropagation();
    const st = this.store.stokKartlari().find(s => s.productCode === productCode);
    if (st) {
      this.openStockMovementsPopup(st);
    } else {
      this.openStockMovementsPopup(createFallbackStockCard(productCode, this.store.stokHareketleri()));
    }
  }

  closeStockMovementsPopup(): void {
    this.isStockMovementsPopupOpen.set(false);
    this.selectedStockForMovements.set(null);
  }
}
