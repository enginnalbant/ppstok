import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-receive-subcontracting-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './receive-subcontracting-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReceiveSubcontractingModalComponent {
  readonly fason = inject(FasonService);
}
