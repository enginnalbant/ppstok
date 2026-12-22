export type DesignTaskKind =
  | 'new-shell-capability'
  | 'new-component'
  | 'existing-feature-migration'
  | 'visual-polish'
  | 'defect-correction';

export interface DesignReferenceRoute {
  readonly repoId: string;
  readonly paths: readonly string[];
  readonly forbiddenPaths: readonly string[];
}

const HIG_FORBIDDEN = ['references/hig/', 'references/hig-lookup.md'] as const;
const TASTE_FORBIDDEN = ['assets/', 'examples/'] as const;
const GLASSCN_FORBIDDEN = ['app/', 'public/'] as const;
const PROMAX_FORBIDDEN = ['cli/assets/fonts/'] as const;

const route = (
  repoId: string,
  paths: readonly string[],
  forbiddenPaths: readonly string[] = []
): DesignReferenceRoute => ({ repoId, paths, forbiddenPaths });

const R = 'references/frontend-design';

const REFERENCE_ROUTING_TABLE: Readonly<Record<DesignTaskKind, readonly DesignReferenceRoute[]>> = {
  'new-shell-capability': [
    route('superpowers', [`${R}/superpowers/skills/writing-plans/SKILL.md`]),
    route('apple-design-skill', [`${R}/apple-design-skill/references/tokens.md`, `${R}/apple-design-skill/references/cross-platform.md`], HIG_FORBIDDEN),
    route('ui-ux-pro-max-skill', [`${R}/ui-ux-pro-max-skill/.claude/skills/ui-ux-pro-max/data/stacks/angular.csv`], PROMAX_FORBIDDEN),
    route('glasscn-components', [`${R}/glasscn-components/app/globals.css`], GLASSCN_FORBIDDEN)
  ],
  'new-component': [
    route('glasscn-components', [`${R}/glasscn-components/app/globals.css`, `${R}/glasscn-components/components/ui/glasscn/glass-card.tsx`], GLASSCN_FORBIDDEN),
    route('apple-design-skill', [`${R}/apple-design-skill/references/tokens.md`, `${R}/apple-design-skill/references/web-build.md`], HIG_FORBIDDEN),
    route('taste-skill', [`${R}/taste-skill/skills/taste-skill/references/craft.md`], TASTE_FORBIDDEN)
  ],
  'existing-feature-migration': [
    route('superpowers', [`${R}/superpowers/skills/test-driven-development/SKILL.md`]),
    route('ui-ux-pro-max-skill', [`${R}/ui-ux-pro-max-skill/.claude/skills/ui-ux-pro-max/data/stacks/angular.csv`], PROMAX_FORBIDDEN),
    route('taste-skill', [`${R}/taste-skill/skills/taste-skill/references/compose.md`], TASTE_FORBIDDEN)
  ],
  'visual-polish': [
    route('taste-skill', [`${R}/taste-skill/skills/taste-skill/references/craft.md`, `${R}/taste-skill/skills/taste-skill/references/gate.md`], TASTE_FORBIDDEN),
    route('apple-design-skill', [`${R}/apple-design-skill/references/tokens.md`, `${R}/apple-design-skill/scripts/contrast.mjs`], HIG_FORBIDDEN)
  ],
  'defect-correction': [
    route('superpowers', [`${R}/superpowers/skills/systematic-debugging/SKILL.md`, `${R}/superpowers/skills/test-driven-development/SKILL.md`]),
    route('apple-design-skill', [`${R}/apple-design-skill/references/code-audit.md`], HIG_FORBIDDEN)
  ]
};

export function selectReferencesForTask(kind: DesignTaskKind): readonly DesignReferenceRoute[] {
  return REFERENCE_ROUTING_TABLE[kind];
}
