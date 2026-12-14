import { AisrpCameraStageComponent } from './components/aisrp-camera-stage.component';
import { AisrpResultCardComponent } from './components/aisrp-result-card.component';
import { AisrpSearchGraphComponent } from './components/aisrp-search-graph.component';
import { AisrpSessionListComponent } from './components/aisrp-session-list.component';
import { AisrpTabComponent } from './components/aisrp-tab.component';

export {
  AisrpTabComponent,
  AisrpCameraStageComponent,
  AisrpResultCardComponent,
  AisrpSessionListComponent,
  AisrpSearchGraphComponent
};

export const AISRP_FEATURE_COMPONENTS = [
  AisrpTabComponent,
  AisrpCameraStageComponent,
  AisrpResultCardComponent,
  AisrpSessionListComponent,
  AisrpSearchGraphComponent
] as const;
