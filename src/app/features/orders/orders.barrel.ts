import { CompletedOrdersTabComponent } from './components/completed-orders-tab.component';
import { SiparislerTabComponent } from './components/siparisler-tab.component';
import { DeliveryModalComponent } from './modals/delivery-modal.component';
import { OrderModalComponent } from './modals/order-modal.component';

export { OrdersService } from './services/orders.service';
export { OrderWizardService } from './services/order-wizard.service';
export { OrderFormService } from './services/order-form.service';
export { OrderDeliveryService } from './services/order-delivery.service';

export {
  SiparislerTabComponent,
  CompletedOrdersTabComponent,
  OrderModalComponent,
  DeliveryModalComponent
};

export const ORDERS_FEATURE_COMPONENTS = [
  SiparislerTabComponent,
  CompletedOrdersTabComponent,
  OrderModalComponent,
  DeliveryModalComponent
] as const;
