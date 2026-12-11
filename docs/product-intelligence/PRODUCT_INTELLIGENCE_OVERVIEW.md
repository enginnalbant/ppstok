# Product Intelligence Engine — Overview

## Mission
The Aurolis Product Intelligence Engine is a dedicated, reusable business intelligence infrastructure that understands what each product actually represents—separating **product identity**, **product family**, **subtype**, **technical attributes**, **materials**, **measurements**, **standards**, and **functional relationships**—before recommending or governing category assignments.

## Core Principles
1. **Semantic First**: Never classifies by first word, raw prefix, single keyword, or SKU alone.
2. **Identity Before Classification**: Resolves canonical product identity and technical attributes prior to candidate category matching.
3. **Reuse Before Creation**: Exhausts existing categories and families before proposing a new subtype or category.
4. **Controlled Mutation**: AI discoveries never silently overwrite approved production classifications or categories.
5. **Explainability**: Every classification decision includes structured evidence, rejected alternatives, calibrated confidence, model/rule versions, and review flags.

## Ownership Boundary
The engine is a shared platform capability (`rust/crates/product-intelligence-core`, `rust/crates/product-intelligence-api`, `src/app/core/product-intelligence/`) consumed by Inventory, Purchasing, Bulk Stock Wizard, and the dedicated **AI Categorization Center** (`src/app/features/product-intelligence/`). Inventory never owns the intelligence engine.
