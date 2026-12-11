import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PlanlamaApprovalColumnsComponent } from './planlama-approval-columns.component';
import { PlanlamaDraftColumnComponent } from './planlama-draft-column.component';

@Component({
  selector: 'app-planlama-tab',
  imports: [PlanlamaDraftColumnComponent, PlanlamaApprovalColumnsComponent],
  templateUrl: './planlama-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlanlamaTabComponent {}
