import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InventoryDashboardService } from '../../services/inventory-dashboard.service';
import { InventoryEngineService } from '../../services/inventory-engine.service';
import { InventoryService } from '../../services/inventory.service';

@Component({
  selector: 'app-inv-settings-view',
  imports: [FormsModule],
  templateUrl: './inv-settings-view.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvSettingsViewComponent {
  readonly engine = inject(InventoryEngineService);
  readonly dash = inject(InventoryDashboardService);
  readonly inv = inject(InventoryService);

  async updateField<K extends keyof ReturnType<InventoryEngineService['settings']>>(
    key: K,
    value: ReturnType<InventoryEngineService['settings']>[K]
  ): Promise<void> {
    const current = this.engine.settings();
    await this.engine.updateSettings({ ...current, [key]: value });
  }
}
