# Application Data Flow Graph

```mermaid
flowchart LR
  UI["Angular OnPush Components (features/*/components, modals)"]
  Svc["Feature Services (signals, forms, actions)"]
  Logic["Pure Logic & Domain Utils (features/*/logic, core/domain)"]
  Wasm["Rust WASM Engine (compute, reconciliation, CSV)"]
  Store["AppStoreService (19 reactive collection signals)"]
  Db["Db Service (core/database/db.service.ts)"]
  FS["Firebase Firestore (realtime onSnapshot + batch writes)"]
  UI -->|"user action"| Svc
  Svc -->|"pure calc"| Logic
  Logic -->|"hot-path FFI"| Wasm
  Svc -->|"save / delete"| Db
  Db -->|"writeDoc / batch"| FS
  FS -->|"onSnapshot stream"| Db
  Db -->|"RxJS Observable"| Store
  Store -->|"Angular Signal"| UI
```
