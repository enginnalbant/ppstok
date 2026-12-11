import type {
  PiCategoryNode,
  PiModelEntry,
  PiPolicyConfig,
  PiProductInput,
  PiTerminologyRule
} from '../../../models';

export const DEFAULT_PI_POLICY: PiPolicyConfig = {
  autoApproveMin: 0.95,
  recommendMin: 0.80,
  reviewMin: 0.60,
  subtypeMinProducts: 5,
  newCategoryMinProducts: 10,
  blockAutoOnConflict: true,
  ruleVersion: 'pi-rules-v1.0.0'
};

export const DEFAULT_PI_MODELS: PiModelEntry[] = [
  { id: 'm-t1', name: 'Rust Deterministic Parser & Regex Extractor', version: 'pi-core-1.0.0', tier: 'Tier 1-2', provider: 'Rust Core (WASM / Native)', status: 'ACTIVE', latencyMs: 1.2, handledSharePct: 68 },
  { id: 'm-t3', name: 'Multilingual Hybrid Semantic Retriever', version: 'e5-small-hybrid-1.0', tier: 'Tier 3-4', provider: 'pgvector / Local Cosine', status: 'ACTIVE', latencyMs: 4.8, handledSharePct: 24 },
  { id: 'm-t5', name: 'Ollama Local Reasoning (qwen3.5:4b)', version: 'qwen3.5:4b', tier: 'Tier 5 (Ambiguous)', provider: 'Ollama / llama.cpp', status: 'OFFLINE_FALLBACK', latencyMs: 185, handledSharePct: 8 }
];

