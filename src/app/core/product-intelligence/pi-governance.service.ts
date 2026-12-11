import { Injectable, computed, signal } from '@angular/core';
import type {
  PiAuditEvent,
  PiCategoryChangePreview,
  PiCategoryNode,
  PiCategoryVersionSnapshot,
  PiClassificationResult,
  PiPolicyConfig
} from '../../models';
import {
  createDefaultPiCategories,
  DEFAULT_PI_POLICY,
  detectDuplicatePiCategories,
  previewCategoryMutation,
  rollbackPiCategories
} from '../domain/product-intelligence';
import { createAuditEntry, loadPiState } from './pi-storage.utils';

@Injectable({ providedIn: 'root' })
export class PiGovernanceService {
  readonly categories = signal<PiCategoryNode[]>(createDefaultPiCategories());
  readonly snapshots = signal<PiCategoryVersionSnapshot[]>([]);
  readonly policy = signal<PiPolicyConfig>({ ...DEFAULT_PI_POLICY });
  readonly auditEvents = signal<PiAuditEvent[]>([]);
  readonly pendingPreview = signal<PiCategoryChangePreview | null>(null);
  readonly toastMessage = signal<string | null>(null);

  readonly duplicateAlerts = computed(() => detectDuplicatePiCategories(this.categories()));

  constructor() {
    const saved = loadPiState();
    const cats = saved?.categories?.length ? saved.categories : createDefaultPiCategories();
    this.categories.set(cats);
    this.policy.set(saved?.policy ?? { ...DEFAULT_PI_POLICY });
    this.snapshots.set(
      saved?.snapshots?.length
        ? saved.snapshots
        : [{ version: 1, timestamp: new Date().toISOString(), reason: 'Doğrulanmış temel taksonomi v1', actor: 'SYSTEM', categories: cats }]
    );
    this.auditEvents.set(
      saved?.auditEvents?.length
        ? saved.auditEvents
        : [createAuditEntry(1, 'ENGINE_BOOTSTRAPPED', 'taxonomy-v1', 'Temel taksonomi ve politika v1.0.0 yüklendi.', DEFAULT_PI_POLICY.ruleVersion, 'SYSTEM')]
    );
  }

