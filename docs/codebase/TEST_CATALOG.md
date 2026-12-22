# Test & Validation Catalog

- **Test Files:** 97
- **Total Test Cases:** 399
- **Node Unit Test Command:** `npm test`
- **Rust Unit Test Command:** `npm run check:rust`

## Test Files
| File | Framework | Cases | Tested Modules |
|---|---|---:|---|
| `rust/crates/ai-platform-api/tests/integration.rs` | cargo test | 3 | rust/ai-platform-api |
| `rust/crates/aisrp-api/src/tests.rs` | cargo test | 0 | rust/aisrp-api |
| `rust/crates/aisrp-core/src/tests.rs` | cargo test | 5 | rust/aisrp-core |
| `rust/crates/event-worker/tests/integration.rs` | cargo test | 3 | rust/event-worker |
| `rust/crates/graph-service/tests/integration.rs` | cargo test | 3 | rust/graph-service |
| `rust/crates/product-intelligence-core/src/tests.rs` | cargo test | 4 | rust/product-intelligence-core |
| `rust/crates/siparis-cli/src/tests.rs` | cargo test | 3 | rust/siparis-cli |
| `rust/crates/siparis-domain/src/tests_core.rs` | cargo test | 5 | rust/siparis-domain |
| `rust/crates/siparis-domain/src/tests_extended.rs` | cargo test | 5 | rust/siparis-domain |
| `rust/crates/siparis-wasm/src/tests.rs` | cargo test | 5 | rust/siparis-wasm |
| `services/ai-service/tests/test_gateway_rag_d2.py` | node:test | 0 | inferred |
| `services/ai-service/tests/test_intelligence_guardrails.py` | node:test | 0 | inferred |
| `services/ai-service/tests/test_observability_and_config.py` | node:test | 0 | inferred |
| `services/ai-service/tests/test_rag_persistence_and_embedding.py` | node:test | 0 | inferred |
| `services/ai-service/tests/test_security_and_gateway_remediation.py` | node:test | 0 | inferred |
| `services/event-worker/tests/fake_pg_helpers.py` | node:test | 0 | inferred |
| `services/event-worker/tests/test_firestore_relay.py` | node:test | 0 | inferred |
| `services/event-worker/tests/test_outbox_bridge_and_graph.py` | node:test | 0 | inferred |
| `services/event-worker/tests/test_relay_checkpoint_persistence.py` | node:test | 0 | inferred |
| `services/graph-service/tests/test_snapshot_and_health.py` | node:test | 0 | inferred |
| `src/app/core/aisrp/catalog-knowledge/tests/catalog-codes.spec.ts` | node:test | 6 | core/aisrp |
| `src/app/core/aisrp/catalog-knowledge/tests/catalog-intelligence.spec.ts` | node:test | 5 | core/aisrp |
| `src/app/core/aisrp/tests/ai-camera-intelligence.spec.ts` | node:test | 5 | models, core/aisrp |
| `src/app/core/aisrp/tests/aisrp-intelligence-compliance.spec.ts` | node:test | 4 | core/aisrp, core/domain |
| `src/app/core/aisrp/tests/aisrp-stabilization.spec.ts` | node:test | 6 | models, core/aisrp |
| `src/app/core/aisrp/tests/identity-and-graph.spec.ts` | node:test | 9 | models, core/aisrp |
| `src/app/core/aisrp/tests/inventory-scope-cutover.spec.ts` | node:test | 5 | core/domain, core/aisrp, models |
| `src/app/core/aisrp/tests/recognition.spec.ts` | node:test | 13 | core/aisrp |
| `src/app/core/aisrp/tests/reference-vault-and-report.spec.ts` | node:test | 3 | models, core/aisrp |
| `src/app/core/aisrp/tests/scan-popup-multiscan.spec.ts` | node:test | 5 | models, core/aisrp |
| `src/app/core/aisrp/tests/session-engine.spec.ts` | node:test | 6 | models, core/aisrp |
| `src/app/core/aisrp/tests/visual-recognition.spec.ts` | node:test | 5 | models, core/aisrp |
| `src/app/core/database/firestore-rules-matrix.spec.ts` | node:test | 4 | inferred |
| `src/app/core/domain/client-platform-and-tenant.spec.ts` | node:test | 5 | core/domain |
| `src/app/core/domain/core-domain-invariants.spec.ts` | node:test | 5 | models, core/domain |
| `src/app/core/domain/inventory-reconciliation.spec.ts` | node:test | 2 | models, core/domain |
| `src/app/core/domain/product-intelligence/pi-port-classifier.spec.ts` | node:test | 3 | core/domain |
| `src/app/core/domain/product-intelligence/product-intelligence.spec.ts` | node:test | 5 | core/domain |
| `src/app/core/domain/tests/access-control-security.spec.ts` | node:test | 6 | core/domain, core/database |
| `src/app/core/domain/tests/analytics-kpi.spec.ts` | node:test | 4 | core/domain, models |
| `src/app/core/domain/tests/backup-restore-reconciliation-drill.spec.ts` | node:test | 2 | models, core/outbox, core/domain |
| `src/app/core/domain/tests/ci-contract.spec.ts` | node:test | 3 | inferred |
| `src/app/core/domain/tests/core-utils.spec.ts` | node:test | 7 | core/domain, core/import-export, core/wasm, models |
| `src/app/core/domain/tests/csv-import-review.spec.ts` | node:test | 3 | core/domain, core/import-export |
| `src/app/core/domain/tests/docs-compose-contract.spec.ts` | node:test | 3 | inferred |
| `src/app/core/domain/tests/financial-document.spec.ts` | node:test | 3 | models, core/domain, core/pdf |
| `src/app/core/domain/tests/order-financial.spec.ts` | node:test | 7 | core/domain, models |
| `src/app/core/domain/tests/receive-stock-command.spec.ts` | node:test | 6 | core/domain |
| `src/app/core/domain/tests/reverse-stock-receipt.spec.ts` | node:test | 4 | core/domain |
| `src/app/core/domain/tests/stock-command-harness.utils.ts` | node:test | 0 | models, core/domain |
| `src/app/core/domain/tests/stock-lifecycle-commands.spec.ts` | node:test | 3 | core/domain |
| `src/app/core/domain/tests/stock-reconciliation.spec.ts` | node:test | 2 | core/domain |
| `src/app/core/outbox/outbox-bridge-d1.spec.ts` | node:test | 3 | models, core/domain, core/outbox |
| `src/app/core/outbox/outbox-event.builder.spec.ts` | node:test | 7 | models, core/outbox |
| `src/app/core/outbox/phase1-3-contracts.spec.ts` | node:test | 5 | inferred |
| `src/app/core/recognition/tests/recognition-intelligence.spec.ts` | node:test | 8 | models, core/recognition |
| `src/app/core/wasm/wasm-engine.spec.ts` | node:test | 2 | core/wasm, core/domain |
| `src/app/core/wasm/wasm-extended.spec.ts` | node:test | 3 | core/wasm |
| `src/app/core/wasm/wasm-reconciliation.spec.ts` | node:test | 2 | core/wasm |
| `src/app/features/ai-assistant/engines/ai-backend-client.spec.ts` | node:test | 3 | features/ai-assistant |
| `src/app/features/ai-assistant/engines/ai-bi-analyzers.spec.ts` | node:test | 5 | models, features/ai-assistant |
| `src/app/features/ai-assistant/engines/ai-governance-d2.spec.ts` | node:test | 3 | core/domain, features/ai-assistant |
| `src/app/features/ai-assistant/engines/phase10-12-analytics-learning.spec.ts` | node:test | 4 | features/ai-assistant |
| `src/app/features/ai-assistant/engines/phase6-7-graph-outbox.spec.ts` | node:test | 4 | models, features/ai-assistant |
| `src/app/features/ai-assistant/engines/phase8-9-gateway-rag.spec.ts` | node:test | 6 | features/ai-assistant |
| `src/app/features/ai-assistant/engines/repo-tree-knowledge.spec.ts` | node:test | 4 | features/ai-assistant |
| `src/app/features/ai-assistant/engines/wave1-data-safety.spec.ts` | node:test | 3 | models, features/ai-assistant |
| `src/app/features/cari/logic/cari-financial-sync.spec.ts` | node:test | 1 | models, core/domain, features/cari |
| `src/app/features/cari/logic/cari-view-helpers.spec.ts` | node:test | 3 | models, features/cari |
| `src/app/features/dashboard/tests/dashboard-view.spec.ts` | node:test | 3 | features/dashboard |
| `src/app/features/inventory/tests/barcode-label-ocr.spec.ts` | node:test | 11 | models, features/inventory |
| `src/app/features/inventory/tests/duplicate-scan-guard.spec.ts` | node:test | 7 | features/inventory |
| `src/app/features/inventory/tests/inventory-engines.spec.ts` | node:test | 6 | models, features/inventory |
| `src/app/features/inventory/tests/inventory-intelligence-and-quotes.spec.ts` | node:test | 4 | models, features/inventory |
| `src/app/features/inventory/tests/inventory-ledger-view.spec.ts` | node:test | 4 | models, features/inventory |
| `src/app/features/inventory/tests/inventory-ops-view.spec.ts` | node:test | 3 | models, features/inventory |
| `src/app/features/inventory/tests/inventory-view-helpers.spec.ts` | node:test | 5 | models, features/inventory |
| `src/app/features/inventory/tests/remediation.spec.ts` | node:test | 5 | core/domain, features/inventory, models |
| `src/app/features/inventory/tests/stock-movement-wizard.spec.ts` | node:test | 6 | models, features/inventory |
| `src/app/features/inventory/tests/stock-selection.spec.ts` | node:test | 7 | features/inventory |
| `src/app/features/inventory/tests/stock-wizard-grouping.spec.ts` | node:test | 2 | core/import-export, features/inventory |
| `src/app/features/inventory/tests/stock-wizard-view.spec.ts` | node:test | 6 | models, core/import-export, features/inventory |
| `src/app/features/mal-kabul/logic/mal-kabul-vertical-slice.spec.ts` | node:test | 3 | core/domain, models, features/mal-kabul |
| `src/app/features/purchasing/tests/requisition-selection.spec.ts` | node:test | 5 | features/purchasing |
| `src/app/features/shell/liquid-glass/engine/liquid-glass-engine.spec.ts` | node:test | 10 | features/shell |
| `src/app/features/shell/tests/ai-experience-and-safety.spec.ts` | node:test | 3 | features/shell |
| `src/app/features/shell/tests/architecture-design-system.spec.ts` | node:test | 6 | features/shell |
| `src/app/features/shell/tests/components-and-shell-subsystems.spec.ts` | node:test | 6 | core/domain, features/shell |
| `src/app/features/shell/tests/delivery-and-reference-graph.spec.ts` | node:test | 4 | features/shell |
| `src/app/features/shell/tests/glasscn-component-kit.spec.ts` | node:test | 2 | features/shell |
| `src/app/features/shell/tests/liquid-glass-foundation.spec.ts` | node:test | 5 | features/shell |
| `src/app/features/shell/tests/quality-security-scorecard.spec.ts` | node:test | 5 | features/shell |
| `src/app/features/shell/tests/rendering-engines.spec.ts` | node:test | 6 | features/shell |
| `src/app/features/shell/tests/shell-governance.spec.ts` | node:test | 8 | core/state, features/shell |
| `src/app/features/shell/tests/workspace-interaction-model.spec.ts` | node:test | 6 | features/shell |
| `src/app/features/shell/tests/workspace-product-catalog.spec.ts` | node:test | 6 | core/domain, features/shell |
| `src/tests/phase3-glasscn-accessibility.spec.ts` | node:test | 4 | inferred |

## Modules Without Direct Unit Tests
- `core/AGENTS.md`
- `core/charts`
- `core/product-intelligence`
- `core/seed`
- `features/aisrp`
- `features/fason`
- `features/islerim`
- `features/local-db`
- `features/orders`
- `features/planning`
- `features/product-intelligence`
- `features/tools`
- `rust/product-intelligence-api`
