# Product Domain Model

## Conceptual Separation
Each product record is modeled across distinct semantic planes without mutating its original ERP name:
- **Original Record**: `product_id`, `original_name`, `description`, `sku`, `barcode`, `brand`, `manufacturer`.
- **Canonical Identity**: What the item fundamentally is (e.g., `Screw`, `Nut`, `Washer`, `Cadillac Reformer`, `Accessory Spring`, `Bearing`).
- **Product Family**: Broader structural domain (e.g., `Fasteners`, `Pilates Equipment`, `Power Transmission`).
- **Product Subtype**: Meaningful technical differentiation (e.g., `Pan Head Screw`, `Countersunk Screw`, `Socket Head Screw`, `Reformer Spring Set`).
- **Structured Attributes**: Key/value/unit tuples with confidence and provenance (`material: Stainless Steel`, `diameter: M8`, `length: 30 mm`, `standard: DIN 7985`).
- **Variants**: Products sharing identity + family + subtype while differing in measurements, material, or finish (e.g., `M6x20`, `M8x30`, `M10x40`).
- **Functional Accessories**: Distinct identities compatible with a parent system (`Reformer Yay Seti` → `Accessory Spring`, `COMPATIBLE_WITH` `Reformer Machine`).

## Category Lifecycle States
`DISCOVERED` → `PROPOSED` → `VALIDATING` → `APPROVED` → `ACTIVE` → `MONITORED`, plus governance states `REJECTED`, `MERGE_PENDING`, `SPLIT_PENDING`, `ARCHIVED`, and `RESTORED`. Every structural mutation increments a versioned snapshot.
