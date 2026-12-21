# Güvenlik Dokümantasyonu

- [SECURITY_SPEC.md](./SECURITY_SPEC.md) — Güvenlik spesifikasyonu, tehdit modeli ve erişim sınırları.
- İlgili mimari kararlar: [ADR-0004](../adr/0004-rbac-environment-isolation-and-persistent-ai-gateway.md), [ADR-004](../adr/ADR-004-security-membership-rbac.md).
- Gizli anahtar ve dağıtım prosedürü: [SECRETS_AND_DEPLOYMENT.md](../runbooks/SECRETS_AND_DEPLOYMENT.md).
- Çalışma zamanı kuralları: `firestore.rules`, `services/ai-service/api/auth.py`, `rust/crates/ai-platform-api/src/auth.rs`.
