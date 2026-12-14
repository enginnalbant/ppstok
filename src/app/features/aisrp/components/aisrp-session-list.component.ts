import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpPlatformService, type AisrpOperationType } from '../../../core/aisrp/aisrp.barrel';
import { AppStoreService } from '../../../core/state/app-store.service';
import type { DuplicatePolicy, ResolutionStatus, StokKarti } from '../../../models';
import { StockMovementWizardService } from '../../inventory/inventory.barrel';

const OP_TO_WIZARD: Record<'RECEIVE' | 'ISSUE' | 'ADJUST', 'Giriş' | 'Çıkış' | 'Düzeltme'> = {
  RECEIVE: 'Giriş',
  ISSUE: 'Çıkış',
  ADJUST: 'Düzeltme'
};

@Component({
  selector: 'app-aisrp-session-list',
  imports: [MatIconModule],
  templateUrl: './aisrp-session-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AisrpSessionListComponent {
  readonly platform = inject(AisrpPlatformService);
  private readonly store = inject(AppStoreService);
  private readonly wizard = inject(StockMovementWizardService);

  readonly itemFilter = signal('');
  readonly selectedOp = signal<'RECEIVE' | 'ISSUE' | 'ADJUST'>('RECEIVE');
  readonly actionNotice = signal<string | null>(null);

  readonly policies: ReadonlyArray<{ id: DuplicatePolicy; label: string }> = [
    { id: 'quantity_accumulation', label: 'Miktar Biriktir' },
    { id: 'unique_product', label: 'Benzersiz Ürün' },
    { id: 'serialized_item', label: 'Seri Bazlı' }
  ];

  readonly operations: ReadonlyArray<{ id: 'RECEIVE' | 'ISSUE' | 'ADJUST'; label: string }> = [
    { id: 'RECEIVE', label: 'Giriş' },
    { id: 'ISSUE', label: 'Çıkış' },
    { id: 'ADJUST', label: 'Düzeltme' }
  ];

  readonly session = this.platform.session;

  readonly filteredItems = computed(() => {
    const q = this.itemFilter().trim().toLocaleLowerCase('tr-TR');
    const items = this.session().items;
    if (!q) return items;
    return items.filter(i =>
      i.productName.toLocaleLowerCase('tr-TR').includes(q)
      || i.productCode.toLocaleLowerCase('tr-TR').includes(q)
      || (i.batchNumber ?? '').toLocaleLowerCase('tr-TR').includes(q)
      || i.serialNumbers.some(s => s.toLocaleLowerCase('tr-TR').includes(q))
    );
  });

  readonly uniqueCount = computed(() => this.session().items.length);
  readonly totalQty = computed(() => this.session().items.reduce((sum, i) => sum + i.quantity, 0));
  readonly matchedCount = computed(() => this.session().items.filter(i => Boolean(i.productId)).length);

  readonly sessionStateLabel = computed(() => {
    const st = this.session().state;
    if (st === 'READY_FOR_OPERATION') return 'Taslak hazır';
    if (st === 'COMPLETED') return 'Tamamlandı';
    return 'Oturum aktif';
  });

  statusClass(status: ResolutionStatus): string {
    if (status === 'exact_match') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'probable_match') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'ambiguous_match') return 'bg-orange-50 text-orange-700 border-orange-200';
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }

  statusLabel(status: ResolutionStatus): string {
    if (status === 'exact_match') return 'Doğrulandı';
    if (status === 'probable_match') return 'Olası';
    if (status === 'ambiguous_match') return 'Belirsiz';
    return 'Eşleşmedi';
  }

  stepQty(itemId: string, currentQty: number, delta: number): void {
    const next = currentQty + delta;
    if (next <= 0) {
      this.platform.removeItem(itemId);
    } else {
      this.platform.updateItemQty(itemId, next);
    }
  }

  async restoreSession(): Promise<void> {
    const restored = await this.platform.restorePersistedSession();
    this.actionNotice.set(restored ? `Oturum geri yüklendi (${restored.items.length} kalem).` : 'Kayıtlı oturum bulunamadı.');
  }

  exportJson(): void {
    const json = this.platform.exportSessionJson();
    if (typeof document === 'undefined' || typeof URL === 'undefined') return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aisrp-session-${this.session().id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.actionNotice.set('Oturum JSON olarak dışa aktarıldı.');
  }

  dispatchToWizard(): void {
    const op: AisrpOperationType = this.selectedOp();
    const draft = this.platform.buildOperationDraft(op);
    const cardById = new Map<string, StokKarti>(this.store.stokKartlari().map(p => [p.id, p]));
    const lines = draft.items
      .map(item => ({ part: item.productId ? cardById.get(item.productId) : undefined, quantity: item.quantity }))
      .filter((x): x is { part: StokKarti; quantity: number } => Boolean(x.part) && !x.part!.archived);

    if (lines.length === 0) {
      this.actionNotice.set('Aktarılacak eşleşmiş stok kartı bulunamadı.');
      return;
    }
    this.wizard.open(OP_TO_WIZARD[this.selectedOp()]);
    this.wizard.selectedItems.set(lines);
    this.wizard.description.set(`AISRP Tarama Oturumu (${draft.sessionId}) · ${lines.length} ürün / ${draft.totalQuantity} adet`);
    this.wizard.setStep(2);
    this.actionNotice.set(`${lines.length} ürün Stok Hareket Sihirbazına aktarıldı.`);
  }
}
