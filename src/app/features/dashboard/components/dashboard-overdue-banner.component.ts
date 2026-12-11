import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import { FasonService } from '../../fason/fason.barrel';
import { PlanningWorkspaceService, ShipmentsService } from '../../islerim/islerim.barrel';
import {
  buildDashboardReminders,
  DashboardReminderCard,
  ReminderFilter
} from '../logic/dashboard-view.utils';
import { DashboardService } from '../services/dashboard.service';
import { DashboardKpiStripComponent } from './dashboard-kpi-strip.component';

@Component({
  selector: 'app-dashboard-overdue-banner',
  standalone: true,
  imports: [CommonModule, MatIconModule, DashboardKpiStripComponent],
  templateUrl: './dashboard-overdue-banner.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' }
})
export class DashboardOverdueBannerComponent {
  readonly dashboard = inject(DashboardService);
  readonly shipments = inject(ShipmentsService);
  readonly fason = inject(FasonService);
  readonly ui = inject(AppUiService);
  readonly planning = inject(PlanningWorkspaceService);

  readonly reminderFilter = signal<ReminderFilter>('all');

  readonly allReminders = computed(() =>
    buildDashboardReminders(
      this.shipments.overdueShipments(),
      this.dashboard.overdueSubcontractingWorks(),
      'all'
    )
  );

  readonly visibleReminders = computed(() =>
    buildDashboardReminders(
      this.shipments.overdueShipments(),
      this.dashboard.overdueSubcontractingWorks(),
      this.reminderFilter()
    )
  );

  readonly criticalReminderCount = computed(
    () => this.allReminders().filter(r => r.isCritical).length
  );

  markReminderDelivered(card: DashboardReminderCard): void {
    if (card.sourceShipment) this.shipments.markAsDelivered(card.sourceShipment);
    else if (card.sourceFason) this.fason.markAsDeliveredSubWork(card.sourceFason);
  }

  markAllRemindersDelivered(): void {
    for (const card of this.visibleReminders()) {
      this.markReminderDelivered(card);
    }
  }

  openAllShipments(): void {
    this.ui.activeTab.set('islerim');
    this.planning.islerimSubTab.set('sevkiyatlar');
  }
}
