import type {
  PiCategoryChangePreview,
  PiCategoryNode,
  PiCategoryVersionSnapshot,
  PiClassificationResult,
  PiDiscoveredFamily,
  PiDuplicateCategoryAlert,
  PiKnowledgeEdge,
  PiPolicyConfig,
  PiProductInput,
  PiTerminologyRule
} from '../../../models';
import { hybridPiSimilarity } from './pi-semantic';
import { BASE_TERMINOLOGY_RULES, DEFAULT_PI_POLICY } from './pi-terminology';
import { analyzePiProduct } from './pi-understanding';

export function discoverPiFamilies(
  inputs: PiProductInput[],
  categories: PiCategoryNode[],
  policy: PiPolicyConfig = DEFAULT_PI_POLICY,
  rules: PiTerminologyRule[] = BASE_TERMINOLOGY_RULES
): PiDiscoveredFamily[] {
  const buckets = new Map<string, { family: string; identity: string; subtype: string | null; ids: string[]; names: string[] }>();

  for (const item of inputs) {
    const a = analyzePiProduct(item, rules);
    const key = `${a.productFamily}::${a.productIdentity}::${a.productSubtype ?? 'Generic'}`;
    const existing = buckets.get(key) ?? {
      family: a.productFamily,
      identity: a.productIdentity,
      subtype: a.productSubtype,
      ids: [],
      names: []
    };
    existing.ids.push(item.productId);
    existing.names.push(item.productName);
    buckets.set(key, existing);
  }

  return Array.from(buckets.entries())
    .map(([familyKey, g]) => {
      const count = g.ids.length;
      const covered = categories.some(
        c =>
          c.lifecycleState !== 'ARCHIVED' &&
          c.expectedFamily.toLowerCase() === g.family.toLowerCase() &&
          c.expectedIdentities.some(i => i.toLowerCase() === g.identity.toLowerCase())
      );

      let necessityVerdict: PiDiscoveredFamily['necessityVerdict'] = 'EXISTING_CATEGORY_SUFFICIENT';
      let shouldCreateCategory = false;
      if (!covered) {
        if (count <= 1) {
          necessityVerdict = 'SINGLE_PRODUCT_NO_AUTO_CATEGORY';
        } else if (count < policy.subtypeMinProducts) {
          necessityVerdict = 'PREFER_EXISTING_CATEGORY';
        } else if (count < policy.newCategoryMinProducts) {
          necessityVerdict = 'EVALUATE_SUBTYPE_PROPOSAL';
          shouldCreateCategory = true;
        } else {
          necessityVerdict = 'CONSIDER_NEW_CATEGORY_PROPOSAL';
          shouldCreateCategory = true;
        }
      }

      return {
        familyKey,
        familyName: g.family,
        productIdentity: g.identity,
        subtype: g.subtype,
        memberIds: g.ids,
        memberNames: g.names,
        coherenceScore: count === 1 ? 0.60 : Math.min(0.98, Math.round((0.78 + Math.min(count, 10) * 0.02) * 100) / 100),
        necessityVerdict,
        shouldCreateCategory,
        isOutlier: count === 1 && !covered
      };
    })
    .sort((a, b) => b.memberIds.length - a.memberIds.length);
}

export function detectDuplicatePiCategories(categories: PiCategoryNode[]): PiDuplicateCategoryAlert[] {
  const alerts: PiDuplicateCategoryAlert[] = [];
  const active = categories.filter(c => c.lifecycleState !== 'ARCHIVED' && c.lifecycleState !== 'REJECTED');
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const sim = hybridPiSimilarity(`${a.name} ${a.description}`, `${b.name} ${b.description}`);
      if (sim >= 0.62) {
        alerts.push({
          id: `dup-${a.id}-${b.id}`,
          categoryAId: a.id,
          categoryAName: a.name,
          categoryBId: b.id,
          categoryBName: b.name,
          similarity: Math.round(sim * 100) / 100,
          recommendation: `'${a.name}' ile '${b.name}' arasında yüksek semantik örtüşme tespit edildi; birleştirme önizlemesi önerilir.`
        });
      }
    }
  }
  return alerts;
}

