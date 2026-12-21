# ADR-0004: Ortam İzolasyonu, RBAC Matrisi, Kalıcı Action Gateway ve RAG Yetkilendirmesi

- **Durum:** Kabul Edildi
- **Bağlam:** Demo/önizleme/üretim ortamlarının karışması, bellek-içi AI onay kayıtlarının yeniden başlatmada kaybolması ve kapsam/rol filtresiz RAG araması veri güvenliği riski oluşturuyordu.

## Karar
1. **Ortam ve Oturum İzolasyonu:** Uygulama çalışma ortamı (`demo`, `preview`, `staging`, `production`) açıkça sınıflandırılır; oturum kapatmada `session-cleanup.utils.ts` yerel önbellek ve oturum artıkları temizlenir.
2. **Çekirdek RBAC Matrisi ve Kurallar:** 8 rol × 7 eylem matrisi (`src/app/core/security/access-control.utils.ts`) ile doğrulanmış aktör ve PII arındırılmış denetim logları uygulanır. `firestore.rules` ve `firebase-blueprint.json` senkronize tutulur; canlı kurallar dağıtımı açık kullanıcı onayı olmadan yapılmaz.
3. **Kalıcı Action Gateway:** `services/ai-service/gateway/action_gateway.py` bellek-içi sözlükler yerine `GatewayRepository` (`PostgresGatewayRepository` veya WAL tabanlı `SqliteGatewayRepository`) kullanır (`database/ai/003_gateway_rag_persistence.sql`). `ai_audit_logs` üzerinde hem PostgreSQL hem SQLite seviyesinde UPDATE/DELETE engelleyen tetikleyiciler bulunur.
4. **Görevler Ayrılığı ve Modül RBAC:** Onay gerektiren kritik araçlarda talep eden kullanıcı (yönetici hariç) kendi talebini onaylayamaz; finans ve satın alma araçları modül izin listeleriyle (`TOOL_ROLE_RESTRICTIONS`) ayrılır.
5. **RAG Kapsam, Rol ve Tazelik Süzgeci:** Hem Python (`services/ai-service/rag/document_engine.py`) hem TypeScript (`src/app/features/ai-assistant/engines/rag-policy.utils.ts`) arama motorları `scopeId`, `allowedRoles`, `verifiedOnly`, `superseded`, `expiresAt` ve `maxAgeHours` kurallarını uygular.

## Sonuçlar
- Servis yeniden başlatıldığında bekleyen AI onayları ve silinmez denetim izi kaybolmaz.
- Farklı kapsam (`inventoryScopeId`) veya yetkisiz roller arasında RAG belgesi ve canlı araç verisi sızıntısı önlenir.
