import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-auto-reorder-table',
  imports: [CommonModule, MatIconModule],
  templateUrl: './auto-reorder-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AutoReorderTableComponent {
  readonly reqs = inject(RequisitionsService);
}
