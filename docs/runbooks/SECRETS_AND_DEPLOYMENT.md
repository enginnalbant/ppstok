# Runbook: Secrets Management, Deployment & Release Checklist

> Covers Guide 05 (Security) and Guide 07 (Deployment & DevOps).

## 1. Credential Isolation
- `core-postgres` (`CORE_DB_USER` / `CORE_DB_PASSWORD`) and `ai-postgres` (`AI_DB_USER` / `AI_DB_PASSWORD`) MUST use distinct credentials on isolated Docker networks (`core-net`, `ai-net`).
- Never commit `.env*`, `*.pem`, `*.key`, or service account JSON files; `.dockerignore` excludes them from all three Python service images.
- AI API user requests require Firebase ID tokens verified server-side (`services/ai-service/api/auth.py`). Internal worker-to-service calls use separate `AI_SERVICE_AUTH_SECRET` signed credentials.

## 2. Container Security & Health
- All Python services (`ai-service`, `graph-service`, `event-worker`) build from pinned `python:3.12.10-slim` with pinned `requirements.txt` and run as non-root `appuser`.
- Health endpoints:
  - `ai-service`: `GET /api/health/ai`
  - `graph-service`: `GET /api/health/graph` (and `/api/graph/health`) — reports explicit `engineMode`

## 3. Release Verification Checklist
1. `bun install --frozen-lockfile`
2. `bun run verify:release` (typecheck, TS unit tests, Python compile + unit/security tests, Rust fmt/clippy/tests, WASM smoke, `check:arch`, `index:check`, `docker compose config`, Angular production build)
3. Verify zero open P0/P1 findings and fresh `docs/codebase/` index.
4. Build and smoke-test Docker images with `docker compose --profile ai up --build -d`.
