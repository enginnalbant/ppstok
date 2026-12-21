//! Deterministic 384-dim embeddings, lexical overlap & Turkish-aware chunking.

use std::collections::HashSet;

use crate::crypto::sha256_bytes;

pub const EMBEDDING_MODEL: &str = "elastic/multilingual-e5-small";
pub const EMBEDDING_DIM: usize = 384;
pub const DEFAULT_ALLOWED_ROLES: &[&str] = &[
    "viewer",
    "operator",
    "procurement_manager",
    "finance_manager",
    "admin",
];

pub fn tokenize_tr(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    for ch in text.chars() {
        let lower = match ch {
            'İ' => 'i',
            'I' => 'ı',
            _ => ch.to_lowercase().next().unwrap_or(ch),
        };
        if lower.is_alphanumeric() {
            cur.push(lower);
        } else if !cur.is_empty() {
            out.push(std::mem::take(&mut cur));
        }
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

pub fn deterministic_embed(text: &str) -> Vec<f32> {
    let mut vec = vec![0f32; EMBEDDING_DIM];
    let tokens = tokenize_tr(text);
    if tokens.is_empty() {
        return vec;
    }
    for tok in tokens {
        let digest = sha256_bytes(tok.as_bytes());
        let idx = u32::from_le_bytes([digest[0], digest[1], digest[2], digest[3]]) as usize
            % EMBEDDING_DIM;
        vec[idx] += if (digest[4] & 1) == 0 { 1.0 } else { -1.0 };
    }
    let norm = vec.iter().map(|v| v * v).sum::<f32>().sqrt();
    let denom = if norm == 0.0 { 1.0 } else { norm };
    for v in &mut vec {
        *v /= denom;
    }
    vec
}

pub fn cosine(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b.iter()).map(|(x, y)| x * y).sum()
}

pub fn lexical_overlap(query: &str, text: &str) -> f32 {
    let q_set: HashSet<String> = tokenize_tr(query).into_iter().collect();
    if q_set.is_empty() {
        return 0.0;
    }
    let t_set: HashSet<String> = tokenize_tr(text).into_iter().collect();
    let hits = q_set.iter().filter(|t| t_set.contains(*t)).count();
    hits as f32 / q_set.len() as f32
}

pub fn split_pages(raw_text: &str) -> Vec<String> {
    let normalized = raw_text.replace("---page---", "\x0c");
    let pages: Vec<String> = normalized
        .split('\x0c')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .collect();
    if pages.is_empty() {
        vec![if raw_text.trim().is_empty() {
            "(Boş içerik)".into()
        } else {
            raw_text.trim().into()
        }]
    } else {
        pages
    }
}

pub fn chunk_text_chars(text: &str, chunk_size: usize) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut chunks = Vec::new();
    let mut start = 0;
    while start < chars.len() {
        let end = (start + chunk_size).min(chars.len());
        let piece: String = chars[start..end].iter().collect();
        let trimmed = piece.trim();
        if !trimmed.is_empty() {
            chunks.push(trimmed.to_string());
        }
        start = end;
    }
    chunks
}
