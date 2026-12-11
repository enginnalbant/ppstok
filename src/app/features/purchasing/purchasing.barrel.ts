import { PlanlamaTabComponent } from './components/planlama-tab.component';
import { TalepListesiTabComponent } from './components/talep-listesi-tab.component';
import { ApprovalWizardModalComponent } from './modals/approval-wizard-modal.component';
import { AutoReorderModalComponent } from './modals/auto-reorder-modal.component';
import { PlannedModalComponent } from './modals/planned-modal.component';
import { PlanningWizardModalComponent } from './modals/planning-wizard-modal.component';
import { QuoteWizardModalComponent } from './modals/quote-wizard-modal.component';
import { RequisitionCriticalModalComponent } from './modals/requisition-critical-modal.component';
import { RequisitionDetailModalComponent } from './modals/requisition-detail-modal.component';
import { RequisitionModalComponent } from './modals/requisition-modal.component';
import { RequisitionStatsModalComponent } from './modals/requisition-stats-modal.component';

export { ApprovalWizardService } from './services/approval-wizard.service';
export { PlannedOrdersService } from './services/planned-orders.service';
export { QuoteWizardService } from './services/quote-wizard.service';
export { RequisitionsService } from './services/requisitions.service';

export const PURCHASING_FEATURE_COMPONENTS = [
  TalepListesiTabComponent,
  PlanlamaTabComponent,
  RequisitionStatsModalComponent,
  RequisitionCriticalModalComponent,
  RequisitionDetailModalComponent,
  AutoReorderModalComponent,
  PlanningWizardModalComponent,
  PlannedModalComponent,
  RequisitionModalComponent,
  ApprovalWizardModalComponent,
  QuoteWizardModalComponent
] as const;
