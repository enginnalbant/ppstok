import { Injectable, computed, signal } from '@angular/core';
import type {
  PiPortAuditFlag,
  PiPortClassification,
  PiPortCsvRowInput,
  PiPortDeepBreakdownRow,
  PiPortSummaryRow
} from '../../models';
import {
  buildPortDeepBreakdown,
  classifyPortPilatesBatch,
  detectPortCatalogAnomalies,
  formatPortCsvOutput,
  parsePortCsvText,
  summarizePortTaxonomy
} from '../domain/product-intelligence';

@Injectable({ providedIn: 'root' })
export class PiPortCatalogService {
  readonly rows = signal<PiPortClassification[]>([]);
  readonly loading = signal<boolean>(false);
  readonly loadedLabel = signal<string>('');
  readonly error = signal<string | null>(null);

  readonly summaryRows = computed<PiPortSummaryRow[]>(() => summarizePortTaxonomy(this.rows()));
  readonly deepBreakdown = computed<PiPortDeepBreakdownRow[]>(() => buildPortDeepBreakdown(this.rows()));
  readonly auditFlags = computed<PiPortAuditFlag[]>(() => detectPortCatalogAnomalies(this.rows()));

  readonly stats = computed(() => {
    const items = this.rows();
    return {
      total: items.length,
      stocked: items.filter(r => r.anaDepoQty !== 0).length,
      negative: items.filter(r => r.anaDepoQty < 0).length,
      highConfidence: items.filter(r => r.confidenceBand === 'HIGH').length,
      needsReview: items.filter(r => r.confidenceBand !== 'HIGH').length,
      anomalyCount: this.auditFlags().length
    };
  });

  classifyItems(items: PiPortCsvRowInput[], sourceLabel = 'Mevcut Stok Kataloğu'): number {
    this.error.set(null);
    const classified = classifyPortPilatesBatch(items);
    this.rows.set(classified);
    this.loadedLabel.set(sourceLabel);
    return classified.length;
  }

  classifyRawCsv(raw: string, sourceLabel = 'Yüklenen CSV/TSV'): number {
    const parsed: PiPortCsvRowInput[] = parsePortCsvText(raw).map(p => ({
      id: p.id,
      stockCode: p.stockCode,
      productName: p.productName,
      anaDepoQty: p.anaDepoQty
    }));
    return this.classifyItems(parsed, sourceLabel);
  }

  async loadDefaultPortCatalog(fallbackItems?: PiPortCsvRowInput[]): Promise<number> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const resp = await fetch('/assets/aistudio/Stok_Kategorili_Liste_f2843d45.csv');
      if (resp.ok) {
        const text = await resp.text();
        return this.classifyRawCsv(text, 'Port Pilates Gerçek Katalog (2.439 Kalem)');
      }
      if (fallbackItems && fallbackItems.length > 0) {
        return this.classifyItems(fallbackItems, `Canlı Mağaza Stok Kataloğu (${fallbackItems.length} Kalem)`);
      }
      throw new Error(`HTTP ${resp.status}`);
    } catch (err) {
      if (fallbackItems && fallbackItems.length > 0) {
        return this.classifyItems(fallbackItems, `Canlı Mağaza Stok Kataloğu (${fallbackItems.length} Kalem)`);
      }
      this.error.set(err instanceof Error ? err.message : 'Katalog yüklenemedi');
      return 0;
    } finally {
      this.loading.set(false);
    }
  }

  exportClassifiedCsv(): string {
    return formatPortCsvOutput(this.rows());
  }

  clear(): void {
    this.rows.set([]);
    this.loadedLabel.set('');
  }
}
