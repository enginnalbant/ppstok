import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-subcontracting-manual-item-form',
  imports: [MatIconModule],
  templateUrl: './subcontracting-manual-item-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubcontractingManualItemFormComponent {
  readonly fason = inject(FasonService);
  readonly Math = Math;
}
