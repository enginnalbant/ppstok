import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { ApprovalWizardService, RequisitionsService } from '../../purchasing/purchasing.barrel';
import { DashboardService } from '../services/dashboard.service';
import { DashboardDetailPerformanceComponent } from './dashboard-detail-performance.component';

@Component({
  selector: 'app-dashboard-detail-modal',
  standalone: true,
  imports: [CommonModule, MatIconModule, DashboardDetailPerformanceComponent],
  templateUrl: './dashboard-detail-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardDetailModalComponent {
  readonly dashboard = inject(DashboardService);
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);
  readonly requisitions = inject(RequisitionsService);
  readonly approval = inject(ApprovalWizardService);

  openQuickPurchaseFromModal(stock: unknown): void {
    this.dashboard.closeDashboardDetail();
    this.requisitions.openQuickPurchase(stock);
  }
}
