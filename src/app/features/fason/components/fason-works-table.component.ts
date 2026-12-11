import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FasonService } from '../services/fason.service';

@Component({
  selector: 'app-fason-works-table',
  imports: [MatIconModule],
  templateUrl: './fason-works-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FasonWorksTableComponent {
  readonly fason = inject(FasonService);
}
