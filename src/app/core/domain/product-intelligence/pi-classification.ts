import type {
  PiCategoryCandidateScore,
  PiCategoryNode,
  PiClassificationResult,
  PiDecisionAction,
  PiPolicyConfig,
  PiProductInput,
  PiTerminologyRule,
  PiVerifiedExample
} from '../../../models';
import { classifyPortPilatesItem } from './pi-port-classifier';
import { hybridPiSimilarity } from './pi-semantic';
import { BASE_TERMINOLOGY_RULES, DEFAULT_PI_POLICY } from './pi-terminology';
import { analyzePiProduct } from './pi-understanding';

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function classifyPiProduct(
  input: PiProductInput,
  categories: PiCategoryNode[],
  policy: PiPolicyConfig = DEFAULT_PI_POLICY,
  rules: PiTerminologyRule[] = BASE_TERMINOLOGY_RULES,
  verifiedExamples: PiVerifiedExample[] = []
): PiClassificationResult {
  const analysis = analyzePiProduct(input, rules);
  const querySig = `${analysis.productIdentity} ${analysis.productFamily} ${analysis.productSubtype ?? ''} ${analysis.normalizedName}`;
  const activeCats = categories.filter(c =>
    c.lifecycleState === 'ACTIVE' || c.lifecycleState === 'MONITORED' || c.lifecycleState === 'APPROVED' || c.lifecycleState === 'RESTORED'
  );

  const candidates: PiCategoryCandidateScore[] = activeCats
    .map(cat => scoreCandidate(analysis, querySig, cat, verifiedExamples))
    .sort((a, b) => b.score - a.score);

  const top = candidates[0] ?? null;
  const identityConf = analysis.productIdentity === 'Unknown Product' ? 0.25 : analysis.hasContextConflict ? 0.55 : 0.98;
  const attrConf = analysis.attributes.length === 0
    ? 0.72
    : analysis.attributes.reduce((sum, a) => sum + a.confidence, 0) / analysis.attributes.length;
  const catMatch = top ? top.score : 0;
  const rawOverall = Math.min(0.99, Math.max(0, 0.40 * identityConf + 0.45 * catMatch + 0.15 * attrConf));
  const overall = analysis.hasContextConflict ? Math.min(rawOverall, 0.72) : rawOverall;

  let decision: PiDecisionAction = 'UNCLASSIFIED';
  let requiresReview = true;
  if (analysis.hasContextConflict && policy.blockAutoOnConflict) {
    decision = 'HUMAN_REVIEW_REQUIRED';
  } else if (overall >= policy.autoApproveMin && catMatch >= 0.85) {
    decision = 'AUTO_APPROVAL_ELIGIBLE';
    requiresReview = false;
  } else if (overall >= policy.recommendMin && catMatch >= 0.70) {
    decision = 'RECOMMENDATION';
  } else if (overall >= policy.reviewMin && catMatch >= 0.50) {
    decision = 'HUMAN_REVIEW_REQUIRED';
  }

  const evidence = [`Kimlik '${analysis.productIdentity}', aile '${analysis.productFamily}' olarak çözümlendi.`];
  if (analysis.productSubtype) evidence.push(`Teknik alt tip tespit edildi: '${analysis.productSubtype}'.`);
  if (analysis.conflictReason) evidence.push(`ÇAKIŞMA ENGELİ: ${analysis.conflictReason}`);
  if (top) evidence.push(...top.matchedSignals);

  const portTaxonomy = classifyPortPilatesItem({
    id: input.productId,
    stockCode: input.sku ?? '',
    productName: input.productName,
    anaDepoQty: input.stockQty ?? 0
  });
  const usePortFallback = decision === 'UNCLASSIFIED' && !analysis.hasContextConflict && portTaxonomy.confidenceBand !== 'LOW';
  if (usePortFallback) {
    decision = portTaxonomy.confidenceBand === 'HIGH' ? 'AUTO_APPROVAL_ELIGIBLE' : 'RECOMMENDATION';
    requiresReview = portTaxonomy.confidenceBand !== 'HIGH';
    evidence.push(`Port Pilates 3-seviyeli kural motoru '${portTaxonomy.anaGrup} > ${portTaxonomy.kategori} > ${portTaxonomy.altKategori}' atadı.`);
  }
  const chosen = decision === 'UNCLASSIFIED' ? null : top;
  const finalOverall = usePortFallback ? (portTaxonomy.confidenceBand === 'HIGH' ? 0.96 : 0.85) : round2(overall);
  const inferenceTier = analysis.hasContextConflict
    ? 'Tier-5-LLM-Or-Human-Review'
    : (usePortFallback || catMatch >= 0.85)
      ? 'Tier-2-Terminology-And-Semantic'
      : 'Tier-3-Hybrid-Retrieval';

  return {
    productId: input.productId,
    productName: input.productName,
    sku: input.sku,
    productIdentity: usePortFallback ? portTaxonomy.altKategori : analysis.productIdentity,
    productFamily: usePortFallback ? portTaxonomy.anaGrup : analysis.productFamily,
    productSubtype: analysis.productSubtype ?? (usePortFallback ? portTaxonomy.kategori : null),
    proposedCategoryId: chosen?.categoryId ?? (usePortFallback ? `port-${portTaxonomy.kategori}` : null),
    proposedCategory: chosen?.categoryName ?? (usePortFallback ? portTaxonomy.kategori : null),
    categoryPath: usePortFallback ? [portTaxonomy.anaGrup, portTaxonomy.kategori, portTaxonomy.altKategori] : (chosen?.categoryPath ?? []),
    attributes: analysis.attributes,
    confidence: { overall: finalOverall, identity: usePortFallback ? 0.96 : round2(identityConf), categoryMatch: usePortFallback ? 0.95 : round2(catMatch), attributeExtraction: round2(attrConf) },
    decision,
    requiresReview,
    conflictDetected: analysis.hasContextConflict,
    conflictReason: analysis.conflictReason,
    evidence,
    alternatives: candidates.slice(1, 4),
    modelVersion: 'pi-rust-hybrid-v1.0.0',
    ruleVersion: policy.ruleVersion,
    inferenceTier,
    approvalState: 'PENDING',
    analyzedAt: new Date().toISOString(),
    portTaxonomy
  };
}

