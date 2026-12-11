import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { MissingStockGroup } from '../engines/stock-wizard-grouping.utils';
import { StockWizardService } from '../services/stock-wizard.service';

@Component({
  selector: 'app-stok-sihirbazi-missing-step',
  imports: [MatIconModule],
  templateUrl: './stok-sihirbazi-missing-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokSihirbaziMissingStepComponent {
  readonly wizard = inject(StockWizardService);
  readonly collapsedGroups = signal<Record<string, boolean>>({});
  readonly groupLimit = signal<number>(60);

  readonly visibleGroups = computed(() =>
    this.wizard.groupedMissingItems().slice(0, this.groupLimit())
  );

  isCollapsed(groupId: string): boolean {
    return this.collapsedGroups()[groupId] === true;
  }

  toggleCollapse(groupId: string): void {
    this.collapsedGroups.update(prev => ({ ...prev, [groupId]: !prev[groupId] }));
  }

  collapseAllVisible(): void {
    const next: Record<string, boolean> = {};
    for (const g of this.wizard.groupedMissingItems()) next[g.id] = true;
    this.collapsedGroups.set(next);
  }

  expandAllVisible(): void {
    this.collapsedGroups.set({});
  }

  showMoreGroups(): void {
    this.groupLimit.update(n => n + 100);
  }

  showAllGroups(): void {
    this.groupLimit.set(this.wizard.groupedMissingItems().length);
  }

  isGroupAllSelected(group: MissingStockGroup): boolean {
    return group.items.length > 0 && group.selectedCount === group.items.length;
  }

  isGroupPartial(group: MissingStockGroup): boolean {
    return group.selectedCount > 0 && group.selectedCount < group.items.length;
  }

  toggleGroupSelection(group: MissingStockGroup): void {
    this.wizard.setMissingGroupSelection(group.items, !this.isGroupAllSelected(group));
  }
}
