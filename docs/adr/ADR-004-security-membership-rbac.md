# ADR-004: Verified Identity, Membership Model & Deny-by-Default RBAC/ABAC

- **Status:** Accepted
- **Date:** 2026-12-21
- **Scope:** `src/app/core/database/auth.service.ts`, `services/ai-service/api/main.py`, `services/ai-service/api/auth.py`, `firestore.rules`.

## Context
Previously, `AuthService` initialized `activeRole = 'owner'` and `membershipActive = true`, and Python AI API routes accepted `user_id`, `role`, `actor_id`, and `scope_id` directly from request bodies without server-side principal verification.

## Decision
1. **Deny-by-Default Frontend Auth:** `AuthService` initializes with `activeRole = null` (or `'viewer'` only after verified membership) and `membershipActive = false`, gating protected views on `authReady() && membershipActive()`.
2. **Membership Model:** Firestore `memberships/{membershipId}` (matching `firestore.rules`) stores `{ ownerId, uid, role, active, createdAt, updatedAt }` with revoke-via-`active = false` (no delete, no self-elevation).
3. **Server-Side Principal Verification:** All protected Python AI API endpoints require `Depends(require_verified_principal)` which verifies Firebase ID tokens (or signed service credentials for internal workers) and resolves role/scope from server-side membership, ignoring forged body claims.
4. **Unified Permission Registry:** Fine-grained permissions (`inventory.stock.*`, `purchasing.*`, `finance.*`, `ai.*`, `admin.membership.manage`) are evaluated centrally with scope and ownership checks.

## Consequences
- Forged `role`, `actor_id`, or `scope_id` payloads are rejected with HTTP 401/403.
- Switching account or scope clears cached store, RAG, graph, and optimistic UI state.
