import { FasonTabComponent } from './components/fason-tab.component';
import { SubcontractingModalComponent } from './modals/subcontracting-modal.component';
import { EditSubcontractingModalComponent } from './modals/edit-subcontracting-modal.component';
import { FasonOrderDetailModalComponent } from './modals/fason-order-detail-modal.component';
import { ReceiveSubcontractingModalComponent } from './modals/receive-subcontracting-modal.component';
import { PriceListWizardModalComponent } from './modals/price-list-wizard-modal.component';

export const FASON_FEATURE_COMPONENTS = [
  FasonTabComponent,
  SubcontractingModalComponent,
  EditSubcontractingModalComponent,
  FasonOrderDetailModalComponent,
  ReceiveSubcontractingModalComponent,
  PriceListWizardModalComponent
] as const;

export { FasonService } from './services/fason.service';
export { FasonPricingService } from './services/fason-pricing.service';
