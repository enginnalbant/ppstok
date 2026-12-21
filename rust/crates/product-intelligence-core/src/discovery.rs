//! Modules D & E: Product Family Discovery, Category Necessity Policy, Duplicate Detection & Rollback.

use crate::models::{CategoryLifecycleState, CategoryNode, PolicyConfig, ProductInput};
use crate::semantic::hybrid_similarity;
use crate::understanding::analyze_product;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscoveredFamily {
    pub family_key: String,
    pub family_name: String,
    pub product_identity: String,
    pub subtype: Option<String>,
    pub member_ids: Vec<String>,
    pub coherence_score: f64,
    pub necessity_verdict: String,
    pub should_create_category: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateCategoryAlert {
    pub category_a_id: String,
    pub category_b_id: String,
    pub similarity: f64,
    pub recommendation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryVersionSnapshot {
    pub version: u32,
    pub timestamp: String,
    pub reason: String,
    pub categories: Vec<CategoryNode>,
}

pub fn discover_product_families(
    inputs: &[ProductInput],
    existing_categories: &[CategoryNode],
    policy: &PolicyConfig,
) -> Vec<DiscoveredFamily> {
    type FamilyEntry = (String, String, String, Option<String>);
    let mut groups: BTreeMap<String, Vec<FamilyEntry>> = BTreeMap::new();
    for item in inputs {
        let a = analyze_product(item);
        let key = format!(
            "{}::{}::{}",
            a.product_family,
            a.product_identity,
            a.product_subtype
                .clone()
                .unwrap_or_else(|| "Generic".to_string())
        );
        groups.entry(key).or_default().push((
            item.product_id.clone(),
            a.product_family,
            a.product_identity,
            a.product_subtype,
        ));
    }

    groups
        .into_iter()
        .map(|(key, members)| {
            let count = members.len();
            let (_, family_name, identity, subtype) = members[0].clone();
            let covered = existing_categories.iter().any(|c| {
                c.expected_family.eq_ignore_ascii_case(&family_name)
                    && c.expected_identities
                        .iter()
                        .any(|id| id.eq_ignore_ascii_case(&identity))
            });
            let (verdict, should_create) = if covered {
                ("EXISTING_CATEGORY_SUFFICIENT".to_string(), false)
            } else if count <= 1 {
                ("SINGLE_PRODUCT_NO_AUTO_CATEGORY".to_string(), false)
            } else if count < policy.subtype_min_products {
                ("PREFER_EXISTING_CATEGORY".to_string(), false)
            } else if count < policy.new_category_min_products {
                ("EVALUATE_SUBTYPE_PROPOSAL".to_string(), true)
            } else {
                ("CONSIDER_NEW_CATEGORY_PROPOSAL".to_string(), true)
            };
            DiscoveredFamily {
                family_key: key,
                family_name,
                product_identity: identity,
                subtype,
                member_ids: members.into_iter().map(|m| m.0).collect(),
                coherence_score: if count == 1 {
                    0.60
                } else {
                    (0.78 + (count.min(10) as f64) * 0.02).min(0.98)
                },
                necessity_verdict: verdict,
                should_create_category: should_create,
            }
        })
        .collect()
}

pub fn detect_duplicate_categories(categories: &[CategoryNode]) -> Vec<DuplicateCategoryAlert> {
    let mut alerts = Vec::new();
    for i in 0..categories.len() {
        for j in (i + 1)..categories.len() {
            let a = &categories[i];
            let b = &categories[j];
            if a.lifecycle_state == CategoryLifecycleState::Archived
                || b.lifecycle_state == CategoryLifecycleState::Archived
            {
                continue;
            }
            let sim = hybrid_similarity(
                &format!("{} {}", a.name, a.description),
                &format!("{} {}", b.name, b.description),
            );
            if sim >= 0.72 {
                alerts.push(DuplicateCategoryAlert {
                    category_a_id: a.id.clone(),
                    category_b_id: b.id.clone(),
                    similarity: (sim * 100.0).round() / 100.0,
                    recommendation: format!(
                        "Review merge proposal between '{}' and '{}'",
                        a.name, b.name
                    ),
                });
            }
        }
    }
    alerts
}

pub fn rollback_categories(
    snapshots: &[CategoryVersionSnapshot],
    target_version: u32,
) -> Option<Vec<CategoryNode>> {
    snapshots
        .iter()
        .find(|s| s.version == target_version)
        .map(|s| {
            s.categories
                .iter()
                .cloned()
                .map(|mut c| {
                    if c.lifecycle_state == CategoryLifecycleState::Archived {
                        c.lifecycle_state = CategoryLifecycleState::Restored;
                    }
                    c
                })
                .collect()
        })
}
