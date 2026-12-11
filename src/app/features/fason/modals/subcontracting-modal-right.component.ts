import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-subcontracting-modal-right',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './subcontracting-modal-right.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubcontractingModalRightComponent {
  readonly fason = inject(FasonService);
}
