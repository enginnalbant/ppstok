export type DeliveryWaveId = 'W0' | 'W1' | 'W2' | 'W3' | 'W4' | 'W5' | 'W6' | 'W7';
export type RiskSeverity = 'P0' | 'P1' | 'P2';
export type RiskClass =
  | 'product'
  | 'architecture'
  | 'accessibility'
  | 'performance'
  | 'security-privacy'
  | 'licensing'
  | 'delivery'
  | 'maintenance';

export interface DeliveryWaveSpec {
  readonly wave: DeliveryWaveId;
  readonly title: string;
  readonly dependsOn: readonly DeliveryWaveId[];
  readonly rollbackCheckpoint: string;
}

export const DELIVERY_WAVE_BACKLOG: readonly DeliveryWaveSpec[] = [
  { wave: 'W0', title: 'Reference Library, Manifest, Index & Governance', dependsOn: [], rollbackCheckpoint: 'Revert submodule & governance docs only' },
  { wave: 'W1', title: 'Design System Tokens, Palette, Typography & Primitives', dependsOn: ['W0'], rollbackCheckpoint: 'Unused token/UI slice; zero production route change' },
  { wave: 'W2', title: 'Shell Chrome (Z0, Header, Dock, Layer/Overlay Coordinator)', dependsOn: ['W1'], rollbackCheckpoint: 'Feature flag ?shell=legacy' },
  { wave: 'W3', title: 'Workspace App Registry, Window Manager & Keyboard/Drag', dependsOn: ['W2'], rollbackCheckpoint: 'Fallback to full-page route mode' },
  { wave: 'W4', title: 'Split Layouts, Snap, Multi-Desktop & Persistence', dependsOn: ['W3'], rollbackCheckpoint: 'Reset presentation preferences only' },
  { wave: 'W5', title: 'Incremental Feature Migration (Inventory -> AI)', dependsOn: ['W3'], rollbackCheckpoint: 'Per-feature legacy route toggle' },
  { wave: 'W6', title: 'Optional GPU Rendering (liquidGL, Motion, Three.js)', dependsOn: ['W2'], rollbackCheckpoint: 'Disable liquid-effects / three-background flags' },
  { wave: 'W7', title: 'AI Workspace Personalization, Appearance Studio & Release', dependsOn: ['W4', 'W5', 'W6'], rollbackCheckpoint: 'Disable ai-workspace-suggestions flag' }
];

export interface FrontendRiskEntry {
  readonly id: string;
  readonly severity: RiskSeverity;
  readonly riskClass: RiskClass;
  readonly owner: string;
  readonly title: string;
  readonly detection: string;
  readonly mitigation: string;
  readonly rollback: string;
  readonly targetMilestone: DeliveryWaveId;
  readonly fallbackTested: boolean;
}

export const FRONTEND_RISK_REGISTER: readonly FrontendRiskEntry[] = [
  {
    id: 'RSK-FE-01',
    severity: 'P0',
    riskClass: 'security-privacy',
    owner: 'Security & Frontend Platform',
    title: 'AI workspace actions bypassing domain authorization or faking executed state',
    detection: 'ai-experience-and-safety.spec.ts + backend Action Gateway audit',
    mitigation: '10-state action machine with snapshot hash & server-verified executed gate',
    rollback: 'Disable ai-workspace-suggestions flag; route to legacy AI screen',
    targetMilestone: 'W7',
    fallbackTested: true
  },
  {
    id: 'RSK-FE-02',
    severity: 'P1',
    riskClass: 'performance',
    owner: 'Frontend Platform',
    title: 'WebGPU/WebGL context loss or unbounded GPU lens loop degrading laptop FPS',
    detection: 'rendering-engines.spec.ts + >100ms long-task tier demotion',
    mitigation: 'Max 3 GPU lenses, DPR <= 1.5, hidden-tab pause, CSS glass fallback',
    rollback: 'Disable liquid-effects and three-background flags',
    targetMilestone: 'W6',
    fallbackTested: true
  },
  {
    id: 'RSK-FE-03',
    severity: 'P1',
    riskClass: 'accessibility',
    owner: 'Product Design & QA',
    title: 'Translucent glass damaging contrast over dynamic wallpapers or blocking keyboard users',
    detection: 'liquid-a11y-policy & accessibility-interaction unit suites + browser audit',
    mitigation: 'OS reduced-transparency/high-contrast override + keyboard alternatives for all 6 pointer ops',
    rollback: 'Force Safe tier opaque surfaces',
    targetMilestone: 'W6',
    fallbackTested: true
  },
  {
    id: 'RSK-FE-04',
    severity: 'P1',
    riskClass: 'licensing',
    owner: 'Frontend Platform & Release/Ops',
    title: 'Shipping excluded upstream assets (Apple HIG text, liquidGL demo assets) or React runtime',
    detection: 'bun run verify:frontend-governance CI gate',
    mitigation: 'Automated SPDX, zero-React, and excluded-path scanner on every commit',
    rollback: 'Revert commit and re-pin submodule SHA',
    targetMilestone: 'W0',
    fallbackTested: true
  },
  {
    id: 'RSK-FE-05',
    severity: 'P1',
    riskClass: 'architecture',
    owner: 'Frontend Platform',
    title: 'Workspace persistence corruption or multi-tab state conflict stranding windows',
    detection: 'workspace-persistence.spec.ts + schema version guard',
    mitigation: 'Versioned presentation-only storage with one-click reset and safe reclamping',
    rollback: 'Reset presentation preferences without touching business records',
    targetMilestone: 'W4',
    fallbackTested: true
  }
];

export function validateWaveDependencies(waves: readonly DeliveryWaveSpec[] = DELIVERY_WAVE_BACKLOG): {
  valid: boolean;
  errors: readonly string[];
} {
  const seen = new Set<DeliveryWaveId>();
  const errors: string[] = [];
  for (const w of waves) {
    for (const dep of w.dependsOn) {
      if (!seen.has(dep)) {
        errors.push(`Wave ${w.wave} depends on ${dep} which has not appeared earlier.`);
      }
    }
    seen.add(w.wave);
  }
  return { valid: errors.length === 0, errors };
}

export function auditRiskRegister(entries: readonly FrontendRiskEntry[] = FRONTEND_RISK_REGISTER): {
  passed: boolean;
  gaps: readonly string[];
} {
  const gaps: string[] = [];
  for (const r of entries) {
    if (r.severity === 'P0' || r.severity === 'P1') {
      if (!r.owner.trim() || !r.detection.trim() || !r.mitigation.trim() || !r.rollback.trim()) {
        gaps.push(`${r.id} missing required P0/P1 operational ownership fields.`);
      }
      if (!r.fallbackTested) {
        gaps.push(`${r.id} fallback has not been verified.`);
      }
    }
  }
  return { passed: gaps.length === 0, gaps };
}
