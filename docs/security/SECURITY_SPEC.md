# Firestore Security Specification

## 1. Core Security Invariants
- **Strict User-Only Data Isolation**: Every user may read, query (`list`), create, update, or delete **only** documents whose `ownerId` equals `request.auth.uid`.
- **Verified Identity Only**: Every rule requires `request.auth != null && request.auth.uid != null && request.auth.token.email_verified == true`. Unauthenticated and anonymous sessions are denied across all collections.
- **No Blanket Reads or Directory Scraping**: `users/{userId}` denies `list` completely and permits `get` only when `request.auth.uid == userId`. All top-level collections enforce `resource.data.ownerId == request.auth.uid` on both `get` and `list` (never `allow list: if isSignedIn();`).
- **Owner Immutability & No Privilege Escalation**:
  - Every `create` verifies `request.resource.data.ownerId == request.auth.uid`.
  - Every `update` verifies `resource.data.ownerId == request.auth.uid && request.resource.data.ownerId == resource.data.ownerId`.
  - `users/{userId}` restricts allowed keys via `hasOnly(...)` so `role`/`isAdmin` fields cannot be injected.
- **Append-Only & State-Locked Audit Collections**:
  - `auditLogs`, `inventoryLedger`, `inventoryEvents`: `update` and `delete` are permanently denied (`if false`).
  - `stockReceipts`: `delete` is denied; `update` allows only `COMPLETED -> REVERSED` with immutable `receiptNumber`, `idempotencyKey`, and `ownerId`.
  - `inventoryCounters`: `delete` is denied; `update` enforces `year` immutability and monotonic `lastSeq == existing().lastSeq + 1`.
  - `integrationOutbox`: `delete` is permanently denied (`// Event history must never be deleted`); `update` denies transitions out of `PUBLISHED`, locks immutable payload/identity fields, and requires monotonic `attemptCount`.
- **Payload & Key Size Hygiene**: Every entity validator caps string lengths, list sizes (`items <= 200`, `history <= 50`), numeric ranges, and top-level key count (`keys().size() <= 60`).
- **Default Deny-All Fallback**: `match /{document=**} { allow read, write: if false; }`.

## 2. Adversarial Threat Matrix (Red Team Payloads)
1. **Cross-User Read/List (`PII Blanket`)**: Authenticated User B attempts `list` on `/cariler` without `where('ownerId', '==', uidB)` or `get` on `/users/{uidA}` -> **DENIED** (`resource.data.ownerId == request.auth.uid` / `allow list: if false`).
2. **Ownership Hijack (`Shadow Update`)**: Authenticated User A attempts `update` on own doc setting `ownerId: uidB`, or attempts `update` on User B's doc -> **DENIED** (`ownerUnchanged()` & `isDocOwner()`).
3. **Anonymous / Unverified Bypass (`Email Spoofing`)**: Anonymous token or unverified email attempts read/write -> **DENIED** (`request.auth.token.email_verified == true`).
4. **Privilege Escalation**: Authenticated User A writes `{ role: 'admin', ownerId: uidA }` to `/users/{uidA}` -> **DENIED** (`hasOnly(...)` on `UserProfile`).
5. **Audit Tampering / Value Poisoning**: Authenticated User A attempts to delete `/integrationOutbox/{id}` or `/inventoryLedger/{id}`, decrement `inventoryCounters.lastSeq`, or push 500 entries into `cariFasonFiyatlar.history` -> **DENIED**.
6. **Path Traversal / Oversized ID**: Single-document `get`/`create`/`update`/`delete` with invalid ID (`..`, > 128 chars) -> **DENIED** (`isValidId(id)`).
