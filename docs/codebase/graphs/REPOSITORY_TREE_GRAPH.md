# Repository Full-Tree & AI Knowledge Graph

> Auto-generated on `2026-12-22T12:00:00.781Z` (commit `e933ff2`). Do not hand-edit.

## 1. Repository Root Tree

```mermaid
flowchart LR
  ROOT["ppstok/ (Repository Root)"]
  ROOT --> D__cursor[".cursor/ (1 indexed)"]
  ROOT --> D__github[".github/ (3 indexed)"]
  ROOT --> D__kiro[".kiro/ (1 indexed)"]
  ROOT --> D_backend["backend/ (7 indexed)"]
  ROOT --> D_database["database/ (11 indexed)"]
  ROOT --> D_docs["docs/ (73 indexed)"]
  ROOT --> D_infrastructure["infrastructure/ (2 indexed)"]
  ROOT --> D_references["references/ (3203 indexed)"]
  ROOT --> D_rust["rust/ (112 indexed)"]
  ROOT --> D_scripts["scripts/ (27 indexed)"]
  ROOT --> D_services["services/ (65 indexed)"]
  ROOT --> D_src["src/ (968 indexed)"]
```

## 2. Typed Graph Statistics

| Relation | Edge Count |
|---|---:|
| `CONTAINS` | 5211 |
| `REFERENCES` | 3203 |
| `IMPORTS` | 2389 |
| `BELONGS_TO` | 1203 |
| `TESTS` | 134 |
| `DOCUMENTS` | 82 |
| `CONFIGURES` | 6 |

- **Total Graph Nodes:** 5287
- **Total Graph Edges:** 12228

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
