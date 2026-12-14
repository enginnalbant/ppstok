import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AisrpPlatformService } from '../../../core/aisrp/aisrp.barrel';
import { AppStoreService } from '../../../core/state/app-store.service';
import { AppUiService } from '../../../core/state/app-ui.service';
import type { ResolutionCandidate, ResolutionStatus } from '../../../models';
import { InventoryDashboardService, StockMovementWizardService } from '../../inventory/inventory.barrel';

@Component({
  selector: 'app-aisrp-result-card',
  imports: [MatIconModule],
  templateUrl: './aisrp-result-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AisrpResultCardComponent {
  readonly platform = inject(AisrpPlatformService);
  private readonly store = inject(AppStoreService);
  private readonly ui = inject(AppUiService);
  private readonly dash = inject(InventoryDashboardService);
  private readonly wizard = inject(StockMovementWizardService);

  readonly openGraph = output<string>();
  readonly confirmNotice = signal<string | null>(null);

  readonly resolution = this.platform.lastResolution;
  readonly event = this.platform.lastEvent;

  readonly matchedPart = computed(() => {
    const id = this.resolution()?.matchedProductId;
    return id ? this.store.stokKartlari().find(p => p.id === id) ?? null : null;
  });

  readonly labelAttributeEntries = computed(() => {
    const attrs = this.event()?.label?.attributes;
    return attrs ? Object.entries(attrs) : [];
  });

  readonly candidatesToReview = computed<ResolutionCandidate[]>(() => {
    const res = this.resolution();
    if (!res || (res.status !== 'ambiguous_match' && res.status !== 'probable_match')) return [];
    const list: ResolutionCandidate[] = [];
    const seen = new Set<string>();
    const push = (c?: ResolutionCandidate) => {
      if (c && !seen.has(c.productId)) { seen.add(c.productId); list.push(c); }
    };
    push(res.candidate);
    for (const c of res.competingCandidates) push(c);
    return list.slice(0, 5);
  });

  readonly statusMeta = computed(() => {
    const st: ResolutionStatus | undefined = this.resolution()?.status;
    switch (st) {
      case 'exact_match': return { label: 'Tam Eşleşme · Doğrulandı', badge: 'bg-emerald-50 border-emerald-200 text-emerald-800', icon: 'verified', identity: 'Doğrulandı' };
      case 'probable_match': return { label: 'Olası Eşleşme', badge: 'bg-amber-50 border-amber-200 text-amber-800', icon: 'help_outline', identity: 'Aday' };
      case 'ambiguous_match': return { label: 'Belirsiz — Seçim Gerekli', badge: 'bg-orange-50 border-orange-200 text-orange-800', icon: 'compare_arrows', identity: 'Aday' };
      case 'invalid_input': return { label: 'Geçersiz Barkod / Checksum', badge: 'bg-red-50 border-red-200 text-red-800', icon: 'gpp_bad', identity: 'Eşleşmedi' };
      default: return { label: 'Eşleşmedi', badge: 'bg-rose-50 border-rose-200 text-rose-800', icon: 'error_outline', identity: 'Eşleşmedi' };
    }
  });

  readonly indexPathLabel = computed(() => {
    switch (this.resolution()?.indexPath) {
      case 'exact': return 'Tam İndeks';
      case 'lexical': return 'Sözcüksel';
      case 'hybrid_ai': return 'Hibrit AI';
      default: return '—';
    }
  });

  confirmCandidate(cand: ResolutionCandidate): void {
    const ev = this.event();
    const sessionItem = ev ? this.platform.session().items.find(i => i.lastEventId === ev.eventId) : undefined;
    if (sessionItem) {
      this.platform.confirmCandidateForItem(sessionItem.id, cand.productId, true);
    } else if (ev) {
      this.platform.submitFeedback({
        eventId: ev.eventId,
        originalInput: ev.rawValue,
        recognitionOutput: cand.productCode,
        candidateProductIds: this.candidatesToReview().map(c => c.productId),
        selectedProductId: cand.productId,
        addedAlias: ev.rawValue,
        reason: 'Operatör aday listesinden doğruladı'
      });
    }
    this.confirmNotice.set(`${cand.productCode} onaylandı ve öğrenme kuyruğuna eklendi.`);
  }

  openProductInspector(): void {
    const id = this.resolution()?.matchedProductId;
    if (!id) return;
    this.dash.openInspect(id);
    this.ui.activeTab.set('stoklar');
  }

  dispatchSingleToWizard(): void {
    const part = this.matchedPart();
    if (!part) return;
    this.wizard.open('Giriş', part);
  }
}
