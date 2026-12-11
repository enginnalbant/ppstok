# Classification & Governance Policies

## Confidence Threshold Policy (Configurable Defaults)
- **95% – 100%**: `AUTO_APPROVAL_ELIGIBLE` (only when `category_match >= 0.85` and zero identity/context conflicts exist).
- **80% – 94%**: `RECOMMENDATION` (configurable approval).
- **60% – 79%**: `HUMAN_REVIEW_REQUIRED` (routed to Classification Queue).
- **Below 60%**: `UNCLASSIFIED` (remains unclassified rather than forcing a bad match).

## Hard Safety Overrides
- **Identity Conflict Guard**: If the product name implies one identity (e.g., `Screw`) while its technical description indicates another (e.g., `DIN 934 Nut`), automatic classification is unconditionally blocked and routed to `HUMAN_REVIEW_REQUIRED` regardless of overall score.
- **Conservative Category Creation Policy**:
  - `1` product: Never create a category automatically.
  - `2–4` products: Prefer existing categories.
  - `5–9` products: Evaluate a subtype proposal.
  - `10+` products: Consider a new category proposal if semantic coherence is established and no duplicate exists.

## Mutation & Rollback Governance
Category creation, merge, split, rename, reparent, archive, and bulk reclassification always require an impact preview (affected products + conflict list), create a version snapshot, record an immutable audit event, and support transaction-safe rollback.
