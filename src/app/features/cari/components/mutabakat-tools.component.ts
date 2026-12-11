import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import type { CariStatement } from '../logic/cari-statements.utils';
import { MutabakatService } from '../services/mutabakat.service';

@Component({
  selector: 'app-mutabakat-tools',
  imports: [DatePipe, DecimalPipe, MatIconModule],
  templateUrl: './mutabakat-tools.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MutabakatToolsComponent {
  readonly Math = Math;
  readonly statement = input.required<CariStatement>();
  readonly host = input<any>();
  readonly mutabakat = inject(MutabakatService);
}