function scoreCandidate(
  analysis: ReturnType<typeof analyzePiProduct>,
  querySig: string,
  cat: PiCategoryNode,
  verifiedExamples: PiVerifiedExample[]
): PiCategoryCandidateScore {
  let score = 0;
  const matchedSignals: string[] = [];
  const idMatch = cat.expectedIdentities.some(id => id.toLowerCase() === analysis.productIdentity.toLowerCase());
  const famMatch = cat.expectedFamily.toLowerCase() === analysis.productFamily.toLowerCase();

  if (idMatch) {
    score += 0.52;
    matchedSignals.push(`Ürün kimliği '${analysis.productIdentity}' kategori tanımıyla uyumlu.`);
  }
  if (famMatch) {
    score += 0.22;
    matchedSignals.push(`Ürün ailesi '${analysis.productFamily}' hiyerarşiyle örtüşüyor.`);
  }
  if (analysis.productSubtype) {
    const subFirst = analysis.productSubtype.toLowerCase().split(' ')[0];
    const catBase = cat.name.toLowerCase().replace(/s$/, '');
    if (cat.name.toLowerCase().includes(subFirst) || analysis.productSubtype.toLowerCase().includes(catBase)) {
      score += 0.22;
      matchedSignals.push(`Alt tip '${analysis.productSubtype}' doğrudan '${cat.name}' ile eşleşti.`);
    }
  }
  const verifiedBoost = verifiedExamples.some(
    ex => ex.status === 'VERIFIED' && ex.productIdentity === analysis.productIdentity && ex.categoryName === cat.name
  );
  if (verifiedBoost) {
    score += 0.06;
    matchedSignals.push('Doğrulanmış öğrenme hafızası (Katman 3) bu eşleşmeyi destekliyor.');
  }

  const sim = hybridPiSimilarity(querySig, `${cat.name} ${cat.path.join(' ')} ${cat.description}`);
  score += sim * 0.14;

  return {
    categoryId: cat.id,
    categoryName: cat.name,
    categoryPath: cat.path,
    score: round2(Math.min(0.99, Math.max(0, score))),
    matchedSignals,
    rejectionReason: idMatch ? null : `Kimlik uyumsuzluğu: '${analysis.productIdentity}' ∉ [${cat.expectedIdentities.join(', ')}]`
  };
}
