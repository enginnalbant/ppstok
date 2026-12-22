# Frontend Reference Graph

```mermaid
flowchart LR
 SP[Superpowers] -->|process| QA[Quality and delivery]
 AP[Apple Design Skill] -->|accessibility and glass rules| AX[Accessibility]
 AP --> GL[Glass material system]
 TS[Taste Skill] -->|art direction| DS[Design System]
 UX[UI UX Pro Max] -->|Angular, tokens, UX| DS
 GC[glasscn-components] -->|variants| GL
 LG[liquidGL] -->|renderer adapter| GPU[GPU effects]
 GL --> SH[Angular Workspace]
 GPU --> GL
 WIN[Window Manager] --> SH
 AI[AI Workspace] --> WIN
 AX --> GL
```

The machine-readable graph is `reference-graph.json`. Use task-specific routing in `AI_REFERENCE_ROUTING.md`; do not load all upstream files into every agent context.
