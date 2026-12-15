import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpQuickStockService, AisrpVisualOrchestratorService } from '../../../core/aisrp/aisrp.barrel';

type PopupActionTab = 'add' | 'sub' | 'edit';

@Component({
  selector: 'app-aisrp-product-popup',
  imports: [MatIconModule],
  templateUrl: './aisrp-product-popup.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AisrpProductPopupComponent {
  readonly orchestrator = inject(AisrpVisualOrchestratorService);
  private readonly quickStock = inject(AisrpQuickStockService);

  readonly activeAction = signal<PopupActionTab>('add');
  readonly qtyInput = signal<number>(1);
  readonly noteInput = signal<string>('');
  readonly isBusy = signal<boolean>(false);
  readonly feedback = signal<{ ok: boolean; text: string } | null>(null);

  // Inline edit fields synced whenever a new product opens
  readonly editName = signal<string>('');
  readonly editBarcode = signal<string>('');
  readonly editQty = signal<number>(0);
  readonly editSafety = signal<number>(0);
  readonly editNotes = signal<string>('');

  readonly quickQuantities: readonly number[] = [1, 5, 10, 25];

  readonly product = computed(() => this.quickStock.getLiveProduct(this.orchestrator.activePopupProductId()));
  readonly recentMovements = computed(() => this.quickStock.getLastThreeMovements(this.product()));
  readonly stockStatus = computed<'out' | 'critical' | 'ok'>(() => {
    const p = this.product();
    if (!p) return 'ok';
    const qty = Number(p.initialQty) || 0;
    if (qty <= 0) return 'out';
    return qty <= (Number(p.safetyStock) || 0) ? 'critical' : 'ok';
  });

  constructor() {
    effect(() => {
      const p = this.product();
      if (!p) return;
      this.editName.set(p.productName);
      this.editBarcode.set(p.barcode ?? '');
      this.editQty.set(Number(p.initialQty) || 0);
      this.editSafety.set(Number(p.safetyStock) || 0);
      this.editNotes.set(p.notes ?? '');
      this.qtyInput.set(1);
      this.noteInput.set('');
      this.feedback.set(null);
    });
  }

  selectTab(tab: PopupActionTab): void {
    this.activeAction.set(tab);
    this.feedback.set(null);
  }

  async submitMovement(type: 'Giriş' | 'Çıkış'): Promise<void> {
    const p = this.product();
    if (!p || this.isBusy()) return;
    this.isBusy.set(true);
    this.feedback.set(null);
    try {
      const res = await this.quickStock.executeQuickMovement(p.id, type, this.qtyInput(), this.noteInput());
      this.feedback.set({ ok: res.ok, text: res.message });
      if (res.ok) { this.qtyInput.set(1); this.noteInput.set(''); }
    } finally { this.isBusy.set(false); }
  }

  async submitCardEdit(): Promise<void> {
    const p = this.product();
    if (!p || this.isBusy()) return;
    this.isBusy.set(true);
    this.feedback.set(null);
    try {
      const res = await this.quickStock.saveQuickCardEdit(p.id, {
        productName: this.editName(),
        barcode: this.editBarcode(),
        initialQty: this.editQty(),
        safetyStock: this.editSafety(),
        notes: this.editNotes(),
      });
      this.feedback.set({ ok: res.ok, text: res.message });
    } finally { this.isBusy.set(false); }
  }

  closeAndResume(): void {
    this.feedback.set(null);
    this.orchestrator.closeProductPopupAndResume();
  }
}
