import { AisrpCameraStageComponent } from './components/aisrp-camera-stage.component';
import { AisrpCatalogManagerComponent } from './components/aisrp-catalog-manager.component';
import { AisrpEntryReportModalComponent } from './components/aisrp-entry-report-modal.component';
import { AisrpMultiScanListComponent } from './components/aisrp-multi-scan-list.component';
import { AisrpProductPopupComponent } from './components/aisrp-product-popup.component';
import { AisrpSearchGraphComponent } from './components/aisrp-search-graph.component';
import { AisrpTabComponent } from './components/aisrp-tab.component';

export {
  AisrpTabComponent,
  AisrpCameraStageComponent,
  AisrpMultiScanListComponent,
  AisrpProductPopupComponent,
  AisrpEntryReportModalComponent,
  AisrpSearchGraphComponent,
  AisrpCatalogManagerComponent
};

export const AISRP_FEATURE_COMPONENTS = [
  AisrpTabComponent,
  AisrpCameraStageComponent,
  AisrpMultiScanListComponent,
  AisrpProductPopupComponent,
  AisrpEntryReportModalComponent,
  AisrpSearchGraphComponent,
  AisrpCatalogManagerComponent
] as const;
