import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-edit-subcontracting-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './edit-subcontracting-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EditSubcontractingModalComponent {
  readonly fason = inject(FasonService);
}
