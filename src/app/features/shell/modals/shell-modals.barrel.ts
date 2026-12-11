import { CustomConfirmModalComponent } from './custom-confirm-modal.component';
import { PrintFasonComponent } from './print-fason.component';
import { PrintMutabakatComponent } from './print-mutabakat.component';
import { PrintPreviewModalComponent } from './print-preview-modal.component';
import { PrintSiparisComponent } from './print-siparis.component';

export {
  CustomConfirmModalComponent,
  PrintFasonComponent,
  PrintMutabakatComponent,
  PrintPreviewModalComponent,
  PrintSiparisComponent
};

export const SHELL_MODAL_COMPONENTS = [
  CustomConfirmModalComponent,
  PrintPreviewModalComponent,
  PrintSiparisComponent,
  PrintFasonComponent,
  PrintMutabakatComponent
] as const;
