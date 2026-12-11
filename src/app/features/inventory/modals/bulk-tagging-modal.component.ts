import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { InventoryService } from '../services/inventory.service';

@Component({
  selector: 'app-bulk-tagging-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './bulk-tagging-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BulkTaggingModalComponent {
  readonly inv = inject(InventoryService);
}
