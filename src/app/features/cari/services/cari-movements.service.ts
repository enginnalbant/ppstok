import { Injectable, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Cari, CariMovement } from '../../../models';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { buildCariActivities } from '../logic/cari-activities.utils';
import { filterAndEnrichCariActivities } from '../logic/cari-activity-filter.utils';
import {
  computeCariReportingSummary,
  computeCariTrendAnalysis,
  getSevenDaysIsoDate
} from '../logic/cari-analytics.utils';
import { resolveCariMovementDirection } from '../logic/cari-statements.utils';
import { CariService } from './cari.service';

@Injectable({ providedIn: 'root' })
export class CariMovementsService {
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);
  private readonly cariService = inject(CariService);

  readonly cariMovementCariIdFilter = this.ui.cariMovementCariIdFilter;
  readonly cariMovementStartDateFilter = signal<string>('');
  readonly cariMovementEndDateFilter = signal<string>('');
  readonly cariMovementSearchQuery = signal<string>('');
  readonly cariMovementTypeFilter = signal<string>('ALL');
  readonly cariMovementVadeFilter = signal<string>('ALL');
  readonly isCariMovementModalOpen = signal<boolean>(false);

  readonly cariMovementForm = new FormGroup({
    id: new FormControl(''),
    cariId: new FormControl('', Validators.required),
    date: new FormControl('', Validators.required),
    dueDate: new FormControl(''),
    type: new FormControl<string>('ALIŞ FATURASI', Validators.required),
    amount: new FormControl<number | null>(0, [Validators.required, Validators.min(0.01)]),
    currency: new FormControl<'₺' | '$' | '€'>('₺', Validators.required),
    description: new FormControl('', Validators.required),
    documentNo: new FormControl('', Validators.required)
  });

  readonly filteredCariActivities = computed(() => {
    const raw = buildCariActivities(
      this.store.cariMovements(),
      this.store.siparisler(),
      this.store.subcontractingWorks(),
      (code, name) => this.store.getProductUnit(code, name)
    );
    return filterAndEnrichCariActivities(
      raw,
      this.store.cariler(),
      {
        cariId: this.cariMovementCariIdFilter(),
        query: this.cariMovementSearchQuery(),
        startDate: this.cariMovementStartDateFilter(),
        endDate: this.cariMovementEndDateFilter(),
        typeFilter: this.cariMovementTypeFilter(),
        vadeFilter: this.cariMovementVadeFilter()
      },
      this.ui.todayIsoDate,
      getSevenDaysIsoDate()
    );
  });

  readonly filteredCariMovements = this.filteredCariActivities;

  readonly cariReportingSummary = computed(() =>
    computeCariReportingSummary(
      this.filteredCariActivities(),
      this.ui.todayIsoDate,
      getSevenDaysIsoDate()
    )
  );

  readonly cariTrendAnalysis = computed(() => computeCariTrendAnalysis(this.filteredCariActivities()));

  readonly selectedFilterCari = computed(() => {
    const id = this.cariMovementCariIdFilter();
    return id ? this.store.cariler().find(c => c.id === id) || null : null;
  });

  readonly selectedFilterStatement = computed(() => {
    const id = this.cariMovementCariIdFilter();
    return id ? this.cariService.allCariStatements().find(s => s.id === id) || null : null;
  });

  openCariMovementModal(presetCariId?: string): void {
    if (presetCariId !== undefined) {
      this.cariMovementCariIdFilter.set(presetCariId);
    }
    const todayStr = this.ui.todayIsoDate;
    const randNo = Math.floor(100000 + Math.random() * 900000);
    const docNo = `FAT-${new Date().getFullYear()}-${randNo}`;

    this.cariMovementForm.reset({
      id: '',
      cariId: this.cariMovementCariIdFilter() || '',
      date: todayStr,
      dueDate: todayStr,
      type: 'ALIŞ FATURASI',
      amount: 0,
      currency: '₺',
      description: '',
      documentNo: docNo
    });

    this.isCariMovementModalOpen.set(true);
  }

  closeCariMovementModal(): void {
    this.isCariMovementModalOpen.set(false);
  }

  async confirmAddCariMovement(): Promise<void> {
    if (this.cariMovementForm.invalid) {
      this.cariMovementForm.markAllAsTouched();
      return;
    }

    const val = this.cariMovementForm.getRawValue();
    const todayStr = this.ui.todayIsoDate;
    const type = val.type!;

    const move: CariMovement = {
      id: 'cm_' + Date.now().toString(),
      cariId: val.cariId!,
      date: val.date || todayStr,
      dueDate: val.dueDate || val.date || todayStr,
      type,
      amount: Number(val.amount || 0),
      currency: val.currency || '₺',
      description: val.description || '',
      documentNo: val.documentNo || '',
      direction: resolveCariMovementDirection(type)
    };

    await this.store.db.saveCariHareketi(move);
    this.isCariMovementModalOpen.set(false);
    alert('Cari hareket kaydı başarıyla eklendi.');
  }

  deleteCariMovement(id: string): void {
    this.ui.showConfirm(
      'Cari Hareketi Sil',
      'Bu cari hareketi silmek istediğinizden emin misiniz?',
      async () => {
        await this.store.db.deleteCariHareketi(id);
      }
    );
  }

  viewCariMovementsByCari(cari: Cari, event?: Event): void {
    event?.stopPropagation();
    this.viewCariMovementsById(cari.id);
  }

  viewCariMovementsById(cariId: string): void {
    this.cariMovementCariIdFilter.set(cariId);
    this.ui.activeTab.set('cari_hareketleri');
  }

  resetFilters(): void {
    this.cariMovementCariIdFilter.set('');
    this.cariMovementSearchQuery.set('');
    this.cariMovementTypeFilter.set('ALL');
    this.cariMovementVadeFilter.set('ALL');
  }
}
