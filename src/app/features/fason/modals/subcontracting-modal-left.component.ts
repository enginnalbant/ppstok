import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';
import { SubcontractingManualItemFormComponent } from './subcontracting-manual-item-form.component';

@Component({
  selector: 'app-subcontracting-modal-left',
  imports: [MatIconModule, SubcontractingManualItemFormComponent],
  templateUrl: './subcontracting-modal-left.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubcontractingModalLeftComponent {
  readonly fason = inject(FasonService);
}
