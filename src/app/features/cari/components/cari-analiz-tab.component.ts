import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CariAnalizStatsComponent } from './cari-analiz-stats.component';
import { CariAnalizWorkspaceComponent } from './cari-analiz-workspace.component';

@Component({
  selector: 'app-cari-analiz-tab',
  imports: [CariAnalizStatsComponent, CariAnalizWorkspaceComponent],
  templateUrl: './cari-analiz-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CariAnalizTabComponent {}
