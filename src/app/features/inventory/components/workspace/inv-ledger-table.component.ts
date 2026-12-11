import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import type { InventoryLedgerEntry } from '../../../../models';

@Component({
  selector: 'app-inv-ledger-table',
  imports: [DecimalPipe],
  templateUrl: './inv-ledger-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvLedgerTableComponent {
  readonly entries = input.required<InventoryLedgerEntry[]>();
  readonly inspectedEntry = signal<InventoryLedgerEntry | null>(null);
}
