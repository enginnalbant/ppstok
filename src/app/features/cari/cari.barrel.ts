import { CarilerTabComponent } from './components/cariler-tab.component';
import { CariHareketleriTabComponent } from './components/cari-hareketleri-tab.component';
import { CariBakiyeTabComponent } from './components/cari-bakiye-tab.component';
import { CariAnalizTabComponent } from './components/cari-analiz-tab.component';
import { MutabakatTabComponent } from './components/mutabakat-tab.component';
import { CariModalComponent } from './modals/cari-modal.component';
import { CariMovementModalComponent } from './modals/cari-movement-modal.component';

export {
  CarilerTabComponent,
  CariHareketleriTabComponent,
  CariBakiyeTabComponent,
  CariAnalizTabComponent,
  MutabakatTabComponent,
  CariModalComponent,
  CariMovementModalComponent
};

export { CariService } from './services/cari.service';
export { CariMovementsService } from './services/cari-movements.service';
export { MutabakatService } from './services/mutabakat.service';

export const CARI_FEATURE_COMPONENTS = [
  CarilerTabComponent,
  CariHareketleriTabComponent,
  CariBakiyeTabComponent,
  CariAnalizTabComponent,
  MutabakatTabComponent,
  CariModalComponent,
  CariMovementModalComponent
] as const;
