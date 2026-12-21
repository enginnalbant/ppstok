//! Canonical server-side RAG Document Store with scope/role/freshness/supersede filtering.

use serde_json::{json, Value};
use std::collections::BTreeMap;

use crate::crypto::{next_id, now_iso_utc, sha256_hex};
use crate::rag_chunker::{
    chunk_text_chars, cosine, deterministic_embed, lexical_overlap, split_pages,
    DEFAULT_ALLOWED_ROLES, EMBEDDING_DIM, EMBEDDING_MODEL,
};

struct RagChunk {
    id: String,
    document_id: String,
    file_name: String,
    page_number: usize,
    section_heading: String,
    text: String,
    embedding: Vec<f32>,
}

#[derive(Default)]
pub struct RagDocumentStore {
    documents: BTreeMap<String, Value>,
    chunks: Vec<RagChunk>,
}

pub struct IngestInput {
    pub file_name: String,
    pub mime_type: String,
    pub raw_text: String,
    pub uploaded_by: String,
    pub scope_id: String,
    pub allowed_roles: Option<Vec<String>>,
    pub source_version: i64,
    pub expires_at: Option<String>,
}

impl RagDocumentStore {
    pub fn ingest(&mut self, input: IngestInput) -> Result<Value, String> {
        if input.source_version < 1 {
            return Err("source_version must be a positive integer".into());
        }
        let scope = if input.scope_id.trim().is_empty() {
            "default"
        } else {
            input.scope_id.trim()
        };
        let roles: Vec<String> = input
            .allowed_roles
            .filter(|r| !r.is_empty())
            .unwrap_or_else(|| DEFAULT_ALLOWED_ROLES.iter().map(|s| (*s).into()).collect());
        let doc_id = next_id("doc");
        let pages = split_pages(&input.raw_text);
        let mut chunk_idx = 0usize;
        for (page_i, page_text) in pages.iter().enumerate() {
            let page_num = page_i + 1;
            for piece in chunk_text_chars(page_text, 520) {
                self.chunks.push(RagChunk {
                    id: format!("chk_{doc_id}_{chunk_idx}"),
                    document_id: doc_id.clone(),
                    file_name: input.file_name.clone(),
                    page_number: page_num,
                    section_heading: format!("Sayfa {page_num}"),
                    embedding: deterministic_embed(&piece),
                    text: piece,
                });
                chunk_idx += 1;
            }
        }
        for existing in self.documents.values_mut() {
            if existing["scopeId"].as_str() == Some(scope)
                && existing["fileName"].as_str() == Some(input.file_name.as_str())
                && existing["sourceVersion"].as_i64().unwrap_or(1) < input.source_version
            {
                existing["superseded"] = json!(true);
            }
        }
        let rec = json!({
            "id": doc_id, "scopeId": scope, "allowedRoles": roles,
            "sourceVersion": input.source_version, "superseded": false,
            "expiresAt": input.expires_at, "fileName": input.file_name,
            "mimeType": input.mime_type, "fileSha256": sha256_hex(input.raw_text.as_bytes()),
            "pageCount": pages.len(), "chunkCount": chunk_idx,
            "verificationStatus": "PENDING_VERIFICATION", "uploadedBy": input.uploaded_by,
            "createdAt": now_iso_utc(), "embeddingModel": EMBEDDING_MODEL, "embeddingDimension": EMBEDDING_DIM,
        });
        self.documents.insert(doc_id, rec.clone());
        Ok(rec)
    }

    pub fn verify(&mut self, doc_id: &str, status: &str) -> Result<Value, String> {
        if status != "VERIFIED" && status != "REJECTED" {
            return Err("Invalid verification status".into());
        }
        let doc = self
            .documents
            .get_mut(doc_id)
            .ok_or_else(|| format!("Document not found: {doc_id}"))?;
        doc["verificationStatus"] = json!(status);
        Ok(doc.clone())
    }

    fn role_allowed(doc: &Value, role: &str) -> bool {
        if role == "admin" {
            return true;
        }
        doc["allowedRoles"]
            .as_array()
            .is_some_and(|arr| arr.iter().any(|v| v.as_str() == Some(role)))
    }

    pub fn list(&self, scope_id: &str, role: &str) -> Vec<Value> {
        self.documents
            .values()
            .filter(|d| d["scopeId"].as_str() == Some(scope_id) && Self::role_allowed(d, role))
            .cloned()
            .collect()
    }

    pub fn search(
        &self,
        query: &str,
        scope_id: &str,
        role: &str,
        top_k: usize,
        verified_only: bool,
        now_iso: Option<&str>,
    ) -> Vec<Value> {
        let q_vec = deterministic_embed(query);
        let now_ref = now_iso.map(ToString::to_string).unwrap_or_else(now_iso_utc);
        let mut scored: Vec<(f32, Value)> = Vec::new();
        for ch in &self.chunks {
            let Some(doc) = self.documents.get(&ch.document_id) else {
                continue;
            };
            let status = doc["verificationStatus"].as_str().unwrap_or("");
            if status == "REJECTED" || (verified_only && status != "VERIFIED") {
                continue;
            }
            if doc["superseded"].as_bool() == Some(true) {
                continue;
            }
            if doc["scopeId"].as_str() != Some(scope_id) || !Self::role_allowed(doc, role) {
                continue;
            }
            if let Some(exp) = doc["expiresAt"].as_str().filter(|s| !s.is_empty()) {
                if exp <= now_ref.as_str() {
                    continue;
                }
            }
            let score =
                0.55 * cosine(&q_vec, &ch.embedding) + 0.45 * lexical_overlap(query, &ch.text);
            if score > 0.05 {
                let rounded = (score * 10_000.0).round() / 10_000.0;
                scored.push((
                    rounded,
                    json!({
                        "chunkId": ch.id, "documentId": ch.document_id, "scopeId": scope_id,
                        "sourceVersion": doc["sourceVersion"], "freshnessStatus": "FRESH",
                        "fileName": ch.file_name, "pageNumber": ch.page_number,
                        "sectionHeading": ch.section_heading, "verificationStatus": status,
                        "score": rounded, "excerpt": ch.text.chars().take(280).collect::<String>(),
                    }),
                ));
            }
        }
        scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
        scored.into_iter().take(top_k).map(|(_, v)| v).collect()
    }
}
