import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RequisitionsService } from '../services/requisitions.service';
import { AutoReorderTableComponent } from './auto-reorder-table.component';

@Component({
  selector: 'app-auto-reorder-modal',
  imports: [MatIconModule, AutoReorderTableComponent],
  templateUrl: './auto-reorder-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AutoReorderModalComponent {
  readonly reqs = inject(RequisitionsService);
}
