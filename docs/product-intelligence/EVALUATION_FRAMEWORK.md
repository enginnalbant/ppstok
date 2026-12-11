# Evaluation & Benchmark Framework

## Benchmark Dataset
The built-in human-verified evaluation suite spans Turkish, English, and mixed-language industrial and studio products covering metric fasteners (`DIN 7985`, `DIN 934`, `DIN 125`), Pilates equipment & accessories (`Combo Cadillac Reformer`, `Cadillac Reformer Ahşap`, `Reformer Yay Seti`), rare unique products, and conflicting name/description records.

## Mandatory Test Scenarios (A–G)
- **Scenario A (Product Variations)**: `Bombe Başlı Vida M6x20`, `M8x30`, `M10x40` → Same family (`Fasteners`) and category (`Pan Head Screws`), distinct extracted `diameter` and `length` attributes.
- **Scenario B (Different Screw Types)**: `Bombe Başlı`, `Havşa Başlı`, `Silindir Başlı Vida` → Same `Fasteners` family, three distinct screw subtypes/categories.
- **Scenario C (Fastener Types)**: `DIN 934 Somun`, `DIN 125 Pul`, `Bombe Başlı Vida` → Distinct identities (`Nut`, `Washer`, `Screw`) under `Fasteners`.
- **Scenario D (Compound Product Names)**: `Combo Cadillac Reformer`, `Cadillac Reformer Ahşap`, `Reformer Yay Seti` → Equipment systems separated from accessory springs (`Reformer Accessories`).
- **Scenario E (Unique Product)**: Single rare item with no matching taxonomy → Zero automatic category creation (`should_create_category = false`, `UNCLASSIFIED`).
- **Scenario F (Semantic Equivalence)**: Turkish & English pan head stainless steel screws (`DIN 7985`) resolve to identical canonical identity and category.
- **Scenario G (Conflicting Context)**: Screw name paired with `DIN 934` hex nut description → `conflict_detected = true`, blocks auto-approval, forces `HUMAN_REVIEW_REQUIRED`.

## Tracked Metrics
Identity accuracy, attribute extraction precision/recall, category precision/recall, Top-k accuracy, hierarchical accuracy, duplicate detection precision, false category creation rate, unclassified rate, confidence calibration, and human correction rate.
