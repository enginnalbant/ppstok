# PPSTOK Performance Baseline Report

> Measured locally on Linux VM (`node v22`, `siparis_engine.wasm` 284,009 bytes, `release` profile) via `bun run bench:wasm` (`scripts/benchmark-wasm.mjs`).

## 1. JS vs Rust/WASM Throughput Benchmarks

| Workload | Volume | JS (ms) | Rust/WASM (ms) | Speedup | Parity | Budget | Status |
|---|---|---:|---:|---:|---|---|---|
| Inventory Valuation | 20 × 100,000 SKUs | 12.61 | 12.26 | 1.03× | `true` | ≤ 50 ms | **PASS** |
| Batch Order Financials | 100,000 items | 7.44 | 3.15 | 2.36× | `true` | ≤ 25 ms | **PASS** |
| Auto-Reorder Batch | 50,000 SKUs | 3.58 | 0.89 | 4.00× | `true` | ≤ 15 ms | **PASS** |
| Cari Running Balances | 50,000 ledger rows | 3.47 | 0.61 | 5.72× | `true` | ≤ 15 ms | **PASS** |
| Turkish Search Score | 20,000 single records | 40.33 | 56.27 | 0.72× | `true` | ≤ 100 ms | **PASS** (note below) |

## 2. 1k / 10k / 50k Row p50 / p95 / p99 Load Benchmarks

> Measured via `node scripts/benchmark-load-p50-p95.mjs` (25 samples + 1 warmup per volume).

| Volume | RSS (MB) | WASM Valuation p50 / p95 / p99 (ms) | WASM Auto-Reorder p50 / p95 / p99 (ms) | WASM Running Balance p50 / p95 / p99 (ms) | TS Reconciliation p50 / p95 / p99 (ms) |
|---:|---:|---|---|---|---|
| 1,000 | 32.6 | 0.009 / 0.019 / 0.054 | 0.012 / 0.037 / 0.051 | 0.009 / 0.010 / 0.010 | 0.363 / 1.306 / 2.899 |
| 10,000 | 51.7 | 0.070 / 0.109 / 0.140 | 0.076 / 0.126 / 0.161 | 0.044 / 0.102 / 0.108 | 2.275 / 4.647 / 8.211 |
| 50,000 | 99.2 | 0.269 / 0.308 / 0.315 | 0.384 / 0.433 / 0.668 | 0.205 / 0.256 / 0.925 | 14.890 / 20.408 / 22.568 |

## 3. Engineering Findings & Budgets
- **Numeric / Vectorized ERP Workloads:** Use Rust/WASM linear-memory batch exports for batch financials (`2.36×`), auto-reorder (`4.00×`), and running ledger balances (`5.72×`). Even at 50,000 rows, every WASM kernel completes under `0.5 ms` p95.
- **Short String Scoring (`0.72×`):** Per-call `TextEncoder` + WASM memory write overhead outweighs folding logic on short single strings. Prefer V8 JS or batched linear-memory string buffers for interactive search boxes.
- **Asset Footprint:** Removing `public/assets/aistudio/` eliminated **~21 MB** of unreferenced assets from the repository and build inputs.
- **Bundle Size (`bun run build`):** Initial total **4.80 MB raw / 992.47 kB transfer** (lazy-loaded PDF/canvas chunks: `html2canvas` 203.91 kB, `index-es` 170.07 kB, `purify-es` 34.70 kB). Further splitting `echarts`/OCR/`d3` remains an optional future optimization if initial load budget tightens below 750 kB transfer.

## 4. Remaining Multi-User Production Soak
- Sustained concurrent PostgreSQL + Graph + AI API traffic soak in production-like staging (`docker compose --profile ai up --build`).
