//! Stage 6: Deterministic multilingual semantic embeddings and hybrid lexical/vector similarity.

use crate::terminology::normalize_text;

pub const EMBEDDING_DIM: usize = 64;

/// Computes a deterministic L2-normalized character 3-gram + token hash embedding
/// for zero-dependency offline semantic retrieval (pgvector-compatible cosine space).
pub fn compute_embedding(text: &str) -> Vec<f32> {
    let norm = normalize_text(text);
    let mut vec = vec![0.0_f32; EMBEDDING_DIM];
    for tok in norm.split_whitespace() {
        let h = fnv1a_hash(tok.as_bytes());
        vec[(h as usize) % EMBEDDING_DIM] += 2.0;
        let bytes = tok.as_bytes();
        if bytes.len() >= 3 {
            for win in bytes.windows(3) {
                let g = fnv1a_hash(win);
                vec[(g as usize) % EMBEDDING_DIM] += 1.0;
            }
        }
    }
    let norm_l2 = vec.iter().map(|v| v * v).sum::<f32>().sqrt();
    if norm_l2 > 1e-6 {
        for v in &mut vec {
            *v /= norm_l2;
        }
    }
    vec
}

pub fn cosine_similarity(a: &[f32], b: &[f32]) -> f64 {
    let len = a.len().min(b.len());
    if len == 0 {
        return 0.0;
    }
    let dot: f64 = (0..len).map(|i| (a[i] as f64) * (b[i] as f64)).sum();
    dot.clamp(0.0, 1.0)
}

pub fn lexical_overlap(a: &str, b: &str) -> f64 {
    let na = normalize_text(a);
    let nb = normalize_text(b);
    let ta: Vec<&str> = na.split_whitespace().collect();
    let tb: Vec<&str> = nb.split_whitespace().collect();
    if ta.is_empty() || tb.is_empty() {
        return 0.0;
    }
    let hits = ta.iter().filter(|t| tb.contains(t)).count() as f64;
    let union = (ta.len() + tb.len()) as f64 - hits;
    if union <= 0.0 {
        0.0
    } else {
        hits / union
    }
}

pub fn hybrid_similarity(query: &str, candidate: &str) -> f64 {
    let vec_sim = cosine_similarity(&compute_embedding(query), &compute_embedding(candidate));
    let lex_sim = lexical_overlap(query, candidate);
    (0.65 * vec_sim + 0.35 * lex_sim).clamp(0.0, 1.0)
}

fn fnv1a_hash(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in bytes {
        hash ^= b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}
