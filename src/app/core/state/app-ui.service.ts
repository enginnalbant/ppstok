import { Injectable, inject, signal } from '@angular/core';
import { MutabakatRecord, Siparis } from '../../models';
import { AppStoreService } from './app-store.service';

export type AppTab =
  | 'dashboard'
  | 'siparisler'
  | 'completed_orders'
  | 'planlama'
  | 'talep_listesi'
  | 'stoklar'
  | 'stok_raporlari'
  | 'stok_analiz'
  | 'stok_sihirbazi'
  | 'cariler'
  | 'cari_hareketleri'
  | 'cari_bakiye'
  | 'cari_analiz'
  | 'mutabakat'
  | 'fason'
  | 'mal_kabul'
  | 'araclar'
  | 'islerim'
  | 'ai_asistan'
  | 'ai_kategorizasyon'
  | 'aisrp_scanner';

export interface CustomConfirmState {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  onConfirm: (() => void) | null;
}

const DEFAULT_CONFIRM: CustomConfirmState = {
  isOpen: false,
  title: '',
  message: '',
  confirmText: 'Evet, Sil',
  cancelText: 'Vazgeç',
  onConfirm: null
};

@Injectable({ providedIn: 'root' })
export class AppUiService {
  private readonly store = inject(AppStoreService);
  private resizeListener?: () => void;

  readonly activeTab = signal<AppTab>('dashboard');
  readonly isMobileMenuOpen = signal<boolean>(false);
  readonly isSidebarCollapsed = signal<boolean>(false);
  readonly globalSearchQuery = signal<string>('');
  readonly isMobile = signal<boolean>(typeof window !== 'undefined' ? window.innerWidth < 1024 : false);

  readonly isSatinalmaMenuExpanded = signal<boolean>(true);
  readonly isStoklarMenuExpanded = signal<boolean>(true);
  readonly isCarilerMenuExpanded = signal<boolean>(true);
  readonly isPlanlamaMenuExpanded = signal<boolean>(true);
  readonly isAraclarMenuExpanded = signal<boolean>(true);

  readonly customConfirmState = signal<CustomConfirmState>({ ...DEFAULT_CONFIRM });
  readonly activePrintType = signal<'siparis' | 'fason' | 'mutabakat' | null>(null);
  readonly activePrintData = signal<any>(null);

  // Cross-tab navigation filters
  readonly stockMovementProductCodeFilter = signal<string>('');
  readonly cariMovementCariIdFilter = signal<string>('');

  get todayTurkishDate(): string {
    return new Date().toLocaleDateString('tr-TR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  get todayIsoDate(): string {
    return new Date().toISOString().split('T')[0];
  }

  initResizeListener(onResize?: () => void): void {
    if (typeof window === 'undefined' || this.resizeListener) return;
    this.resizeListener = () => {
      this.isMobile.set(window.innerWidth < 1024);
      if (window.innerWidth >= 1024) this.isMobileMenuOpen.set(false);
      onResize?.();
    };
    window.addEventListener('resize', this.resizeListener);
  }

  destroyResizeListener(): void {
    if (this.resizeListener && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.resizeListener);
      this.resizeListener = undefined;
    }
  }

  showConfirm(
    title: string,
    message: string,
    onConfirm: () => void,
    confirmText = 'Evet, Sil',
    cancelText = 'Vazgeç'
  ): void {
    this.customConfirmState.set({ isOpen: true, title, message, confirmText, cancelText, onConfirm });
  }

  handleCustomConfirm(): void {
    const state = this.customConfirmState();
    if (state.onConfirm) state.onConfirm();
    this.closeCustomConfirm();
  }

  closeCustomConfirm(): void {
    this.customConfirmState.set({ ...DEFAULT_CONFIRM });
  }

  printPurchaseOrder(order: Siparis, event?: Event): void {
    event?.stopPropagation();
    const cari = this.store.cariler().find(c => c.id === order.cariId);
    this.activePrintData.set({ order, cariName: cari ? cari.name : 'Bilinmeyen Cari', cari });
    this.activePrintType.set('siparis');
  }

  printMutabakatRecord(record: MutabakatRecord, event?: Event): void {
    event?.stopPropagation();
    const cari = this.store.cariler().find(c => c.id === record.cariId);
    this.activePrintData.set({ record, cariName: cari ? cari.name : 'Bilinmeyen Cari', cari });
    this.activePrintType.set('mutabakat');
  }

  printCariMutabakat(statement: any, event?: Event): void {
    event?.stopPropagation();
    let record = this.store.mutabakatRecords().find(r => r.cariId === statement.id);
    if (!record) {
      record = {
        id: 'tmp-mutabakat-' + statement.id,
        cariId: statement.id,
        period: this.todayIsoDate.slice(0, 7),
        ourBalance: statement.totalBalance,
        supplierBalance: statement.totalBalance,
        status: 'MUTABIK',
        notes: 'Sistem tarafından otomatik oluşturulan mutabakat mektubu.',
        updateDate: this.todayIsoDate
      };
    }
    this.printMutabakatRecord(record);
  }

  closePrintModal(): void {
    this.activePrintType.set(null);
    this.activePrintData.set(null);
  }

  triggerPrint(): void {
    window.print();
  }
}
