import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { getItemNetPayable } from '../../../core/domain/order-math.utils';
import {
  getCleanOrderNotes,
  getOrderTotalNetPayable,
  getOrderTotalVat,
  getOrderTotalWithoutVat
} from '../../../core/domain/order-summary.utils';
import { Cari, Siparis, SiparisKalem } from '../../../models';

export interface PrintSiparisData {
  order: Siparis;
  cariName: string;
  cari?: Partial<Cari> | null;
}

@Component({
  selector: 'app-print-siparis',
  templateUrl: './print-siparis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PrintSiparisComponent {
  readonly data = input.required<PrintSiparisData>();

  getSiparisKalemKdvDahilToplam(it: SiparisKalem): number {
    return getItemNetPayable(it);
  }

  getOrderGrossTotal(order: Siparis): number {
    return getOrderTotalWithoutVat(order);
  }

  getOrderVatTotal(order: Siparis): number {
    return getOrderTotalVat(order);
  }

  getOrderNetTotal(order: Siparis): number {
    return getOrderTotalNetPayable(order);
  }

  getCleanOrderNotes(notes: string | null | undefined): string {
    return getCleanOrderNotes(notes);
  }
}
