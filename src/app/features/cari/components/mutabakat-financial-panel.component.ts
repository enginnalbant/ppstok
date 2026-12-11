import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import type { CariStatement } from '../logic/cari-statements.utils';

@Component({
  selector: 'app-mutabakat-financial-panel',
  imports: [DecimalPipe],
  templateUrl: './mutabakat-financial-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MutabakatFinancialPanelComponent {
  readonly statement = input.required<CariStatement>();
}
