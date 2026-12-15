/** Phase 10: Catalog Knowledge Versioning & Rollback Manager. */
export interface KnowledgeVersionSnapshot {
  readonly versionId: string;
  readonly sourceCatalogVersion: string;
  readonly normalizationVersion: string;
  readonly codeGrammarVersion: string;
  readonly vocabularyVersion: string;
  readonly attributeSchemaVersion: string;
  readonly graphVersion: string;
  readonly embeddingModelVersion: string;
  readonly aiModelVersion: string;
  readonly createdAt: string;
  readonly verified: boolean;
}

export class CatalogKnowledgeVersionManager {
  private readonly history: KnowledgeVersionSnapshot[] = [];
  private activeIndex = -1;

  publish(snapshot: KnowledgeVersionSnapshot): KnowledgeVersionSnapshot {
    this.history.push(snapshot);
    this.activeIndex = this.history.length - 1;
    return snapshot;
  }

  getActive(): KnowledgeVersionSnapshot | null {
    return this.activeIndex >= 0 ? this.history[this.activeIndex] : null;
  }

  /** Rolls back to the most recent prior verified snapshot. */
  rollbackToPreviousVerified(): KnowledgeVersionSnapshot | null {
    for (let i = this.activeIndex - 1; i >= 0; i--) {
      if (this.history[i].verified) {
        this.activeIndex = i;
        return this.history[i];
      }
    }
    return null;
  }

  listVersions(): readonly KnowledgeVersionSnapshot[] {
    return this.history;
  }
}
