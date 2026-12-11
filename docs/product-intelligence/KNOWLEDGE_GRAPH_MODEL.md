# Knowledge Graph Model

## Storage Strategy
The Knowledge Graph starts as normalized, indexed PostgreSQL tables (`pi_semantic_relationships` in `database/ai/002_product_intelligence_schema.sql`) paired with an in-memory graph engine inside `product-intelligence-core`. A separate graph database (e.g., Neo4j) is intentionally deferred until measured workload scale justifies it.

## Entity Types (12)
`Product`, `ProductFamily`, `Category`, `Subcategory`, `TechnicalConcept`, `Attribute`, `Standard`, `Material`, `Brand`, `Model`, `Terminology`, `ClassificationDecision`.

## Required Relationship Types (12)
- `IS_A`: Product → Canonical Identity / Technical Concept
- `BELONGS_TO`: Product → Product Family or Category
- `HAS_ATTRIBUTE`: Product → Dimension / Measurement / Finish Attribute
- `HAS_STANDARD`: Product → DIN / ISO Standard
- `MADE_OF`: Product → Material (`Stainless Steel`, `Wood`, `Aluminum`)
- `HAS_VARIANT`: Product Family / Base Product → Variant Specification
- `RELATED_TO`: Semantic association across technical concepts
- `SYNONYM_OF`: Multilingual terminology equivalence (`Bombe Başlı` ↔ `Pan Head`)
- `PARENT_OF`: Category → Subcategory hierarchical link
- `COMPATIBLE_WITH`: Accessory → Parent Equipment (`Reformer Yay Seti` → `Reformer Machine`)
- `REPLACES`: Superseded SKU or standard replacement link
- `DERIVED_FROM`: Learned rule or category derived from verified examples

Every edge stores `source_id`, `target_id`, `relation`, `confidence`, `provenance`, `validation_status`, and `version`.