  notify(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => {
      if (this.toastMessage() === msg) this.toastMessage.set(null);
    }, 3500);
  }

  appendAudit(action: string, targetId: string, detail: string, role: PiAuditEvent['actorRole'] = 'TAXONOMY_GOVERNOR'): void {
    const next = createAuditEntry(this.auditEvents().length + 1, action, targetId, detail, this.policy().ruleVersion, role);
    this.auditEvents.update(list => [next, ...list]);
  }

  openMutationPreview(
    operation: PiCategoryChangePreview['operation'],
    results: PiClassificationResult[],
    sourceCategoryId?: string,
    targetCategoryId?: string,
    proposedName?: string
  ): PiCategoryChangePreview {
    const preview = previewCategoryMutation(operation, this.categories(), results, sourceCategoryId, targetCategoryId, proposedName);
    this.pendingPreview.set(preview);
    return preview;
  }

  proposeCategory(name: string, expectedFamily: string, expectedIdentities: string[], description: string): PiCategoryNode {
    const nextVer = this.snapshots().length + 1;
    const node: PiCategoryNode = {
      id: `cat-prop-${Date.now().toString(36)}`,
      name: name.trim(),
      parentId: null,
      path: [expectedFamily.trim(), name.trim()],
      description: description.trim() || `${expectedFamily} alt kategori önerisi`,
      lifecycleState: 'PROPOSED',
      expectedIdentities: expectedIdentities.length ? expectedIdentities : [name.trim()],
      expectedFamily: expectedFamily.trim(),
      version: nextVer
    };
    this.categories.update(list => [...list, node]);
    this.appendAudit('CATEGORY_PROPOSED', node.id, `Yeni kategori önerildi: ${node.name} (${node.expectedFamily})`);
    this.notify(`'${node.name}' öneri (PROPOSED) durumunda eklendi.`);
    return node;
  }

  approveCategory(categoryId: string): void {
    const target = this.categories().find(c => c.id === categoryId);
    if (!target) return;
    const nextVer = this.snapshots().length + 1;
    const updated = this.categories().map(c =>
      c.id === categoryId ? { ...c, lifecycleState: 'ACTIVE' as const, version: nextVer } : c
    );
    this.categories.set(updated);
    this.pushSnapshot(nextVer, `Kategori onaylandı: ${target.name}`, updated);
    this.appendAudit('CATEGORY_APPROVED', categoryId, `'${target.name}' ACTIVE durumuna alındı (v${nextVer}).`);
    this.notify(`'${target.name}' onaylandı ve v${nextVer} sürümü kaydedildi.`);
  }

  mergeCategories(sourceId: string, targetId: string): void {
    const src = this.categories().find(c => c.id === sourceId);
    const tgt = this.categories().find(c => c.id === targetId);
    if (!src || !tgt || sourceId === targetId) return;
    const nextVer = this.snapshots().length + 1;
    const mergedIdentities = Array.from(new Set([...tgt.expectedIdentities, ...src.expectedIdentities]));
    const updated = this.categories().map(c => {
      if (c.id === targetId) return { ...c, expectedIdentities: mergedIdentities, version: nextVer };
      if (c.id === sourceId) return { ...c, lifecycleState: 'ARCHIVED' as const, version: nextVer };
      return c;
    });
    this.categories.set(updated);
    this.pendingPreview.set(null);
    this.pushSnapshot(nextVer, `Birleştirme: ${src.name} -> ${tgt.name}`, updated);
    this.appendAudit('CATEGORY_MERGED', targetId, `'${src.name}' arşive alındı ve '${tgt.name}' içine birleştirildi (v${nextVer}).`);
    this.notify(`'${src.name}' başarıyla '${tgt.name}' ile birleştirildi (v${nextVer}).`);
  }

  archiveCategory(categoryId: string): void {
    const src = this.categories().find(c => c.id === categoryId);
    if (!src) return;
    const nextVer = this.snapshots().length + 1;
    const updated = this.categories().map(c =>
      c.id === categoryId ? { ...c, lifecycleState: 'ARCHIVED' as const, version: nextVer } : c
    );
    this.categories.set(updated);
    this.pendingPreview.set(null);
    this.pushSnapshot(nextVer, `Kategori arşivlendi: ${src.name}`, updated);
    this.appendAudit('CATEGORY_ARCHIVED', categoryId, `'${src.name}' arşivlendi (v${nextVer}).`);
    this.notify(`'${src.name}' arşivlendi (v${nextVer}).`);
  }

  rollbackToVersion(version: number): boolean {
    const restored = rollbackPiCategories(this.snapshots(), version);
    if (!restored) return false;
    this.categories.set(restored);
    this.appendAudit('CATEGORY_ROLLBACK', `taxonomy-v${version}`, `Taksonomi güvenli biçimde v${version} sürümüne geri alındı.`);
    this.notify(`Taksonomi v${version} sürümüne geri alındı.`);
    return true;
  }

  updatePolicy(next: PiPolicyConfig): void {
    this.policy.set({ ...next });
    this.appendAudit('POLICY_UPDATED', next.ruleVersion, `Güven eşikleri güncellendi (Oto>=${Math.round(next.autoApproveMin * 100)}%, İnceleme>=${Math.round(next.reviewMin * 100)}%).`, 'ADMIN');
    this.notify(`Politika ${next.ruleVersion} etkinleştirildi.`);
  }

  private pushSnapshot(version: number, reason: string, categories: PiCategoryNode[]): void {
    this.snapshots.update(list => [
      { version, timestamp: new Date().toISOString(), reason, actor: 'Engin Nalbant', categories: categories.map(c => ({ ...c })) },
      ...list
    ]);
  }
}
