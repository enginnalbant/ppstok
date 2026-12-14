//! Shared in-memory AISRP runtime state, delta index log, and bootstrap seed catalog.

use aisrp_core::{
    CatalogProduct, KnowledgeEdge, KnowledgeGraphStore, KnowledgeNode, LearningEngine, OutboxJob,
    ProductIdentifier, ResolverIndex, ScanSession, SyncOutboxWorker, VerificationStatus,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::sync::{Arc, RwLock};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexDeltaEntry {
    pub version: u64,
    pub tenant_id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub action: String,
    pub detail: String,
}

#[derive(Debug, Clone)]
pub struct AisrpState {
    pub index: ResolverIndex,
    pub graph: KnowledgeGraphStore,
    pub sessions: HashMap<String, ScanSession>,
    pub learning: LearningEngine,
    pub outbox: SyncOutboxWorker,
    pub index_version: u64,
    pub delta_log: Vec<IndexDeltaEntry>,
}

pub type SharedAisrpState = Arc<RwLock<AisrpState>>;

impl AisrpState {
    pub fn bootstrap() -> Self {
        let products = vec![
            CatalogProduct {
                tenant_id: "default".into(),
                product_id: "prod-rf-001".into(),
                product_code: "RF-SPR-RED".into(),
                product_name: "Reformer Yay Kırmızı Ağır Direnç".into(),
                sku: Some("SKU-RF-RED".into()),
                mpn: Some("PP-SPR-45N".into()),
                brand: Some("PortPilates".into()),
                unit: "ADET".into(),
                aliases: vec!["Kirmizi Reformer Yayi".into()],
                attributes: BTreeMap::from([("material".into(), "celik".into())]),
                embedding: vec![0.92, 0.25, 0.10],
            },
            CatalogProduct {
                tenant_id: "default".into(),
                product_id: "prod-blt-002".into(),
                product_code: "BLT-M8-50".into(),
                product_name: "Paslanmaz Çelik Civata M8 50mm".into(),
                sku: Some("SKU-BLT-M8".into()),
                mpn: Some("DIN933-M8-50".into()),
                brand: Some("InoxPro".into()),
                unit: "ADET".into(),
                aliases: vec!["M8 Inox Civata".into()],
                attributes: BTreeMap::from([
                    ("material".into(), "paslanmaz".into()),
                    ("thread".into(), "M8".into()),
                    ("dimension".into(), "50mm".into()),
                ]),
                embedding: vec![0.15, 0.94, 0.12],
            },
        ];
        let identifiers = vec![
            ProductIdentifier {
                id: "pid-001".into(),
                tenant_id: "default".into(),
                product_id: "prod-rf-001".into(),
                scheme: "EAN".into(),
                raw_value: "8690000000012".into(),
                canonical_value: "8690000000012".into(),
                source: "import".into(),
                verification_status: VerificationStatus::Verified,
                is_primary: true,
                is_active: true,
            },
            ProductIdentifier {
                id: "pid-002".into(),
                tenant_id: "default".into(),
                product_id: "prod-blt-002".into(),
                scheme: "GTIN".into(),
                raw_value: "08690000000029".into(),
                canonical_value: "08690000000029".into(),
                source: "import".into(),
                verification_status: VerificationStatus::Verified,
                is_primary: true,
                is_active: true,
            },
        ];
        let mut graph = KnowledgeGraphStore::default();
        for p in &products {
            graph.upsert_node(KnowledgeNode {
                id: format!("node-{}", p.product_id),
                tenant_id: p.tenant_id.clone(),
                node_type: "Product".into(),
                entity_id: p.product_id.clone(),
                label: p.product_name.clone(),
                properties: p.attributes.clone(),
            });
        }
        let _ = graph.add_edge(KnowledgeEdge {
            id: "edge-init-1".into(),
            tenant_id: "default".into(),
            from_node_id: "node-prod-rf-001".into(),
            relation_type: "SIMILAR_TO".into(),
            to_node_id: "node-prod-blt-002".into(),
            source: "catalog_bootstrap".into(),
            confidence: 0.40,
            verification_status: VerificationStatus::Pending,
        });
        Self {
            index: ResolverIndex {
                identifiers,
                products,
            },
            graph,
            sessions: HashMap::new(),
            learning: LearningEngine::bootstrap_default_models(),
            outbox: SyncOutboxWorker::new(3),
            index_version: 1,
            delta_log: vec![IndexDeltaEntry {
                version: 1,
                tenant_id: "default".into(),
                entity_type: "catalog".into(),
                entity_id: "bootstrap".into(),
                action: "SEED".into(),
                detail: "Initial AISRP catalog identifiers loaded".into(),
            }],
        }
    }

    pub fn record_delta(
        &mut self,
        tenant_id: &str,
        entity_type: &str,
        entity_id: &str,
        action: &str,
        detail: String,
    ) {
        self.index_version += 1;
        let ver = self.index_version;
        self.delta_log.push(IndexDeltaEntry {
            version: ver,
            tenant_id: tenant_id.into(),
            entity_type: entity_type.into(),
            entity_id: entity_id.into(),
            action: action.into(),
            detail: detail.clone(),
        });
        self.outbox.enqueue(OutboxJob {
            id: format!("ob-{:05}", ver),
            tenant_id: tenant_id.into(),
            aggregate_id: entity_id.into(),
            event_type: action.into(),
            payload: serde_json::json!({ "version": ver, "detail": detail }),
            idempotency_key: format!("delta:{}:{}:{}", tenant_id, entity_id, ver),
            status: "pending".into(),
            retries: 0,
            last_error: None,
        });
    }
}
