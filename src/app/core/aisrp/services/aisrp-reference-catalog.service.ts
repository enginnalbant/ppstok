import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { StokKarti } from '../../../models';
import { AppStoreService } from '../../state/app-store.service';
import { AisrpLocalIndexStore, toLocalCatalogEntry } from '../indexing/local-indexeddb.utils';
import { canonicalSku } from '../recognition/visual-signal-parser.utils';
import { AisrpCatalogKnowledgeService } from './aisrp-catalog-knowledge.service';
import {
  buildVaultArchiveBatch,
  isLiveVisibleStockCard,
  mergeReferenceAndLiveCatalog,
  parseReferenceCatalogBundle,
  type ReferenceCatalogBundle,
} from '../catalog-knowledge/reference-catalog.utils';

const BUNDLE_URL = '/assets/catalog/aurolis-reference-catalog.json';

/**
 * Manages the full packaged & indexed Reference Catalog Database for AI, OCR, and Camera.
 * Keeps all 2,439+ Aurolis products ready for instant recognition while keeping the active
 * Stock Page clean until items are scanned and entered via camera.
 */
@Injectable({ providedIn: 'root' })
export class AisrpReferenceCatalogService {
  private readonly store = inject(AppStoreService);
  private readonly knowledge = inject(AisrpCatalogKnowledgeService);
  private readonly localStore = new AisrpLocalIndexStore();

  readonly bundledCatalog = signal<StokKarti[]>([]);
  readonly bundleVersion = signal<string>('loading');
  readonly isLoaded = signal(false);
  readonly isArchiving = signal(false);
  readonly archiveStatus = signal<string | null>(null);

  /** Unified deduplicated guide used by Camera, OCR, Barcode, Search, and AI matchers. */
  readonly recognitionCatalog = computed<StokKarti[]>(() =>
    mergeReferenceAndLiveCatalog(
      this.store.stokKartlari(),
      this.store.allFirestoreStokKartlari(),
      this.bundledCatalog()
    )
  );

  readonly liveCount = computed(() => this.store.stokKartlari().length);
  readonly legacyUnarchivedCount = computed(() =>
    this.store.allFirestoreStokKartlari().filter(c => c.catalogOnly !== true && !isLiveVisibleStockCard(c, true)).length
  );
  readonly totalGuideCount = computed(() => this.recognitionCatalog().length);

  private readonly byIdMap = computed(() => new Map(this.recognitionCatalog().map(p => [p.id, p])));
  private readonly byCodeMap = computed(() => new Map(this.recognitionCatalog().map(p => [canonicalSku(p.productCode), p])));

  constructor() {
    void this.loadBundledCatalog();
    effect(() => {
      const guide = this.recognitionCatalog();
      if (guide.length > 20 && this.knowledge.records().length < guide.length) {
        this.knowledge.loadRows(
          guide.map((p, idx) => ({ row: idx + 1, code: p.productCode, name: p.productName, value: null })),
          this.bundleVersion()
        );
      }
    });
  }

  getById(id: string | null | undefined): StokKarti | null {
    if (!id) return null;
    return this.byIdMap().get(id) ?? null;
  }

  getByCode(code: string | null | undefined): StokKarti | null {
    if (!code) return null;
    return this.byCodeMap().get(canonicalSku(code)) ?? null;
  }

  async loadBundledCatalog(): Promise<number> {
    if (this.isLoaded()) return this.bundledCatalog().length;
    try {
      if (typeof fetch !== 'function') return 0;
      const res = await fetch(BUNDLE_URL);
      if (!res.ok) return 0;
      const bundle = (await res.json()) as ReferenceCatalogBundle;
      const parsed = parseReferenceCatalogBundle(bundle);
      this.bundledCatalog.set(parsed);
      this.bundleVersion.set(bundle.version || 'aurolis-ref');
      this.isLoaded.set(true);
      void this.syncGuideToIndexedDb(parsed);
      return parsed.length;
    } catch {
      return 0;
    }
  }

  /** Packages & archives all legacy Firestore stocks into catalogOnly DB vault + IndexedDB index. */
  async archiveLegacyStocksToDatabaseVault(): Promise<{ archivedCount: number; indexedCount: number }> {
    if (this.isArchiving()) return { archivedCount: 0, indexedCount: this.totalGuideCount() };
    this.isArchiving.set(true);
    this.archiveStatus.set(null);
    try {
      const batch = buildVaultArchiveBatch(this.store.allFirestoreStokKartlari());
      if (batch.length > 0) await this.store.db.saveStoklar(batch);
      const guide = this.recognitionCatalog();
      await this.syncGuideToIndexedDb(guide);
      this.archiveStatus.set(`${batch.length} eski stok DB kataloğuna paketlendi · ${guide.length} ürün AI/OCR rehberinde indekslendi.`);
      return { archivedCount: batch.length, indexedCount: guide.length };
    } finally {
      this.isArchiving.set(false);
    }
  }

  downloadPackagedCatalogJson(): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return;
    const guide = this.recognitionCatalog();
    const payload: ReferenceCatalogBundle = {
      version: `aurolis-vault-${new Date().toISOString().slice(0, 10)}`,
      generatedAt: new Date().toISOString(),
      totalRecords: guide.length,
      items: guide.map(p => (p.category ? [p.productCode, p.productName, p.category] : [p.productCode, p.productName])),
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aurolis_katalog_rehberi_${guide.length}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  private async syncGuideToIndexedDb(items: readonly StokKarti[]): Promise<void> {
    try {
      await this.localStore.init();
      const nowIso = new Date().toISOString();
      const entries = items.map(p => toLocalCatalogEntry(p, [], nowIso));
      await this.localStore.applyDelta({ upserts: entries, deletes: [], cursor: `ref-${Date.now()}`, syncedAt: nowIso });
    } catch { /* non-blocking offline cache */ }
  }
}
