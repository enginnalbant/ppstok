import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { CariStatement } from '../logic/cari-statements.utils';
import { CariMovementsService } from '../services/cari-movements.service';
import { MutabakatService } from '../services/mutabakat.service';

@Component({
  selector: 'app-mutabakat-detail-header',
  imports: [MatIconModule],
  templateUrl: './mutabakat-detail-header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MutabakatDetailHeaderComponent {
  readonly statement = input.required<CariStatement>();
  readonly mutabakat = inject(MutabakatService);
  readonly movements = inject(CariMovementsService);
}
