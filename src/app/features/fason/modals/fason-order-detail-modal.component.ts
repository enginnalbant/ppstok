import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-fason-order-detail-modal',
  imports: [MatIconModule],
  templateUrl: './fason-order-detail-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonOrderDetailModalComponent {
  readonly fason = inject(FasonService);
}
