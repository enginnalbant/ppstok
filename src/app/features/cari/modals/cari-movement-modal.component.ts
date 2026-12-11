import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AppStoreService } from '../../../core/state/app-store.service';
import { resolveCariMovementDirection } from '../logic/cari-statements.utils';
import { CariMovementsService } from '../services/cari-movements.service';

export interface CariQuickMovementType {
  value: string;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-cari-movement-modal',
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './cari-movement-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariMovementModalComponent {
  readonly store = inject(AppStoreService);
  readonly movements = inject(CariMovementsService);

  readonly quickTypes: readonly CariQuickMovementType[] = [
    { value: 'ALIŞ FATURASI', label: 'Alış Faturası', icon: 'receipt_long' },
    { value: 'ÖDEME', label: 'Ödeme', icon: 'payments' },
    { value: 'TAHSİLAT', label: 'Tahsilat', icon: 'account_balance_wallet' },
    { value: 'FASON İŞ', label: 'Fason İş', icon: 'precision_manufacturing' },
    { value: 'SATIŞ FATURASI', label: 'Satış Faturası', icon: 'request_quote' },
    { value: 'İADE', label: 'İade', icon: 'assignment_return' },
    { value: 'İSKONTO', label: 'İskonto', icon: 'sell' },
    { value: 'ALACAK DEKONTU', label: 'Alacak Dek.', icon: 'add_circle' },
    { value: 'BORÇ DEKONTU', label: 'Borç Dek.', icon: 'remove_circle' }
  ];

  selectType(type: string): void {
    this.movements.cariMovementForm.patchValue({ type });
  }

  selectedType(): string {
    return this.movements.cariMovementForm.controls.type.value || 'ALIŞ FATURASI';
  }

  isCreditType(type = this.selectedType()): boolean {
    return resolveCariMovementDirection(type) === 'A';
  }
}
