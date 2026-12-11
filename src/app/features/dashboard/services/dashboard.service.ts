import { Injectable, computed, inject, signal } from '@angular/core';
import { isOrderFullyDelivered } from '../../../core/domain';
import { AppStoreService } from '../../../core/state/app-store.service';
import { CariService } from '../../cari/cari.barrel';
import {
  computeCategorySpending,
  computeDashboardMetrics,
  computeDashboardStats,
  computeMonthlyTrends,
  computeOverdueSubcontractingWorks
} from '../logic/dashboard-metrics.utils';

export type DashboardDetailType = 'spend' | 'performance' | 'inventory' | 'suppliers' | 'urgent';
export type DashboardStreamTab =
  | 'siparisler'
  | 'fason'
  | 'talepler'
  | 'teklifler'
  | 'onaylar'
  | 'stoklar'
  | 'borclar';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly store = inject(AppStoreService);
  private readonly cariService = inject(CariService);

  readonly isDashboardDetailModalOpen = signal<boolean>(false);
  readonly dashboardDetailType = signal<DashboardDetailType>('spend');
  readonly dashboardStreamTab = signal<DashboardStreamTab>('siparisler');

  readonly monthlyTrends = computed(() => computeMonthlyTrends(this.store.siparisler()));

  readonly categorySpending = computed(() =>
    computeCategorySpending(this.store.siparisler(), this.store.stokKartlari())
  );

  readonly overdueSubcontractingWorks = computed(() =>
    computeOverdueSubcontractingWorks(this.store.subcontractingWorks())
  );

  readonly dashboardStats = computed(() =>
    computeDashboardStats(
      this.store.siparisler(),
      this.store.stoklar(),
      this.store.cariler(),
      this.store.requisitions(),
      this.cariService.cariStatements()
    )
  );

  readonly metrics = computed(() => computeDashboardMetrics(this.store.siparisler()));

  readonly bekleyenSiparislerList = computed(() =>
    this.store.siparisler().filter(o => !o.cancelled && !isOrderFullyDelivered(o))
  );

  readonly bekleyenFasonList = computed(() =>
    this.store.subcontractingWorks().filter(w => w.status !== 'TESLİM ALINDI' && w.status !== 'İPTAL')
  );

  readonly acikTaleplerList = computed(() =>
    this.store.requisitions().filter(r => r.status === 'Beklemede')
  );

  readonly onayBekleyenSiparislerList = computed(() =>
    this.store.plannedOrders().filter(p => p.stage === 'Onay Bekliyor')
  );

  openDashboardDetail(type: DashboardDetailType): void {
    this.dashboardDetailType.set(type);
    this.isDashboardDetailModalOpen.set(true);
  }

  closeDashboardDetail(): void {
    this.isDashboardDetailModalOpen.set(false);
  }
}
