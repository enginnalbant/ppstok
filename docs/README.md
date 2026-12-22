# PPSTOK Dokümantasyon Merkezi

Tüm proje dokümantasyonu işlevsel alanlarına göre gruplandırılmıştır. Kök dizinde yalnızca araç/ajan keşfi için zorunlu giriş dosyaları (`README.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `AI_WORKFLOW.md`, `AI_CHANGE_PROTOCOL.md`, `AI_INDEX_POLICY.md`) tutulur.

| Klasör | Kapsam | Giriş Noktası |
|---|---|---|
| `docs/architecture/` | Genel mimari, modül sahipliği, proje klasör ağacı | [PROJECT_STRUCTURE.md](./architecture/PROJECT_STRUCTURE.md) · [MODULE_OWNERSHIP_AND_SIMPLIFICATION.md](./architecture/MODULE_OWNERSHIP_AND_SIMPLIFICATION.md) · [INVENTREE_ARCHITECTURE.md](./architecture/INVENTREE_ARCHITECTURE.md) |
| `docs/adr/` | Tüm aktif Mimari Karar Kayıtları (`0001`–`0004` & `ADR-001`–`009`) | [README.md](./adr/README.md) |
| `docs/frontend-design/` | Frontend workspace yeniden inşa yönetişimi, referans kataloğu, lisans bildirimleri ve AI tasarım iş akışı | [REFERENCE_CATALOG.md](./frontend-design/REFERENCE_CATALOG.md) · [THIRD_PARTY_NOTICES.md](./frontend-design/THIRD_PARTY_NOTICES.md) · [AI_DESIGN_WORKFLOW.md](./frontend-design/AI_DESIGN_WORKFLOW.md) |
| `docs/security/` | Güvenlik spesifikasyonu, RBAC/ABAC sınırları | [README.md](./security/README.md) · [SECURITY_SPEC.md](./security/SECURITY_SPEC.md) |
| `docs/domain/` | Stok yaşam döngüsü, mutabakat ve finansal belge kuralları | [STOCK_LIFECYCLE_AND_RECONCILIATION.md](./domain/STOCK_LIFECYCLE_AND_RECONCILIATION.md) · [FINANCIAL_DOCUMENTS_AND_CURRENCY.md](./domain/FINANCIAL_DOCUMENTS_AND_CURRENCY.md) |
| `docs/ai-bi/` | Veri sahipliği matrisi ve AI/BI sınırları | [DATA_OWNERSHIP_MATRIX.md](./ai-bi/DATA_OWNERSHIP_MATRIX.md) |
| `docs/aisrp/` | Akıllı stok tanıma (AISRP) kamera/OCR/graf mimarisi | [AISRP_ARCHITECTURE.md](./aisrp/AISRP_ARCHITECTURE.md) · [AI_CAMERA_OCR_WORKFLOW.md](./aisrp/AI_CAMERA_OCR_WORKFLOW.md) |
| `docs/product-intelligence/` | Ürün zekâsı, taksonomi, öğrenme, graf ve değerlendirme | [PRODUCT_INTELLIGENCE_OVERVIEW.md](./product-intelligence/PRODUCT_INTELLIGENCE_OVERVIEW.md) |
| `docs/runbooks/` | Operasyon, kurtarma, yedekleme ve dağıtım prosedürleri | [README.md](./runbooks/README.md) |
| `docs/reports/` | Kalite karnesi ve ölçülmüş performans temel çizgileri | [QUALITY_SCORECARD_EVIDENCE.md](./reports/QUALITY_SCORECARD_EVIDENCE.md) · [PERFORMANCE_BASELINE.md](./reports/PERFORMANCE_BASELINE.md) |
| `docs/codebase/` | **Otomatik üretilen** tam repo ağacı indeksi, AI bağlam paketi ve Mermaid graflar | [README.md](./codebase/README.md) · [AI_ASSISTANT_INDEX.md](./codebase/AI_ASSISTANT_INDEX.md) · [REPOSITORY_TREE_GRAPH.md](./codebase/graphs/REPOSITORY_TREE_GRAPH.md) |
