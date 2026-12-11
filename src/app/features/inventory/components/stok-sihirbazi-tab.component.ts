import { ChangeDetectionStrategy, Component, ElementRef, HostListener, ViewChild, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { InventorySubView } from '../../../models';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { StockWizardService } from '../services/stock-wizard.service';
import { StokSihirbaziMissingStepComponent } from './stok-sihirbazi-missing-step.component';
import { StokSihirbaziStep1Component } from './stok-sihirbazi-step1.component';
import { StokSihirbaziStep2Component } from './stok-sihirbazi-step2.component';
import { StokSihirbaziStep3Component } from './stok-sihirbazi-step3.component';
import { StokSihirbaziStep4Component } from './stok-sihirbazi-step4.component';

@Component({
  selector: 'app-stok-sihirbazi-tab',
  imports: [
    MatIconModule,
    StokSihirbaziStep1Component,
    StokSihirbaziStep2Component,
    StokSihirbaziMissingStepComponent,
    StokSihirbaziStep3Component,
    StokSihirbaziStep4Component
  ],
  templateUrl: './stok-sihirbazi-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokSihirbaziTabComponent {
  readonly wizard = inject(StockWizardService);
  private readonly ui = inject(AppUiService);
  private readonly dash = inject(InventoryDashboardService);

  @ViewChild('wizardSearchInput') searchInput?: ElementRef<HTMLInputElement>;

  readonly navLinks: { id: InventorySubView | 'analysis' | 'wizard'; label: string; icon: string }[] = [
    { id: 'overview', label: 'Genel Bakış', icon: 'home' },
    { id: 'products', label: 'Ürünler & Hareketler', icon: 'inventory_2' },
    { id: 'movements', label: 'Hareketler & Defter', icon: 'swap_horiz' },
    { id: 'receipts', label: 'Fişler', icon: 'receipt_long' },
    { id: 'analysis', label: 'Analiz & Öngörüler', icon: 'analytics' },
    { id: 'wizard', label: 'Toplu Güncelleme', icon: 'upload_file' },
    { id: 'settings', label: 'Ayarlar', icon: 'tune' }
  ];

  readonly wizardSteps = [
    { num: 1, code: '01', label: 'Liste' },
    { num: 2, code: '02', label: 'Eşleşenler' },
    { num: 3, code: '03', label: 'Eşleşmeyenler' },
    { num: 4, code: '04', label: 'Detay & Onay' },
    { num: 5, code: '05', label: 'Sonuç' }
  ];

  @HostListener('window:keydown', ['$event'])
  onKeydown(ev: KeyboardEvent): void {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      this.searchInput?.nativeElement.focus();
      this.searchInput?.nativeElement.select();
    }
  }

  navigateTab(id: InventorySubView | 'analysis' | 'wizard'): void {
    if (id === 'wizard') return;
    if (id === 'analysis') { this.ui.activeTab.set('stok_analiz'); return; }
    this.ui.activeTab.set('stoklar');
    this.dash.setSubView(id);
  }

  canJumpStep(stepNum: number): boolean {
    if (stepNum === 1) return true;
    if (this.wizard.bulkStockWizardParsedItems().length === 0) return false;
    if (stepNum === 3) return this.wizard.getUnmatchedWizardItemsCount() > 0;
    if (stepNum === 4) return this.wizard.bulkStockWizardStep() >= 2;
    return stepNum <= this.wizard.bulkStockWizardStep();
  }
}
