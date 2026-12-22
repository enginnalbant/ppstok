# Performance Workload Profiles & SLO Targets (Docs 12 & 14)

## 1. Canonical Workload Profiles

| Profile | Products | Warehouses / Locations | Concurrent Users | Outbox Burst | RAG Chunks |
|---|---:|---:|---:|---:|---:|
| Small Business | 2,500 | 2 | 5 | 100 events | 5,000 |
| Growing Operation | 10,000 | 10 | 20 | 500 events | 25,000 |
| Heavy Catalogue | 50,000 | 50 | 50 | 2,000 events | 100,000 |

## 2. Initial SLO & Latency Targets

| Path | Availability / Correctness | Latency Budget | Current Evidence |
|---|---|---|---|
| Core read API / UI data load | 99.5% monthly | p95 < 300 ms (10k search) | TS reconciliation 50k rows `p95 = 20.4 ms` (`docs/reports/PERFORMANCE_BASELINE.md`) |
| Core write command | 99.9% valid commands | p95 < 800 ms, p99 < 2 s | Atomic tx + idempotency verified via Emulator 7/7 |
| Barcode exact match (edge) | Deterministic exact-ID first | p95 < 150 ms post-decode | Zero AI call for verified barcodes |
| Event projection lag | Zero duplicate business effects | p95 < 60 s normal load | Local `graph-service` upsert soak `p95 = 23.6 ms` (200 req, 100 replays) |
| RAG retrieval (excl. LLM) | Zero cross-scope/role leak | p95 < 1.5 s | `lexical-hash-v1` (384d) durable adapter verified |
| WASM deterministic batch math | Parity with TS fallback | p95 < 1 ms (50k rows) | `siparis_engine.wasm` 284 KB, `p95 < 0.5 ms` |
| AI assistant first token | Graceful local-BI fallback | p95 < 5 s (configured local LLM) | Staging LLM provider pending |

## 3. Load & Soak Protocol
1. Record dataset seed, hardware, DB settings, and git commit SHA.
2. Warm up before sampling; report p50/p95/p99, throughput, error rate, RSS, and queue lag.
3. Run 30-min smoke, 2-hour soak, and burst/recovery scenarios in staging.
4. Always run post-load reconciliation (`reconcileStock()` = 0 findings, graph counts intact).
