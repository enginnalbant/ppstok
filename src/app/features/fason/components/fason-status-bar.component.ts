import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-fason-status-bar',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './fason-status-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonStatusBarComponent {
  readonly fason = inject(FasonService);
}
