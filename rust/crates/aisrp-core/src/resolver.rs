//! Multi-stage tenant-isolated product resolver (exact -> SKU/MPN -> alias -> trigram + attributes -> bounded reranker).
//! Strictly never reads or depends on stock quantities.

use crate::barcode_gs1::validate_barcode;
use crate::models::{
    MatchStage, ProductIdentifier, ProductResolutionResult, RecognitionEvent, ResolutionCandidate,
    ResolutionStatus,
};
use crate::{
    cosine_similarity, extract_technical_attributes, normalize_text, trigram_similarity,
    CatalogProduct,
};
use std::collections::{BTreeMap, HashSet};

#[derive(Debug, Clone, Default)]
pub struct ResolverIndex {
    pub identifiers: Vec<ProductIdentifier>,
    pub products: Vec<CatalogProduct>,
}

fn to_cand(p: &CatalogProduct, sc: f64, st: MatchStage, ev: String) -> ResolutionCandidate {
    ResolutionCandidate {
        product_id: p.product_id.clone(),
        product_code: p.product_code.clone(),
        product_name: p.product_name.clone(),
        score: sc.clamp(0.0, 1.0),
        match_stage: st,
        evidences: vec![ev],
        matched_attributes: BTreeMap::new(),
    }
}

fn apply_match(r: &mut ProductResolutionResult, c: &ResolutionCandidate, st: ResolutionStatus) {
    r.status = st;
    r.confidence = c.score;
    r.matched_product_id = Some(c.product_id.clone());
    r.matched_product_code = Some(c.product_code.clone());
    r.matched_product_name = Some(c.product_name.clone());
    r.evidences = c.evidences.clone();
}

fn finish(eid: &str, cs: Vec<ResolutionCandidate>, st: MatchStage) -> ProductResolutionResult {
    let path = if st == MatchStage::AliasHistorical {
        "lexical"
    } else {
        "exact"
    };
    let mut r = ProductResolutionResult {
        event_id: eid.into(),
        match_stage: Some(st),
        index_path: path.into(),
        ..Default::default()
    };
    if cs.len() == 1 {
        apply_match(&mut r, &cs[0], ResolutionStatus::ExactMatch);
        r.explanation = "Deterministic unique match".into();
    } else {
        r.status = ResolutionStatus::AmbiguousMatch;
        r.confidence = cs.first().map_or(0.5, |c| c.score * 0.75);
        r.competing_candidates = cs;
        r.explanation = "Ambiguous match".into();
    }
    r
}

