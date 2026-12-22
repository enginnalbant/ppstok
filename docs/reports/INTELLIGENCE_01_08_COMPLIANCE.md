# Intelligence Specifications (`01`–`08`) — Compliance Matrix

| Spec | Subsystem | Owning Implementation | Status / Verification |
|---|---|---|---|
| `01` | AISRP Input Capture & Camera Runtime | `aisrp-capture-safety.utils.ts`, `core/aisrp/` | **VERIFIED** — presence state machine (`ABSENT → PRESENT_EMITTED → REARMING → ABSENT`), stale sequence rejection, safe QR classification (`autoNavigate: false`) |
| `02` | AISRP Deterministic Resolution & Feedback | `core/aisrp/`, `aisrp-capture-safety.utils.ts` | **VERIFIED** — exact-ID precedence, ambiguity handling, zero direct stock writes |
| `03` | AISRP Test Lab & Label Governance | `core/aisrp/tests/` | **PARTIAL** — synthetic CI fixtures pass; physical Android/HID device lab & official label PDF measurements remain external |
| `04` | AI Runtime, Routing & Failover | `services/ai-service/models/circuit_breaker.py`, `api/main.py` | **VERIFIED** — explicit states (`READY`/`DEGRADED`/`UNAVAILABLE`/`DISABLED`), local-only privacy & vision capability failover guards |
| `05` | RAG Ingestion & Retrieval | `services/ai-service/rag/{persistence,document_engine,chunker}.py` | **VERIFIED** — durable repository (PG/SQLite, fail-closed prod), honest `lexical-hash-v1`, scope/role/expiry/version filters |
| `06` | AI Action Gateway, Execution & Approvals | `services/ai-service/gateway/{action_gateway,approval_hash,persistence}.py` | **VERIFIED** — immutable SHA-256 parameter/scope/tool hash binding, SoD, audit append-only triggers, durable persistence |
| `07` | Product Intelligence, Learning & Taxonomy | `core/domain/product-intelligence/pi-edge-policy.utils.ts` | **VERIFIED** — blocks silent `SIMILAR_TO → SUBSTITUTE_FOR`, requires `VERIFIED` + zero collision + regression + human approval |
| `08` | Knowledge Graph & Projection Rebuild | `services/graph-service/`, `rust/crates/graph-service/` | **VERIFIED** — explicit `engineMode`/`engine_fallback_reason`, atomic snapshots, 200-upsert + 100-replay idempotent soak test |
