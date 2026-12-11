import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { InventoryService } from '../services/inventory.service';

@Component({
  selector: 'app-stok-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './stok-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokModalComponent {
  readonly inv = inject(InventoryService);
}
