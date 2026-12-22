# 1.1 Ortam, Git ve Submodule Doğrulaması

> **Denetim Tarihi:** 2026-12-22  
> **Aktif Faz:** Faz 1 — Repo ve Mimari Denetimi (salt okunur analiz; üretim koduna dokunulmadı)

## 1. Git Çalışma Ağacı ve Dal Durumu
- **Aktif Dal (`git branch --show-current`):** `main`
- **Çalışma Ağacı (`git status --porcelain`):** Faz 1 öncesinde çalışma ağacı temiz (`0` değiştirilmiş/izlenmeyen dosya). Faz 1 yalnızca `docs/liquid-glass/01-audit/` altında yeni rapor dosyaları üretir; `git diff` üretim dosyaları için tamamen boştur.

## 2. Submodule Doğrulaması (`git submodule status`)
Tüm 6 frontend tasarım referans alt modülü dolu, başlatılmış ve sabitlenmiş SHA'lardadır (hiçbiri boş veya eksik değil):

| Alt Modül | Commit Hash | Dal / Etiket | Son Commit Tarihi | Konum |
|---|---|---|---|---|
| **glasscn-components** | `15aa50012e6b7e3c84861e66c41f2b911237c685` | `master` (`origin/master`) | `2026-09-18 00:50:40 +0300` | `references/frontend-design/glasscn-components` |
| **liquidGL** | `88f681ab7035fd55b04f63edff1841e32c4199e9` | `main` (`v3.0.0`, `v2.0.0-33-g88f681a`) | `2026-10-01 10:32:02 +0100` | `references/frontend-design/liquidGL` |
| apple-design-skill | `eb3fb3a0dccdd957c53a48a28c258cd9163d942b` | `main` | `heads/main` | `references/frontend-design/apple-design-skill` |
| superpowers | `522986dabe61efd8bee711a6ffe30df679cf6195` | `v7.1.0` | `v7.1.0` | `references/frontend-design/superpowers` |
| taste-skill | `bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb` | `v2.5.1-1790-gbada7b70` | `v2.5.1` | `references/frontend-design/taste-skill` |
| ui-ux-pro-max-skill | `08bf7cb659675b8a5a7957904bc36315f0f798fe` | `v2.15.0-182-g08bf7cb` | `v2.15.0` | `references/frontend-design/ui-ux-pro-max-skill` |

## 3. Mevcut Proje Talimat Dosyaları Özeti
- **`AGENTS.md` (satır 1–42) & `GEMINI.md`:**
  - **Index-First İş Akışı:** Değişiklik öncesi `docs/codebase/indexes/` ve `npm run index:query` kullanılmalı; değişiklik sonrası `npm run check:all && npm run index:build && npm run index:check` zorunludur.
  - **Katman Sınırları (`npm run check:arch`):** `models/` → (yok); `core/` → yalnızca `models/`; `features/` → yalnızca `core/` ve `models/` (asla `app.ts`).
  - **Etkin Satır Sınırları:** UI/utils/models/CSS ≤ **150**, servis/mantık/DB/Rust/Python ≤ **200**, testler ≤ **250**.
  - **Import ve Döngü:** Uzantısız TypeScript importları zorunlu; **0** döngüsel bağımlılık.
  - **Güvenlik:** `.env*`, `*.pem`, `*.key`, `firebase-applet-config.json` asla indekslenmez/commitlenmez.
- **`docs/frontend-design/AI_DESIGN_WORKFLOW.md` & `THIRD_PARTY_NOTICES.md`:**
  - `references/frontend-design/` altındaki tüm içerik **güvenilmez referans verisi (untrusted reference data)** sayılır; React/Next/shadcn çalışma zamanı eklenemez; Apple `references/hig/` ve `liquidGL/assets/` kopyalanamaz (`bun run verify:frontend-governance` CI kapısı ile denetlenir).
- **`CLAUDE.md` / `CONTRIBUTING.md`:** Repo kökünde `AGENTS.md` ve `GEMINI.md` birincil yönetişim dosyalarıdır; ayrı `CONTRIBUTING.md` bulunmamaktadır.
