# Frontend Design Reference Library

This directory contains six commit-pinned Git submodules. They are reference material for PPSTOK's Angular 21 frontend rebuild, not production application dependencies.

| Source | Pinned revision | Intended contribution |
|---|---|---|
| [Superpowers](https://github.com/obra/superpowers) | `522986dabe61` | Agent engineering workflow, TDD and review |
| [Apple Design Skill](https://github.com/dickwu/apple-design-skill) | `eb3fb3a0dccd` | Accessibility, material and Liquid Glass principles |
| [Taste Skill](https://github.com/Leonxlnx/taste-skill) | `bada7b70eb0c` | Art direction, typography, composition and visual QA |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | `08bf7cb65967` | UX patterns, palettes, typography, Angular guidance |
| [liquidGL](https://github.com/naughtyduk/liquidGL) | `88f681ab7035` | Optical glass rendering adapter reference |
| [glasscn-components](https://github.com/kostyniuk/glasscn-components) | `15aa50012e6b` | Glass variants and component design reference |

## Checkout and index

Fresh clone:

```bash
git clone --recurse-submodules https://github.com/enginnalbant/ppstok.git
```

Existing checkout:

```bash
git submodule sync --recursive
git submodule update --init --recursive
bun run references:sync
```

The sync command validates all six pinned SHAs, then rebuilds and validates PPSTOK's existing file/symbol/tree index and graph. Do not hand-edit generated files under `docs/codebase/indexes/` or `docs/codebase/graphs/`.

## Important boundary

PPSTOK remains Angular 21. glasscn is React/shadcn-based and is a visual/behavior reference only; its React runtime is not added. liquidGL is optional and has a CSS fallback. Apple HIG text and excluded demo assets are not automatically licensed by a repository's root MIT license. See `THIRD_PARTY_NOTICES.md`.
