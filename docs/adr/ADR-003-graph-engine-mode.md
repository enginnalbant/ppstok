# ADR-003: Graph Engine Mode & Observable Fallback Policy

- **Status:** Accepted
- **Date:** 2026-12-21
- **Scope:** `services/graph-service/`.

## Context
`services/graph-service/requirements.txt` did not install a LadybugDB package, causing silent fallback to a persisted JSON property-graph engine without exposing the active engine mode in health checks.

## Decision
1. **Explicit Engine Mode:** `graph-service` supports `ladybug` (when the `ladybug` driver is installed and healthy) and `property_graph_fallback` (persisted snapshot-backed property graph).
2. **Observable Health Contract:** `GET /api/graph/health` and `GET /health` MUST explicitly report `engineMode` (`ladybug` | `property_graph_fallback`), `persistencePath`, `nodeCount`, `edgeCount`, and `lastRebuildAt`.
3. **No Silent Pretense:** Fallback mode is deliberate, observable, and persisted across container restarts via `GRAPH_SNAPSHOT_PATH`.
4. **Rebuild & Monotonicity:** Graph upserts enforce monotonic `source_version` checks and support full deterministic rebuild from Core ERP data via `POST /api/graph/rebuild`.

## Consequences
- Operators and CI always know which graph engine is active.
- Container restarts preserve graph state and pass rebuild verification tests.
