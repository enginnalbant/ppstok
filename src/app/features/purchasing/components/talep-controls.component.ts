import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RequisitionsService } from '../services/requisitions.service';

@Component({
  selector: 'app-talep-controls',
  imports: [CommonModule, MatIconModule],
  templateUrl: './talep-controls.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TalepControlsComponent {
  readonly reqs = inject(RequisitionsService);
}