impl ResolverIndex {
    pub fn resolve(&self, tid: &str, ev: &RecognitionEvent) -> ProductResolutionResult {
        use MatchStage::*;
        use ResolutionStatus::*;
        let raw = ev
            .normalized_value
            .as_deref()
            .unwrap_or(&ev.raw_value)
            .trim();
        let mut r = ProductResolutionResult {
            event_id: ev.event_id.clone(),
            index_path: "none".into(),
            ..Default::default()
        };
        if raw.is_empty() {
            r.status = InvalidInput;
            r.explanation = "Empty recognition payload".into();
            return r;
        }
        let mut q = raw.to_string();
        if matches!(ev.source.as_str(), "barcode" | "camera" | "hid" | "qr") {
            let v = validate_barcode(raw, ev.format.as_deref());
            if !v.valid {
                r.status = InvalidInput;
                r.explanation = v.reason.unwrap_or_else(|| "Invalid barcode".into());
                return r;
            }
            q = v.canonical_value;
        }
        let ps: Vec<&CatalogProduct> = self
            .products
            .iter()
            .filter(|p| p.tenant_id == tid)
            .collect();
        let mut h = Vec::new();
        for id in &self.identifiers {
            if id.tenant_id == tid && id.is_active && id.canonical_value.eq_ignore_ascii_case(&q) {
                if let Some(p) = ps.iter().find(|p| p.product_id == id.product_id) {
                    h.push(to_cand(p, 0.99, ExactIdentifier, id.scheme.clone()));
                }
            }
        }
        if !h.is_empty() {
            return finish(&ev.event_id, h, ExactIdentifier);
        }
        let eq = |o: Option<&str>| o.is_some_and(|s| s.eq_ignore_ascii_case(&q));
        for p in &ps {
            if p.product_code.eq_ignore_ascii_case(&q)
                || eq(p.sku.as_deref())
                || eq(p.mpn.as_deref())
            {
                h.push(to_cand(p, 0.96, ExactSkuMpn, p.product_code.clone()));
            }
        }
        if !h.is_empty() {
            return finish(&ev.event_id, h, ExactSkuMpn);
        }
        let qn = normalize_text(&q);
        for p in &ps {
            if p.aliases.iter().any(|a| normalize_text(a) == qn) {
                h.push(to_cand(p, 0.93, AliasHistorical, p.product_code.clone()));
            }
        }
        if !h.is_empty() {
            return finish(&ev.event_id, h, AliasHistorical);
        }
        let ranked = self.semantic_search(tid, &q, None, 5);
        let t1 = ranked.first().map_or(0.0, |c| c.score);
        let t2 = ranked.get(1).map_or(0.0, |c| c.score);
        r.ai_used = true;
        r.index_path = "hybrid_ai".into();
        r.confidence = t1;
        if t1 >= 0.60 && (t1 - t2) >= 0.08 {
            apply_match(&mut r, &ranked[0], ProbableMatch);
            r.match_stage = Some(AiRerank);
            r.competing_candidates = ranked[1..].to_vec();
            r.explanation = "Bounded trigram + attribute reranker".into();
        } else if t1 >= 0.42 {
            r.status = AmbiguousMatch;
            r.match_stage = Some(AiRerank);
            r.competing_candidates = ranked;
            r.explanation = "Manual confirmation required".into();
        } else {
            r.status = Unmatched;
            r.competing_candidates = ranked;
            r.explanation = "Unmatched".into();
        }
        r
    }

    pub fn semantic_search(
        &self,
        tid: &str,
        query: &str,
        emb: Option<&[f32]>,
        limit: usize,
    ) -> Vec<ResolutionCandidate> {
        use MatchStage::*;
        let qn = normalize_text(query);
        let toks: HashSet<&str> = qn.split_whitespace().collect();
        let qa = extract_technical_attributes(query);
        let div = |a: usize, b: usize| if b == 0 { 0.0 } else { a as f64 / b as f64 };
        let w = if emb.is_some() {
            (0.45, 0.30, 0.15, 0.10)
        } else {
            (0.0, 0.45, 0.35, 0.20)
        };
        let mut cands = Vec::new();
        for p in self.products.iter().filter(|p| p.tenant_id == tid) {
            let b = p.brand.as_deref().unwrap_or("");
            let hay = format!("{} {} {}", p.product_name, b, p.aliases.join(" "));
            let tri = trigram_similarity(&qn, &hay);
            let hn = normalize_text(&hay);
            let tok = div(toks.iter().filter(|t| hn.contains(**t)).count(), toks.len());
            let pa = extract_technical_attributes(&hay);
            let mut m = BTreeMap::new();
            for (k, v) in &qa {
                if pa
                    .get(k)
                    .or_else(|| p.attributes.get(k))
                    .is_some_and(|pv| pv.eq_ignore_ascii_case(v))
                {
                    m.insert(k.clone(), v.clone());
                }
            }
            let ab = div(m.len(), qa.len());
            let vs = emb.map_or(0.0, |e| cosine_similarity(e, &p.embedding));
            let sc = w.0 * vs + w.1 * tri + w.2 * tok + w.3 * ab;
            if sc >= 0.20 {
                let st = if vs > 0.5 {
                    SemanticVector
                } else {
                    TrigramFuzzy
                };
                let mut c = to_cand(p, sc.min(0.94), st, format!("tri={tri:.2} attr={ab:.2}"));
                c.matched_attributes = m;
                cands.push(c);
            }
        }
        cands.sort_by(|a, b| b.score.total_cmp(&a.score));
        cands.truncate(limit.clamp(1, 20));
        cands
    }
}
