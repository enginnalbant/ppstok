export type ReferenceEdgeType = 'CONTAINS' | 'INFORMS' | 'CONSTRAINS' | 'IMPLEMENTS' | 'TESTS' | 'LICENSES';

export interface ReferenceRoutingResult {
  readonly query: string;
  readonly intentCategory: string;
  readonly referencePaths: readonly string[];
  readonly ppstokTargetDocs: readonly string[];
  readonly excludedPatterns: readonly string[];
  readonly rationale: string;
}

const EXCLUDED_REFERENCE_PATHS = [
  'references/frontend-design/apple-design-skill/references/hig/',
  'references/frontend-design/liquidGL/assets/'
] as const;

export function routeDesignReferenceQuery(rawQuery: string): ReferenceRoutingResult {
  const q = rawQuery.trim().toLowerCase();

  if (q.includes('drag') || q.includes('window') || q.includes('split')) {
    return {
      query: rawQuery,
      intentCategory: 'shell-window-interaction',
      referencePaths: [
        'references/frontend-design/superpowers/skills/test-driven-development/SKILL.md',
        'references/frontend-design/apple-design-skill/SKILL.md'
      ],
      ppstokTargetDocs: [
        'docs/frontend-design/PRODUCT_EXPERIENCE_AND_CATALOG.md',
        'docs/frontend-design/ARCHITECTURE_AND_DESIGN_SYSTEM.md',
        'src/app/features/shell/quality/accessibility-interaction.utils.ts'
      ],
      excludedPatterns: EXCLUDED_REFERENCE_PATHS,
      rationale: 'Pencere sürükleme/bölme için Superpowers TDD disiplini, PPSTOK etkileşim sözleşmesi ve klavye alternatifi hedeflendi.'
    };
  }

  if (q.includes('glass') || q.includes('cam') || q.includes('toolbar') || q.includes('card')) {
    return {
      query: rawQuery,
      intentCategory: 'liquid-glass-surface',
      referencePaths: [
        'references/frontend-design/apple-design-skill/SKILL.md',
        'references/frontend-design/glasscn-components/README.md',
        'references/frontend-design/liquidGL/package/README.md'
      ],
      ppstokTargetDocs: [
        'docs/frontend-design/ARCHITECTURE_AND_DESIGN_SYSTEM.md',
        'src/app/features/shell/rendering/liquid-lens-manager.utils.ts',
        'src/app/features/shell/rendering/liquid-a11y-policy.utils.ts'
      ],
      excludedPatterns: EXCLUDED_REFERENCE_PATHS,
      rationale: 'Bileşen düzeyinde Liquid Glass için Apple cam kısıtları, glasscn varyantları ve liquidGL geri dönüş belgeleri seçildi (yapısal katmanlara uygulanmaz).'
    };
  }

  if (q.includes('font') || q.includes('typo') || q.includes('color') || q.includes('palette')) {
    return {
      query: rawQuery,
      intentCategory: 'typography-and-color',
      referencePaths: [
        'references/frontend-design/ui-ux-pro-max-skill/README.md',
        'references/frontend-design/taste-skill/SKILL.md'
      ],
      ppstokTargetDocs: [
        'src/assets/fonts/font-manifest.json',
        'src/styles/design-tokens.css',
        'src/app/features/shell/design-system/typography-icons.utils.ts'
      ],
      excludedPatterns: EXCLUDED_REFERENCE_PATHS,
      rationale: 'Tipografi ve renk tokenları için UI UX Pro Max veri seti, Taste tipografi kuralları ve PPSTOK font lisansı seçildi.'
    };
  }

  return {
    query: rawQuery,
    intentCategory: 'operational-dashboard-ui',
    referencePaths: [
      'references/frontend-design/ui-ux-pro-max-skill/README.md',
      'references/frontend-design/taste-skill/SKILL.md'
    ],
    ppstokTargetDocs: [
      'docs/frontend-design/AI_DESIGN_WORKFLOW.md',
      'docs/frontend-design/COMPONENTS_AND_SHELL_CATALOG.md',
      'docs/frontend-design/RENDERING_AI_AND_QUALITY_GATES.md'
    ],
    excludedPatterns: EXCLUDED_REFERENCE_PATHS,
    rationale: 'Operasyonel pano görevi için dar kapsamlı dashboard rehberliği seçildi; pazarlama açılış sayfası kuralları dışlandı.'
  };
}

export interface GraphIntegrityReport {
  readonly valid: boolean;
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly errors: readonly string[];
}

export function validateReferenceGraphIntegrity(graph: {
  nodes?: ReadonlyArray<{ id: string; path?: string }>;
  edges?: ReadonlyArray<{ from?: string; to?: string; source?: string; target?: string; type?: string; relation?: string }>;
}): GraphIntegrityReport {
  const nodes = graph.nodes ?? [];
  const edges = graph.edges ?? [];
  const nodeIds = new Set(nodes.map(n => n.id));
  const errors: string[] = [];

  if (nodes.length === 0) errors.push('Reference graph contains 0 nodes.');
  if (edges.length === 0) errors.push('Reference graph contains 0 edges.');

  for (const node of nodes) {
    if (node.path) {
      for (const excluded of EXCLUDED_REFERENCE_PATHS) {
        if (node.path.includes(excluded)) {
          errors.push(`Excluded asset path referenced in graph node '${node.id}': ${node.path}`);
        }
      }
    }
  }

  for (const edge of edges) {
    const src = edge.from ?? edge.source ?? '';
    const dst = edge.to ?? edge.target ?? '';
    if (!nodeIds.has(src)) errors.push(`Dangling edge source '${src}'.`);
    if (!nodeIds.has(dst)) errors.push(`Dangling edge target '${dst}'.`);
  }

  return { valid: errors.length === 0, nodeCount: nodes.length, edgeCount: edges.length, errors };
}
