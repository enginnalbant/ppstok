# Backup, Restore & Disaster Recovery Matrix (Doc 13)

| Data Class | Store | Target RPO | Target RTO | Primary Restore Strategy | Verification Gate |
|---|---|---:|---:|---|---|
| **Core Business Facts** | Cloud Firestore (Phase A SoT) | ≤ 15 min | ≤ 60 min | Restore export into isolated staging project | Collection counts + `reconcileStock()` = 0 findings |
| **Core Projections & Relay** | Core PostgreSQL (`integration_outbox`, `consumer_deliveries`, `relay_checkpoints`) | Last backup + replay | ≤ 30 min | Restore DB + idempotent replay from Firestore outbox | Zero duplicate movements; checkpoint matches tail |
| **AI Durable State** | AI PostgreSQL (`rag_documents`, `ai_gateway_approvals`, `ai_audit_logs`) | ≤ 24 h | ≤ 60 min | Encrypted PG restore; re-embed only with versioned model | Audit append-only triggers + doc ACLs intact |
| **Knowledge Graph** | `graph-service` (LadybugDB / snapshot fallback) | Rebuildable | ≤ 15 min | Restore snapshot or rebuild from Core/event stream | Deterministic fingerprint matches expected counts |
| **Source & Release Artifacts** | Git + `bun.lock` + `docs/reports/sbom-inventory.json` | 0 | ≤ 15 min | Rebuild from pinned commit SHA | `bun install --frozen-lockfile` + artifact checksum |
| **Browser Cache** | `localStorage` (non-authoritative) | N/A | N/A | Clear/rebuild; never treat as backup source | Mode badge clearly labels offline/local state |

## Quarterly Restore Drill Evidence Checklist
Record in `docs/reports/` for every executed drill:
1. Start / end UTC timestamps and calculated **RTO / RPO**.
2. Source backup ID, SHA-256 checksum, schema version, and git commit SHA.
3. Restored record counts and inventory/financial reconciliation findings.
4. Graph rebuild fingerprint and AI audit immutability check.
5. Named owners (Core, DB, Graph, AI, Security, Business sign-off) and corrective actions.
