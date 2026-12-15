import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AppStoreService } from '../../state/app-store.service';
import {
  analyzeQuality,
  discoverPatterns,
  extractCatalogVocabulary,
  extractTechnicalAttributes,
  ingestCatalog,
  INITIAL_ALIAS_CANDIDATES,
  CatalogAiKnowledgeGateway,
  CatalogCodeResolver,
  CatalogFeedbackLearningEngine,
  CatalogHybridIndex,
  CatalogKnowledgeGraph,
  CatalogKnowledgeVersionManager,
  type CatalogQualityReport,
  type CatalogSourceRecord,
  type CodePattern,
  type ExtractedAttribute,
  type GatewayResolution,
  type KnowledgeVersionSnapshot,
} from '../catalog-knowledge/catalog-knowledge.barrel';

@Injectable({ providedIn: 'root' })
export class AisrpCatalogKnowledgeService {
  private readonly store = inject(AppStoreService);
  private lastCatalogFingerprint = '';
  private codeResolver!: CatalogCodeResolver;
  private graph!: CatalogKnowledgeGraph;
  private hybridIndex!: CatalogHybridIndex;
  private gateway!: CatalogAiKnowledgeGateway;
  private readonly feedbackEngine = new CatalogFeedbackLearningEngine();
  private readonly versionManager = new CatalogKnowledgeVersionManager();

  readonly records = signal<readonly CatalogSourceRecord[]>([]);
  readonly quality = signal<CatalogQualityReport | null>(null);
  readonly patterns = signal<readonly CodePattern[]>([]);
  readonly graphStats = signal<{ nodeCount: number; edgeCount: number; familyCount: number }>({ nodeCount: 0, edgeCount: 0, familyCount: 0 });
  readonly activeVersion = signal<KnowledgeVersionSnapshot | null>(null);
  readonly versions = signal<readonly KnowledgeVersionSnapshot[]>([]);
  readonly feedbackTick = signal(0);

  readonly aliases = INITIAL_ALIAS_CANDIDATES;
  readonly topVocabulary = computed(() => [...extractCatalogVocabulary(this.records(), 1).entries()].slice(0, 20));
  readonly feedbackList = computed(() => {
    this.feedbackTick();
    return this.feedbackEngine.listFeedback();
  });
  readonly pendingOutboxCount = computed(() => {
    this.records();
    return this.hybridIndex ? this.hybridIndex.getPendingOutboxCount() : 0;
  });

  constructor() {
    this.loadRows([], 'live-catalog-initializing');
    effect(() => {
      const products = this.store.stokKartlari();
      const fingerprint = products.map(p => [p.id, p.productCode, p.productName, p.barcode ?? ''].join('~')).join('|');
      if (fingerprint === this.lastCatalogFingerprint) return;
      this.lastCatalogFingerprint = fingerprint;
      this.loadRows(products.map((p, index) => ({
        row: index + 1, code: p.productCode, name: p.productName, barcode: p.barcode ?? null, value: null
      })), `live-app-store-${products.length}`);
    });
  }

  loadRows(rows: { row: number; code: string; name: string; value: number | null; barcode?: string | null }[], sourceVersion: string): void {
    const recs = ingestCatalog(rows);
    this.codeResolver = new CatalogCodeResolver(recs);
    this.graph = new CatalogKnowledgeGraph();
    this.graph.buildFromCatalog(recs);
    this.hybridIndex = new CatalogHybridIndex();
    this.hybridIndex.indexCatalog(recs);
    this.gateway = new CatalogAiKnowledgeGateway(this.codeResolver, this.hybridIndex, this.graph);

    this.records.set(recs);
    this.quality.set(analyzeQuality(recs));
    this.patterns.set(discoverPatterns(recs));
    this.graphStats.set(this.graph.getStats());

    const verNum = this.versionManager.listVersions().length + 1;
    const snap = this.versionManager.publish({
      versionId: `kv-${verNum}`,
      sourceCatalogVersion: sourceVersion,
      normalizationVersion: '1.0',
      codeGrammarVersion: '1.0',
      vocabularyVersion: '1.0',
      attributeSchemaVersion: '1.0',
      graphVersion: '1.0',
      embeddingModelVersion: 'bge-m3-eval',
      aiModelVersion: 'aisrp-rerank-v2',
      createdAt: new Date().toISOString(),
      verified: true,
    });
    this.activeVersion.set(snap);
    this.versions.set([...this.versionManager.listVersions()]);
  }

  testResolve(query: string): GatewayResolution {
    return this.gateway.resolve(query);
  }

  parseAttributes(text: string): ExtractedAttribute[] {
    return extractTechnicalAttributes(text);
  }

  addFeedback(rawInput: string, selectedCode: string, reason: string): void {
    this.feedbackEngine.record({
      kind: 'new_alias', rawInput, selectedCode, modelVersion: 'aisrp-rerank-v2', reason,
    });
    this.feedbackTick.update((n) => n + 1);
  }

  approveFeedback(feedbackId: string): void {
    this.feedbackEngine.approve(feedbackId);
    this.feedbackTick.update((n) => n + 1);
  }

  rollbackVersion(): KnowledgeVersionSnapshot | null {
    const rolled = this.versionManager.rollbackToPreviousVerified();
    this.activeVersion.set(this.versionManager.getActive());
    return rolled;
  }
}
