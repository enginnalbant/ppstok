import { ChangeDetectionStrategy, Component, HostListener, computed, effect, inject, signal } from '@angular/core';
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
  readonly imageExpanded = signal<boolean>(false);
  readonly feedback = signal<{ ok: boolean; text: string } | null>(null);

  readonly editName = signal<string>('');
  readonly editBarcode = signal<string>('');
  readonly editQty = signal<number>(0);
  readonly editSafety = signal<number>(0);
  readonly editNotes = signal<string>('');

  readonly quickQuantities: readonly number[] = [1, 5, 10, 25];
  readonly product = computed(() => this.quickStock.getLiveProduct(this.orchestrator.activePopupProductId()));
  readonly summary = computed(() => this.quickStock.getProductInventorySummary(this.orchestrator.activePopupProductId()));
  readonly recentTransactions = computed(() => this.quickStock.getLastThreeTransactions(this.product()));

  readonly previewResultQty = computed<number | null>(() => {
    const s = this.summary();
    if (!s) return null;
    const q = Math.max(0, Number(this.qtyInput()) || 0);
    if (this.activeAction() === 'add') return s.totalStock + q;
    if (this.activeAction() === 'sub') return s.totalStock - q;
    return Number(this.editQty()) || 0;
  });

  constructor() {
    effect(() => {
      const p = this.product();
      const s = this.summary();
      if (!p) return;
      this.editName.set(p.productName);
      this.editBarcode.set(p.barcode ?? '');
      this.editQty.set(s?.totalStock ?? (Number(p.initialQty) || 0));
      this.editSafety.set(Number(p.safetyStock) || 0);
      this.editNotes.set(p.notes ?? '');
      this.qtyInput.set(1);
      this.noteInput.set('');
      this.imageExpanded.set(false);
      this.feedback.set(null);
    });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.product() && !this.isBusy()) this.closeAndResume();
  }

  selectTab(tab: PopupActionTab): void { this.activeAction.set(tab); this.feedback.set(null); }

  async submitMovement(type: 'Giriş' | 'Çıkış'): Promise<void> {
    const p = this.product();
    if (!p || this.isBusy()) return;
    this.isBusy.set(true); this.feedback.set(null);
    try {
      const res = await this.quickStock.executeQuickMovement(p.id, type, this.qtyInput(), this.noteInput());
      this.feedback.set({ ok: res.ok, text: res.message });
      if (res.ok) { this.qtyInput.set(1); this.noteInput.set(''); }
    } finally { this.isBusy.set(false); }
  }

  async submitCardEdit(): Promise<void> {
    const p = this.product();
    if (!p || this.isBusy()) return;
    this.isBusy.set(true); this.feedback.set(null);
    try {
      const res = await this.quickStock.saveQuickCardEdit(p.id, {
        productName: this.editName(), barcode: this.editBarcode(),
        initialQty: this.editQty(), safetyStock: this.editSafety(), notes: this.editNotes(),
      });
      this.feedback.set({ ok: res.ok, text: res.message });
    } finally { this.isBusy.set(false); }
  }

  closeAndResume(): void {
    if (this.isBusy()) return;
    this.feedback.set(null);
    this.orchestrator.closeProductPopupAndResume();
  }
}
