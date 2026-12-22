# Repository Full-Tree & AI Knowledge Graph

> Auto-generated on `2026-12-22T11:00:40.147Z` (commit `06af617`). Do not hand-edit.

## 1. Repository Root Tree

```mermaid
flowchart LR
  ROOT["ppstok/ (Repository Root)"]
  ROOT --> D__cursor[".cursor/ (1 indexed)"]
  ROOT --> D__github[".github/ (3 indexed)"]
  ROOT --> D__kiro[".kiro/ (1 indexed)"]
  ROOT --> D_backend["backend/ (7 indexed)"]
  ROOT --> D_database["database/ (11 indexed)"]
  ROOT --> D_docs["docs/ (59 indexed)"]
  ROOT --> D_infrastructure["infrastructure/ (2 indexed)"]
  ROOT --> D_references["references/ (3203 indexed)"]
  ROOT --> D_rust["rust/ (112 indexed)"]
  ROOT --> D_scripts["scripts/ (26 indexed)"]
  ROOT --> D_services["services/ (65 indexed)"]
  ROOT --> D_src["src/ (912 indexed)"]
```

## 2. Typed Graph Statistics

| Relation | Edge Count |
|---|---:|
| `CONTAINS` | 5132 |
| `REFERENCES` | 3203 |
| `IMPORTS` | 2253 |
| `BELONGS_TO` | 1146 |
| `TESTS` | 131 |
| `DOCUMENTS` | 68 |
| `CONFIGURES` | 6 |

- **Total Graph Nodes:** 5207
- **Total Graph Edges:** 11939

## 3. Cross-Layer Architecture Flow

```mermaid
flowchart TD
  UI["src/app/features/ (Angular 21 UI)"] --> CORE["src/app/core/ (Domain, Auth, Outbox, WASM)"]
  CORE --> MODELS["src/app/models/ (Shared Contracts)"]
  CORE --> WASM["rust/crates/siparis-wasm (WASM Engine)"]
  CORE -.-> PY_AI["services/ai-service (LLM Streaming / SDK)"]
  CORE -.-> RS_AI["rust/crates/ai-platform-api (Gateway, RAG, RBAC)"]
  CORE -.-> RS_GRAPH["rust/crates/graph-service (Knowledge Graph)"]
  CORE -.-> RS_EW["rust/crates/event-worker (Outbox Relay & DLQ)"]
  RS_EW --> DB["database/ & backend/db/ (PostgreSQL Schemas)"]
  DOCS["docs/ (ADR, Security, Runbooks, Reports, Frontend Design)"] -.-> UI
  DOCS -.-> CORE
  DOCS -.-> RS_AI
  REFS["references/frontend-design/ (6 Pinned Submodules)"] -.-> DOCS
```
