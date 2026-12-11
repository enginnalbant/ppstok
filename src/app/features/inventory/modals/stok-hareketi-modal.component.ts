import { ChangeDetectionStrategy, Component, HostListener, OnDestroy, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StockMovementWizardService } from '../services/stock-movement-wizard.service';
import { WizardStepProductsComponent } from './wizard-step-products.component';
import { WizardStepReceiptComponent } from './wizard-step-receipt.component';
import { WizardStepReviewComponent } from './wizard-step-review.component';
import { WizardStepTypeComponent } from './wizard-step-type.component';

const WIZARD_STEPS: { step: 1 | 2 | 3 | 4; num: string; label: string }[] = [
  { step: 1, num: '01', label: 'İşlem Türü' },
  { step: 2, num: '02', label: 'Ürün Seçimi' },
  { step: 3, num: '03', label: 'Fiş Bilgileri' },
  { step: 4, num: '04', label: 'Özet & Onay' }
];

@Component({
  selector: 'app-stok-hareketi-modal',
  imports: [
    MatIconModule,
    WizardStepTypeComponent,
    WizardStepProductsComponent,
    WizardStepReceiptComponent,
    WizardStepReviewComponent
  ],
  templateUrl: './stok-hareketi-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokHareketiModalComponent implements OnDestroy {
  readonly wizard = inject(StockMovementWizardService);
  readonly steps = WIZARD_STEPS;

  @HostListener('document:keydown', ['$event'])
  onKeydown(ev: KeyboardEvent): void {
    if (!this.wizard.isOpen() || this.wizard.saving()) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      this.wizard.requestClose();
      return;
    }
    if (ev.key === 'Enter' && this.wizard.currentStep() < 4) {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (this.canAdvance()) {
        ev.preventDefault();
        this.goNext();
      }
    }
  }

  canJumpTo(step: 1 | 2 | 3 | 4): boolean {
    if (step === 1) return true;
    if (this.wizard.movementType() === 'Transfer') return false;
    if (step >= 3 && this.wizard.selectedItems().length === 0) return false;
    return true;
  }

  canAdvance(): boolean {
    const step = this.wizard.currentStep();
    if (step === 1) return this.wizard.movementType() !== 'Transfer';
    if (step === 2) return this.wizard.selectedItems().length > 0;
    return step === 3;
  }

  selectedTypeLabel(): string {
    const t = this.wizard.movementType();
    if (t === 'Giriş') return 'Stok Girişi';
    if (t === 'Çıkış') return 'Stok Çıkışı';
    if (t === 'Düzeltme') return 'Stok Düzeltme (Sayım)';
    if (t === 'İade') return 'İade';
    return t;
  }

  goNext(): void {
    const cur = this.wizard.currentStep();
    if (cur < 4 && this.canAdvance()) {
      this.wizard.setStep((cur + 1) as 1 | 2 | 3 | 4);
    }
  }

  goBack(): void {
    const cur = this.wizard.currentStep();
    if (cur > 1) this.wizard.setStep((cur - 1) as 1 | 2 | 3 | 4);
    else this.wizard.requestClose();
  }

  ngOnDestroy(): void {
    this.wizard.scanner.stop();
  }
}