export function previewCategoryMutation(
  operation: PiCategoryChangePreview['operation'],
  categories: PiCategoryNode[],
  results: PiClassificationResult[],
  sourceCategoryId?: string,
  targetCategoryId?: string,
  proposedName?: string
): PiCategoryChangePreview {
  const src = categories.find(c => c.id === sourceCategoryId);
  const tgt = categories.find(c => c.id === targetCategoryId);
  const affected = results.filter(r => r.proposedCategoryId === sourceCategoryId || r.approvedCategory === src?.name);
  const conflicts: string[] = [];

  if (operation === 'CREATE' && proposedName) {
    const dup = categories.find(c => c.name.toLowerCase() === proposedName.trim().toLowerCase());
    if (dup) conflicts.push(`Birebir aynı isimde mevcut kategori bulundu: '${dup.name}'.`);
  }
  if (operation === 'MERGE' && src && tgt && src.expectedFamily !== tgt.expectedFamily) {
    conflicts.push(`Aile uyumsuzluğu: '${src.expectedFamily}' ile '${tgt.expectedFamily}' birleştiriliyor.`);
  }
  if (operation === 'ARCHIVE' && affected.some(a => a.approvalState === 'APPROVED')) {
    conflicts.push('Onaylı ürün ataması bulunan kategori arşivleniyor; ürünlerin yeniden sınıflandırılması gerekir.');
  }

  return {
    operation,
    sourceCategoryId,
    targetCategoryId,
    proposedName,
    affectedProductIds: affected.map(a => a.productId),
    conflicts,
    summary: `${operation} işlemi ${affected.length} ürünü etkiliyor (${conflicts.length} uyarı).`
  };
}

export function rollbackPiCategories(
  snapshots: PiCategoryVersionSnapshot[],
  targetVersion: number
): PiCategoryNode[] | null {
  const found = snapshots.find(s => s.version === targetVersion);
  if (!found) return null;
  return found.categories.map(c => ({
    ...c,
    lifecycleState: c.lifecycleState === 'ARCHIVED' ? 'RESTORED' : c.lifecycleState
  }));
}

export function buildPiKnowledgeGraph(
  results: PiClassificationResult[],
  categories: PiCategoryNode[],
  rules: PiTerminologyRule[]
): PiKnowledgeEdge[] {
  const edges: PiKnowledgeEdge[] = [];
  let seq = 1;
  const add = (
    sourceId: string,
    sourceType: string,
    targetId: string,
    targetType: string,
    relation: PiKnowledgeEdge['relation'],
    confidence: number,
    provenance: string,
    validationStatus: PiKnowledgeEdge['validationStatus']
  ) => {
    edges.push({ id: `kg-${seq++}`, sourceId, sourceType, targetId, targetType, relation, confidence, provenance, validationStatus, version: 1 });
  };

  for (const cat of categories) {
    if (cat.parentId) {
      add(cat.parentId, 'Category', cat.name, 'Subcategory', 'PARENT_OF', 1.0, 'taxonomy-hierarchy', 'VERIFIED');
    }
  }
  for (const rule of rules.slice(0, 12)) {
    add(rule.alias, 'Terminology', rule.canonical, 'TechnicalConcept', 'SYNONYM_OF', 0.96, 'terminology-memory', rule.status);
  }
  for (const r of results) {
    const status = r.approvalState === 'APPROVED' || r.approvalState === 'CORRECTED' ? 'VERIFIED' : 'UNVERIFIED_AI';
    add(r.productName, 'Product', r.productIdentity, 'TechnicalConcept', 'IS_A', r.confidence.identity, 'understanding-engine', status);
    add(r.productName, 'Product', r.productFamily, 'ProductFamily', 'BELONGS_TO', r.confidence.overall, 'classification-engine', status);
    if (r.proposedCategory) {
      add(r.productName, 'Product', r.proposedCategory, 'Category', 'BELONGS_TO', r.confidence.categoryMatch, 'classification-engine', status);
    }
    for (const attr of r.attributes) {
      const rel = attr.key === 'standard' ? 'HAS_STANDARD' : attr.key === 'material' ? 'MADE_OF' : 'HAS_ATTRIBUTE';
      add(r.productName, 'Product', `${attr.key}: ${attr.value}`, attr.key === 'standard' ? 'Standard' : attr.key === 'material' ? 'Material' : 'Attribute', rel, attr.confidence, attr.provenance, status);
    }
    if (r.productIdentity === 'Accessory Spring') {
      add(r.productName, 'Product', 'Reformer Machine', 'ProductFamily', 'COMPATIBLE_WITH', 0.91, 'domain-compatibility', 'VERIFIED');
    }
  }
  return edges;
}
