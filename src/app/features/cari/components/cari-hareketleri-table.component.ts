import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import { getCariActivityPillClass } from '../logic/cari-view-helpers.utils';
import { CariMovementsService } from '../services/cari-movements.service';

@Component({
  selector: 'app-cari-hareketleri-table',
  imports: [CurrencyPipe, DatePipe, MatIconModule],
  templateUrl: './cari-hareketleri-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariHareketleriTableComponent {
  readonly Math = Math;
  readonly host = input<any>();
  readonly store = inject(AppStoreService);
  readonly ui = inject(AppUiService);
  readonly movements = inject(CariMovementsService);

  pillClass(type: string): string {
    return getCariActivityPillClass(type);
  }

  getCariDisplayName(cariId: string): string {
    const found = this.store.cariler().find(x => x.id === cariId);
    return found ? found.name : 'Bilinmeyen Cari';
  }

  goToOrder(documentNo: string): void {
    this.ui.activeTab.set('siparisler');
    this.host()?.searchQuery?.set(documentNo);
  }
}
