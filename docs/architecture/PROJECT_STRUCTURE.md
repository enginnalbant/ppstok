# PPSTOK Canonical Project Structure

> Clean bounded-context directory tree separating Angular frontend, isolated Node/Drizzle server config, Rust backend crates, thin Python SDK adapters, database migrations, and governance docs.

```text
ppstok/
├── Cargo.toml                     # Unified Rust workspace (10 crates)
├── angular.json                   # Angular 21 application config (serves src/assets/)
├── docker-compose.yml             # Isolated Core PG, AI PG, AI/Graph/Event-Worker profiles
├── firestore.rules                # Phase A Cloud Firestore security rules (SoT)
├── package.json                   # Bun/Node scripts & unified verify:release gate
├── src/                           # 100% pure browser Angular 21 frontend
│   ├── app/
│   │   ├── models/                # Pure TypeScript domain types (no layer deps)
│   │   ├── core/                  # Adapters, domain commands, WASM bridge, state, auth
│   │   └── features/              # Feature UI modules (inventory, purchasing, fason, ai-assistant, ...)
│   └── assets/
│       ├── catalog/               # Canonical CSV & JSON product catalogs
│       ├── icons/                 # PWA icons
│       └── wasm/                  # Compiled siparis_engine.wasm target output
├── backend/                       # Isolated server-only TS/Node Drizzle schema & admin helper
│   ├── db/                        # Phase B PostgreSQL Drizzle schemas & config
│   └── lib/                       # Server-side firebase-admin initializer
├── rust/
│   ├── AGENTS.md                  # Rust workspace rules (<= 200 effective lines/file)
│   └── crates/
│       ├── siparis-domain/        # Pure deterministic ERP math & domain logic
│       ├── siparis-wasm/          # WebAssembly C-ABI FFI bridge
│       ├── siparis-cli/           # Arch check, SHA-256 index-check & query CLI
│       ├── aisrp-core/            # AISRP recognition, GS1, identity & graph core
│       ├── aisrp-api/             # Axum HTTP server (/api/v1/aisrp/*)
│       ├── product-intelligence-core/  # Product taxonomy & classification engine
│       ├── product-intelligence-api/   # Axum HTTP server (/api/v1/pi/*)
│       ├── graph-service/         # Rust Axum replacement for Python graph-service
│       ├── event-worker/          # Rust outbox envelope/retry/router/relay engine & health API
│       └── ai-platform-api/       # Rust Axum deterministic AI Auth, Gateway, RAG, Learning, Eval API
├── services/                      # Slim, modular Python SDK adapters (LLM, Firebase Admin, Docling)
│   ├── ai-service/                # Split modules: api/, gateway/, rag/, learning/, evaluation/, analytics/
│   ├── event-worker/              # Firestore Admin relay adapter + PG loop
│   └── graph-service/             # Optional LadybugDB embedded binding wrapper
├── database/                      # SQL migrations (core/ & ai/)
├── drizzle/                       # Drizzle migration metadata
├── migrations/                    # Historical AISRP SQL migrations
├── scripts/                       # CI test runner, indexer & smoke verifiers
└── docs/
    ├── adr/                       # Architecture Decision Records (ADR-001..ADR-005)
    ├── architecture/              # Structure, ownership, InvenTree reference & simplification
    ├── ai-bi/                     # Data ownership matrix & AI-BI specs
    ├── aisrp/                     # AISRP architecture docs
    ├── codebase/                  # Auto-generated machine indexes, graphs & health reports
    ├── domain/                    # Stock lifecycle & reconciliation specifications
    ├── product-intelligence/      # Product intelligence docs
    ├── reports/                   # Quality scorecard & evidence reports
    └── runbooks/                  # DLQ, recovery, secrets & deployment runbooks
```
