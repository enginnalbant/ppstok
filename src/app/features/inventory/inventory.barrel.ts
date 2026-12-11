import { StokAnalizTabComponent } from './components/stok-analiz-tab.component';
import { StokRaporlariTabComponent } from './components/stok-raporlari-tab.component';
import { StokSihirbaziTabComponent } from './components/stok-sihirbazi-tab.component';
import { StoklarTabComponent } from './components/stoklar-tab.component';
import { BulkCountModalComponent } from './modals/bulk-count-modal.component';
import { BulkTaggingModalComponent } from './modals/bulk-tagging-modal.component';
import { StockMovementsPopupModalComponent } from './modals/stock-movements-popup-modal.component';
import { StockWizardModalComponent } from './modals/stock-wizard-modal.component';
import { StokHareketiModalComponent } from './modals/stok-hareketi-modal.component';
import { StokModalComponent } from './modals/stok-modal.component';

export {
  StoklarTabComponent,
  StokRaporlariTabComponent,
  StokSihirbaziTabComponent,
  StokAnalizTabComponent,
  StockWizardModalComponent,
  StokModalComponent,
  BulkCountModalComponent,
  StockMovementsPopupModalComponent,
  BulkTaggingModalComponent,
  StokHareketiModalComponent
};

export { InventoryService } from './services/inventory.service';
export { StockMovementsService } from './services/stock-movements.service';
export { StockWizardService } from './services/stock-wizard.service';
export { BulkCountService } from './services/bulk-count.service';
export { InventoryEngineService } from './services/inventory-engine.service';
export { InventoryCatalogService } from './services/inventory-catalog.service';
export { InventoryDashboardService } from './services/inventory-dashboard.service';
export { InventoryEventBusService } from './events/inventory-event-bus.service';
export { BarcodeScannerService } from './services/barcode-scanner.service';
export { StockMovementWizardService } from './services/stock-movement-wizard.service';

export const INVENTORY_FEATURE_COMPONENTS = [
  StoklarTabComponent,
  StokRaporlariTabComponent,
  StokSihirbaziTabComponent,
  StokAnalizTabComponent,
  StockWizardModalComponent,
  StokModalComponent,
  BulkCountModalComponent,
  StockMovementsPopupModalComponent,
  BulkTaggingModalComponent,
  StokHareketiModalComponent
] as const;
