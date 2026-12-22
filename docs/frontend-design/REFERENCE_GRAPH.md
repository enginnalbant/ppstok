# Frontend Reference Knowledge Graph

```mermaid
flowchart LR
  SP["Superpowers (522986dabe61)"] -->|workflow & TDD| DL["Delivery & Rollout Gates"]
  AP["Apple Design Skill (eb3fb3a0dccd)"] -->|HIG & a11y| AX["Accessibility Policy"]
  AP -->|glass restraint| GL["Component-Only Liquid Glass"]
  TS["Taste Skill (bada7b70eb0c)"] -->|dashboard craft| Q["Visual Quality Scorecard"]
  UX["UI UX Pro Max (08bf7cb65967)"] -->|Angular 21 / tokens| DS["Design System"]
  GC["glasscn-components (15aa50012e6b)"] -->|material variants| GL
  LG["liquidGL (88f681ab7035)"] -->|optional GPU adapter| GPU["Rendering & Budgets"]
  GL --> SH["Angular 21 Workspace Shell"]
  GPU --> GL
  AX --> GL
  DS --> SH
  W["Window Manager & Split State"] --> SH
  AI["AI Workspace & Action Safety"] --> W
  Q --> SH
  DL --> Q
```

## Canonical Narrow Routing Examples

- **`window drag`:** Superpowers TDD + Apple split/interaction + `PRODUCT_EXPERIENCE_AND_CATALOG.md` + `accessibility-interaction.utils.ts`.
- **`glass card` / `glass toolbar`:** Apple glass restraint + glasscn variants + liquidGL adapter docs + `src/styles/glass-materials.css` + `liquid-lens-manager.utils.ts`.
- **`font` / `typography`:** UI UX Pro Max font pairing data + Taste typography rules + `src/assets/fonts/font-manifest.json` + `typography-icons.utils.ts`.
- **`responsive operational grid`:** UI UX Pro Max Angular data + `operational-data-grid.utils.ts` + `responsive-adaptation.utils.ts`.

Machine-readable graph: `docs/frontend-design/reference-graph.json`.  
Pinned revisions & license exclusions: `docs/frontend-design/reference-manifest.json` and `docs/frontend-design/THIRD_PARTY_NOTICES.md`.
