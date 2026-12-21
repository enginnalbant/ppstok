import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { OrderFormService } from '../services/order-form.service';
import { OrderModalFooterComponent } from './order-modal-footer.component';
import { OrderModalGeneralComponent } from './order-modal-general.component';
import { OrderModalItemsComponent } from './order-modal-items.component';

@Component({
  selector: 'app-order-modal',
  imports: [
    MatIconModule,
    OrderModalGeneralComponent,
    OrderModalItemsComponent,
    OrderModalFooterComponent
  ],
  templateUrl: './order-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OrderModalComponent {
  readonly form = inject(OrderFormService);

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.form.isOrderModalOpen()) this.form.isOrderModalOpen.set(false);
  }
}