export const BASE_TERMINOLOGY_RULES: PiTerminologyRule[] = [
  { id: 't-1', alias: 'bombe basli', canonical: 'Pan Head Screw', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-2', alias: 'pan head', canonical: 'Pan Head Screw', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-3', alias: 'havsa basli', canonical: 'Countersunk Screw', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-4', alias: 'countersunk', canonical: 'Countersunk Screw', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-5', alias: 'silindir basli', canonical: 'Socket Head Screw', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-6', alias: 'imbus', canonical: 'Socket Head Screw', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-7', alias: 'alti kose', canonical: 'Hex Nut', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-8', alias: 'hex nut', canonical: 'Hex Nut', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-9', alias: 'duz pul', canonical: 'Flat Washer', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-10', alias: 'flat washer', canonical: 'Flat Washer', semanticType: 'SUBTYPE', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-11', alias: 'yay seti', canonical: 'Reformer Spring Set', semanticType: 'SUBTYPE', family: 'Pilates Equipment', language: 'tr', status: 'VERIFIED' },
  { id: 't-12', alias: 'spring set', canonical: 'Reformer Spring Set', semanticType: 'SUBTYPE', family: 'Pilates Equipment', language: 'en', status: 'VERIFIED' },
  { id: 't-13', alias: 'cadillac reformer', canonical: 'Cadillac Systems', semanticType: 'SUBTYPE', family: 'Pilates Equipment', language: 'mixed', status: 'VERIFIED' },
  { id: 't-14', alias: 'combo cadillac', canonical: 'Cadillac Systems', semanticType: 'SUBTYPE', family: 'Pilates Equipment', language: 'mixed', status: 'VERIFIED' },
  { id: 't-15', alias: 'paslanmaz celik', canonical: 'Stainless Steel', semanticType: 'MATERIAL', family: 'General', language: 'tr', status: 'VERIFIED' },
  { id: 't-16', alias: 'stainless steel', canonical: 'Stainless Steel', semanticType: 'MATERIAL', family: 'General', language: 'en', status: 'VERIFIED' },
  { id: 't-17', alias: 'galvaniz', canonical: 'Galvanized Steel', semanticType: 'SURFACE', family: 'General', language: 'tr', status: 'VERIFIED' },
  { id: 't-18', alias: 'ahsap', canonical: 'Wood', semanticType: 'MATERIAL', family: 'General', language: 'tr', status: 'VERIFIED' },
  { id: 't-19', alias: 'aluminyum', canonical: 'Aluminum', semanticType: 'MATERIAL', family: 'General', language: 'tr', status: 'VERIFIED' },
  { id: 't-20', alias: 'vida', canonical: 'Screw', semanticType: 'IDENTITY', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-21', alias: 'civata', canonical: 'Bolt', semanticType: 'IDENTITY', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-22', alias: 'screw', canonical: 'Screw', semanticType: 'IDENTITY', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-23', alias: 'bolt', canonical: 'Bolt', semanticType: 'IDENTITY', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-24', alias: 'somun', canonical: 'Nut', semanticType: 'IDENTITY', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-25', alias: 'nut', canonical: 'Nut', semanticType: 'IDENTITY', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-26', alias: 'pul', canonical: 'Washer', semanticType: 'IDENTITY', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-27', alias: 'rondela', canonical: 'Washer', semanticType: 'IDENTITY', family: 'Fasteners', language: 'tr', status: 'VERIFIED' },
  { id: 't-28', alias: 'washer', canonical: 'Washer', semanticType: 'IDENTITY', family: 'Fasteners', language: 'en', status: 'VERIFIED' },
  { id: 't-29', alias: 'rulman', canonical: 'Bearing', semanticType: 'IDENTITY', family: 'Power Transmission', language: 'tr', status: 'VERIFIED' },
  { id: 't-30', alias: 'bearing', canonical: 'Bearing', semanticType: 'IDENTITY', family: 'Power Transmission', language: 'en', status: 'VERIFIED' },
  { id: 't-31', alias: 'reformer', canonical: 'Reformer Machine', semanticType: 'IDENTITY', family: 'Pilates Equipment', language: 'en', status: 'VERIFIED' },
  { id: 't-32', alias: 'profil', canonical: 'Aluminum Profile', semanticType: 'IDENTITY', family: 'Structural Profiles', language: 'tr', status: 'VERIFIED' },
  { id: 't-33', alias: 'kayis', canonical: 'Drive Belt', semanticType: 'IDENTITY', family: 'Power Transmission', language: 'tr', status: 'VERIFIED' }
];

export function normalizePiText(input: string): string {
  return (input || '')
    .replace(/[Çç]/g, 'c')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[İIıi]/g, 'i')
    .replace(/[Öö]/g, 'o')
    .replace(/[Şş]/g, 's')
    .replace(/[Üü]/g, 'u')
    .replace(/[×X]/g, 'x')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function createDefaultPiCategories(): PiCategoryNode[] {
  return [
    { id: 'cat-fasteners-screws-pan', name: 'Pan Head Screws', parentId: 'cat-fasteners', path: ['Fasteners', 'Screws', 'Pan Head Screws'], description: 'Bombe başlı / pan head metrik vidalar (DIN 7985)', lifecycleState: 'ACTIVE', expectedIdentities: ['Screw'], expectedFamily: 'Fasteners', version: 1 },
    { id: 'cat-fasteners-screws-csk', name: 'Countersunk Screws', parentId: 'cat-fasteners', path: ['Fasteners', 'Screws', 'Countersunk Screws'], description: 'Havşa başlı vidalar (DIN 965 / DIN 7991)', lifecycleState: 'ACTIVE', expectedIdentities: ['Screw'], expectedFamily: 'Fasteners', version: 1 },
    { id: 'cat-fasteners-screws-soc', name: 'Socket Head Screws', parentId: 'cat-fasteners', path: ['Fasteners', 'Screws', 'Socket Head Screws'], description: 'Silindir / imbus başlı vidalar (DIN 912)', lifecycleState: 'ACTIVE', expectedIdentities: ['Screw', 'Bolt'], expectedFamily: 'Fasteners', version: 1 },
    { id: 'cat-fasteners-nuts', name: 'Nuts', parentId: 'cat-fasteners', path: ['Fasteners', 'Nuts'], description: 'Altı köşe, flanşlı ve fiberli somunlar (DIN 934)', lifecycleState: 'ACTIVE', expectedIdentities: ['Nut'], expectedFamily: 'Fasteners', version: 1 },
    { id: 'cat-fasteners-washers', name: 'Washers', parentId: 'cat-fasteners', path: ['Fasteners', 'Washers'], description: 'Düz ve yaylı pullar / rondelalar (DIN 125)', lifecycleState: 'ACTIVE', expectedIdentities: ['Washer'], expectedFamily: 'Fasteners', version: 1 },
    { id: 'cat-pilates-cadillac', name: 'Cadillac Systems', parentId: 'cat-pilates', path: ['Pilates Equipment', 'Cadillac Systems'], description: 'Combo ve ahşap Cadillac reformer ekipmanları', lifecycleState: 'ACTIVE', expectedIdentities: ['Cadillac Reformer'], expectedFamily: 'Pilates Equipment', version: 1 },
    { id: 'cat-pilates-reformer', name: 'Reformer Systems', parentId: 'cat-pilates', path: ['Pilates Equipment', 'Reformer Systems'], description: 'Stüdyo ve ev tipi reformer sistemleri', lifecycleState: 'ACTIVE', expectedIdentities: ['Reformer Machine'], expectedFamily: 'Pilates Equipment', version: 1 },
    { id: 'cat-pilates-acc', name: 'Reformer Accessories', parentId: 'cat-pilates', path: ['Pilates Equipment', 'Reformer Accessories'], description: 'Yay setleri, kayışlar, box ve reformer yedek parçaları', lifecycleState: 'ACTIVE', expectedIdentities: ['Accessory Spring'], expectedFamily: 'Pilates Equipment', version: 1 },
    { id: 'cat-pt-bearings', name: 'Bearings', parentId: 'cat-pt', path: ['Power Transmission', 'Bearings'], description: 'Sabit bilyalı ve makaralı endüstriyel rulmanlar', lifecycleState: 'MONITORED', expectedIdentities: ['Bearing'], expectedFamily: 'Power Transmission', version: 1 },
    { id: 'cat-profiles-alu', name: 'Aluminum Profiles', parentId: 'cat-profiles', path: ['Structural Profiles', 'Aluminum Profiles'], description: 'Sigma ve ekstrüzyon alüminyum profiller', lifecycleState: 'ACTIVE', expectedIdentities: ['Aluminum Profile'], expectedFamily: 'Structural Profiles', version: 1 }
  ];
}

export const SEED_CATALOG_PRODUCTS: PiProductInput[] = [
  { productId: 'seed-01', sku: 'VD-M6-20', productName: 'Bombe Başlı Vida M6x20', description: 'Paslanmaz çelik DIN 7985 yıldız vida' },
  { productId: 'seed-02', sku: 'VD-M8-30', productName: 'Bombe Başlı Paslanmaz Çelik Vida M8x30 DIN 7985', description: 'A2 kalite metrik makine vidası' },
  { productId: 'seed-03', sku: 'VD-M10-40', productName: 'Bombe Başlı Vida M10x40', description: 'Galvaniz kaplı metrik vida' },
  { productId: 'seed-04', sku: 'VD-HV-M6', productName: 'Havşa Başlı Vida M6x25 DIN 965', description: 'Paslanmaz çelik havşa başlı makine vidası' },
  { productId: 'seed-05', sku: 'VD-SL-M8', productName: 'Silindir Başlı İmbus Vida M8x35 DIN 912', description: 'Yüksek mukavemetli imbus vida' },
  { productId: 'seed-06', sku: 'SM-M8-934', productName: 'DIN 934 Altı Köşe Somun M8', description: 'Standart metrik altı köşe somun' },
  { productId: 'seed-07', sku: 'SM-M10-SS', productName: 'Paslanmaz Çelik Somun M10', description: 'A2 paslanmaz DIN 934 somun' },
  { productId: 'seed-08', sku: 'PL-M8-125', productName: 'DIN 125 Düz Pul M8', description: 'Galvaniz düz rondela pul' },
  { productId: 'seed-09', sku: 'PL-CAD-01', productName: 'Combo Cadillac Reformer', description: 'Stüdyo tipi kombo cadillac pilates ekipmanı' },
  { productId: 'seed-10', sku: 'PL-CAD-02', productName: 'Cadillac Reformer Ahşap', description: 'Kayın ahşap gövdeli cadillac reformer sistemi' },
  { productId: 'seed-11', sku: 'PL-ACC-01', productName: 'Reformer Yay Seti', description: '5 adet direnç yayı pilates reformer aksesuar seti' },
  { productId: 'seed-12', sku: 'VD-CONFLICT', productName: 'Bombe Başlı Vida M8x30', description: 'DIN 934 Altı Köşe Somun Paslanmaz Çelik' },
  { productId: 'seed-13', sku: 'RARE-X9', productName: 'Özel Prototip Quantum Kalibrasyon Modülü X9', description: 'Tek seferlik ar-ge test modülü' }
];
