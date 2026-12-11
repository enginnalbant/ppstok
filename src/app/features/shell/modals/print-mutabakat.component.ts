import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Cari, MutabakatRecord } from '../../../models';

export interface PrintMutabakatData {
  record: MutabakatRecord;
  cariName: string;
  cari?: Partial<Cari> | null;
}

@Component({
  selector: 'app-print-mutabakat',
  templateUrl: './print-mutabakat.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PrintMutabakatComponent {
  readonly data = input.required<PrintMutabakatData>();
}
