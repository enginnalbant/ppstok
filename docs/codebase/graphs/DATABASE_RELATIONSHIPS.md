# Database & Firestore Collection Relationship Graph

```mermaid
erDiagram
  cariler ||--o{ siparisler : "cariId"
  cariler ||--o{ cariHareketleri : "cariId"
  cariler ||--o{ mutabakatlar : "cariId"
  cariler ||--o{ fasonIsler : "subcontractorId"
  cariler ||--o{ cariFasonFiyatlar : "cariId"
  stoklar ||--o{ stokHareketleri : "productCode"
  stoklar ||--o{ talepler : "productCode"
  stoklar ||--o{ cariFasonFiyatlar : "productCode"
  talepler }o--o| plannedOrders : "convertedTo"
  plannedOrders }o--o| siparisler : "approvedOrder"
  notebooks ||--o{ notes : "notebookId"
```
