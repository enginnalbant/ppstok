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

## 2. Engineering Findings & Budgets
- **Numeric / Vectorized ERP Workloads:** Use Rust/WASM linear-memory batch exports for batch financials (`2.36×`), auto-reorder (`4.00×`), and running ledger balances (`5.72×`).
- **Short String Scoring (`0.72×`):** Per-call `TextEncoder` + WASM memory write overhead outweighs folding logic on short single strings. Prefer V8 JS or batched linear-memory string buffers for interactive search boxes.
- **Asset Footprint:** Removing `public/assets/aistudio/` eliminated **~21 MB** of unreferenced assets from the repository and build inputs.
- **Bundle Size (`bun run build`):** Initial total **4.80 MB raw / 991.40 kB gzipped transfer** (lazy-loaded PDF/canvas chunks: `html2canvas` 203.91 kB, `index-es` 170.07 kB, `purify-es` 34.70 kB). Further splitting `echarts`/OCR/`d3` remains a recommended future optimization if initial load budget tightens below 750 kB transfer.

## 3. Staging Soak Work Still Pending
- End-to-end PostgreSQL + Graph + AI API p50/p95 latency measurements under 1k / 10k / 50k concurrent rows in staging (`docker compose --profile ai up --build`).
