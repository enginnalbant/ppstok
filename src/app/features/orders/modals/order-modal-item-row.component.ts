import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { SiparisKalem } from '../../../models';
import { getItemNetPayable, getItemVatAmount } from '../../../core/domain/order-math.utils';
import { OrderFormService } from '../services/order-form.service';

@Component({
  selector: 'tr[appOrderModalItemRow]',
  imports: [DecimalPipe, MatIconModule],
  templateUrl: './order-modal-item-row.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OrderModalItemRowComponent {
  readonly item = input.required<Partial<SiparisKalem>>();
  readonly idx = input.required<number>();
  readonly form = inject(OrderFormService);

  readonly getItemVatAmount = getItemVatAmount;
  readonly getItemNetPayable = getItemNetPayable;
}
