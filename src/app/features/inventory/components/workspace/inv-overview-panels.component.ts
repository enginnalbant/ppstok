import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AppUiService, type AppTab } from '../../../../core/state/app-ui.service';
import type { InventoryDomainEvent } from '../../../../models';
import { buildCriticalForecastRows, mapEventStreamMeta } from '../../engines/overview-metrics.utils';
import { InventoryEventBusService } from '../../events/inventory-event-bus.service';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InvOverviewSecondaryComponent } from './inv-overview-secondary.component';

@Component({
  selector: 'app-inv-overview-panels',
  imports: [DecimalPipe, InvOverviewSecondaryComponent],
  templateUrl: './inv-overview-panels.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvOverviewPanelsComponent {
  readonly dash = inject(InventoryDashboardService);
  readonly eventBus = inject(InventoryEventBusService);
  private readonly ui = inject(AppUiService);

  readonly criticalRows = computed(() =>
    buildCriticalForecastRows(this.dash.criticalSummaries(), this.dash.activeParts(), this.dash.unifiedLedger(), 6)
  );

  readonly liveStreamItems = computed(() => {
    const bus = this.eventBus.events();
    const events: InventoryDomainEvent[] = bus.length > 0
      ? bus.slice(0, 6)
      : this.dash.unifiedLedger().slice(0, 6).map(l => ({
        id: l.id,
        type: l.operationType === 'RECEIVE' ? 'StockReceived' : l.operationType === 'ISSUE' ? 'StockIssued' : l.operationType === 'TRANSFER' ? 'StockTransferred' : 'StockAdjusted',
        producer: 'ledger',
        timestamp: l.timestamp,
        entityId: l.partId,
        entityCode: l.productCode,
        summary: `${l.productCode} (${l.productName}) · ${l.quantityDelta >= 0 ? '+' : ''}${l.quantityDelta} adet`,
        actor: l.actor || 'Sistem',
        severity: l.quantityDelta < 0 ? 'warning' : 'success'
      }));
    return events.map(ev => ({ ev, meta: mapEventStreamMeta(ev) }));
  });

  isWidgetVisible(id: string): boolean {
    return this.dash.visibleWidgets().some(w => w.id === id);
  }

  openModule(tab: AppTab): void {
    this.ui.activeTab.set(tab);
  }
}
