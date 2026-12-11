import { IslerimTabComponent } from './components/islerim-tab.component';
import { ShipmentModalComponent } from './modals/shipment-modal.component';

export { IslerimTabComponent, ShipmentModalComponent };
export { PlanningWorkspaceService } from './services/planning-workspace.service';
export { TemplatesService } from './services/templates.service';
export { ShipmentsService } from './services/shipments.service';

export const ISLERIM_FEATURE_COMPONENTS = [
  IslerimTabComponent,
  ShipmentModalComponent
] as const;
