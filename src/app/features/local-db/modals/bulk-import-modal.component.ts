import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { BulkImportService } from '../services/bulk-import.service';

@Component({
  selector: 'app-bulk-import-modal',
  imports: [MatIconModule],
  templateUrl: './bulk-import-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BulkImportModalComponent {
  readonly bulkImport = inject(BulkImportService);
}
