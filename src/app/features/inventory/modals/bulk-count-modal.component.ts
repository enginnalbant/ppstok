import { DecimalPipe, UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { BulkCountService } from '../services/bulk-count.service';

@Component({
  selector: 'app-bulk-count-modal',
  imports: [DecimalPipe, UpperCasePipe, MatIconModule],
  templateUrl: './bulk-count-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BulkCountModalComponent {
  readonly bulkCount = inject(BulkCountService);
}
