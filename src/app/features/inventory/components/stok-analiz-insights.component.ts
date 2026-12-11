import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { IntelligenceInsight } from '../../../models';
import { InventoryDashboardService } from '../services/inventory-dashboard.service';
import { InventoryService } from '../services/inventory.service';

export interface AnalysisAlertRow {
  id: string;
  title: string;
  detail: string;
  actionLabel: string;
  icon: string;
  iconBg: string;
  actionKind: 'talep' | 'planlama' | 'cari' | 'inspect';
  partId?: string;
}

@Component({
  selector: 'app-stok-analiz-insights',
  imports: [MatIconModule],
  templateUrl: './stok-analiz-insights.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StokAnalizInsightsComponent {
  readonly inv = inject(InventoryService);
  readonly dash = inject(InventoryDashboardService);
  readonly ui = inject(AppUiService);
  readonly host = input<any>();
  readonly query = input<string>('');

  readonly alertRows = computed<AnalysisAlertRow[]>(() => {
    const q = this.query().trim().toLowerCase();
    const partByCode = new Map(this.dash.activeParts().map(p => [p.productCode, p.id]));
    const rows: AnalysisAlertRow[] = this.dash.intelligenceInsights().slice(0, 4).map((ins: IntelligenceInsight) => {
      const partId = ins.entityCode ? partByCode.get(ins.entityCode) : undefined;
      const isCrit = ins.severity === 'critical';
      const isWarn = ins.severity === 'warning';
      return {
        id: ins.id,
        title: ins.title,
        detail: `${ins.explanation} (${ins.metricText})`,
        actionLabel: isCrit ? 'Talebe Git' : partId ? 'İncele' : 'Sipariş Aç',
        icon: isCrit ? 'warning_amber' : isWarn ? 'trending_up' : 'insights',
        iconBg: isCrit ? 'bg-amber-50 text-amber-600 border-amber-200' : isWarn ? 'bg-indigo-50 text-indigo-600 border-indigo-200' : 'bg-emerald-50 text-emerald-600 border-emerald-200',
        actionKind: isCrit ? 'talep' : partId ? 'inspect' : 'planlama',
        partId
      };
    });

    const slow = this.dash.analyticsReport().slowMovingParts[0];
    if (slow && rows.length < 5) {
      const slowPartId = partByCode.get(slow.productCode);
      rows.push({
        id: `slow_${slow.productCode}`,
        title: 'Atıl Stok Riski (Hareketsiz)',
        detail: `${slow.productCode} · ${slow.productName} son dönemde çıkış görmedi (${slow.onHand} adet).`,
        actionLabel: 'İncele',
        icon: 'inventory_2',
        iconBg: 'bg-slate-100 text-slate-600 border-slate-200',
        actionKind: slowPartId ? 'inspect' : 'planlama',
        partId: slowPartId
      });
    }

    rows.push({
      id: 'supplier_fulfillment',
      title: 'Tedarikçi Karşılama & Risk',
      detail: `Mal kabul kayıtlarına göre sipariş karşılama oranı %${this.inv.fulfillmentRatio()} seviyesinde.`,
      actionLabel: 'Cari Performans',
      icon: 'verified_user',
      iconBg: 'bg-sky-50 text-sky-600 border-sky-200',
      actionKind: 'cari'
    });

    return q ? rows.filter(r => r.title.toLowerCase().includes(q) || r.detail.toLowerCase().includes(q)) : rows.slice(0, 5);
  });

  triggerAction(row: AnalysisAlertRow): void {
    if (row.actionKind === 'inspect' && row.partId) {
      this.dash.openInspect(row.partId);
      return;
    }
    if (row.actionKind === 'talep') { this.ui.activeTab.set('talep_listesi'); return; }
    if (row.actionKind === 'cari') { this.ui.activeTab.set('cari_analiz'); return; }
    this.ui.activeTab.set('planlama');
  }
}
