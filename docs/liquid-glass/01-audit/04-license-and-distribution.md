# 1.4 Lisans, Atıf ve Dağıtım Raporu

## 1. Referans Depoları ve Lisans Denetimi
| Kaynak | Sürüm / Commit | Lisans (SPDX) | Ticari Kullanım | Kısıtlar ve Kopyalama Kararı |
|---|---|---|---|---|
| **glasscn-components** (`references/frontend-design/glasscn-components/LICENSE:1-22`) | `15aa50012e6b` | **MIT** (Copyright 2026 Alex Kostyniuk) | İzinli (telif + izin bildirimi korunarak) | **GÜVENLİ (Kavram/CSS Portu):** CSS varyantları ve SDF matematiği atıfla uyarlanabilir. React/Next/Base UI runtime'ı Değişmez Kısıt #1 gereği taşınmaz. |
| **liquidGL — `package/` ve `scripts/`** (`references/frontend-design/liquidGL/LICENSE:1-21, 27-28`) | `v3.0.0` (`88f681ab7035`) | **MIT** (Copyright NaughtyDuk) | İzinli (telif + izin bildirimi korunarak) | **GÜVENLİ (Yalnızca `package/`):** `liquidGL.js` kaynak/paket kodu MIT kapsamındadır ve ticari kullanıma açıktır (`package/README.md:8`). |
| **liquidGL — `assets/`** (`references/frontend-design/liquidGL/LICENSE:25-33`) | `v3.0.0` | **MIT DIŞI (Özel / Demo Only)** | **YASAK** | **KOPYALAMA YAPILMADI:** `assets/audio/`, `assets/fonts/` (`NeueHaasDisplay*`, `PPSupplyMono`), `assets/images/`, `assets/videos/` kesinlikle PPSTOK'a kopyalanmaz. |
| **apple-design-skill — `references/hig/`** (`docs/frontend-design/THIRD_PARTY_NOTICES.md`) | `eb3fb3a0dccd` | Repo kökü MIT; `references/hig/` **Apple Telifli / MIT Dışı** | **YASAK** | **KOPYALAMA YAPILMADI:** Apple HIG metinleri kopyalanmaz/dağıtılmaz. |
| **PPSTOK Kök Bağımlılıkları** (`package.json:41-71`) | Angular `21.x`, CDK, Material, RxJS, Tailwind `4.3.1`, Firebase, D3, Chart.js | MIT / Apache-2.0 / ISC / BSD (`bun run verify:frontend-licenses` ile `27/27` doğrulandı) | İzinli | Yeni bağımlılık (ör. `liquid-gl`, `motion`, `@lucide/angular`) eklenmeden önce Faz 2/4'te lisans + bundle onayı alınacaktır. |

## 2. Dağıtım Etkisi ve Otomasyon Kapısı
- Mevcut `scripts/verify-frontend-licenses.mjs` (`bun run verify:frontend-governance`) halihazırda:
  - 27 kök bağımlılığın SPDX lisansını,
  - Zero-React sınırını (`react`, `react-dom`, `next`, `shadcn` import yasağı),
  - Hariç tutulan `liquidGL/assets/` ve `apple-design-skill/references/hig/` dosyalarının çalışma zamanına sızmamasını otomatik denetlemektedir (`0` ihlal).

## 3. `NOTICE` / `ATTRIBUTION` Dosyası Taslağı (Üretim Dağıtımı İçin)
```text
PPSTOK Third-Party Attributions (Frontend Liquid Glass Integration)

1. glasscn-components
   Source: https://github.com/kostyniuk/glasscn-components (commit 15aa50012e6b)
   License: MIT License — Copyright (c) 2026 Alex Kostyniuk
   Usage: Visual material recipes, bevel shadow hierarchy, and component composition
          patterns ported natively to Angular 21 (no React runtime bundled).

2. liquidGL (package/ source only)
   Source: https://github.com/naughtyduk/liquidGL (v3.0.0, commit 88f681ab7035)
   License: MIT License — Copyright (c) NaughtyDuk
   Usage: Optional WebGPU/WebGL optical refraction engine integration.
   Exclusion: Demo assets under upstream assets/ (audio, fonts, images, videos) are
              NOT included or redistributed in PPSTOK.
```
