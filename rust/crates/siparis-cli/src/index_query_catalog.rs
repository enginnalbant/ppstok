//! Dependency, impact, database, API/WASM, and test catalog query handlers for `siparis-cli`.

use crate::index_query::{load_index, matches_term};
use crate::json_mini::JsonValue;
use std::path::Path;

pub fn query_deps(root: &Path, term: &str) -> bool {
    let Some(deps) = load_index(root, "dependencies.json") else {
        return false;
    };
    let edges = deps
        .get("static_edges")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[]);
    let out: Vec<&JsonValue> = edges
        .iter()
        .filter(|e| matches_term(e.get_str("from"), term))
        .collect();
    let inc: Vec<&JsonValue> = edges
        .iter()
        .filter(|e| matches_term(e.get_str("to"), term))
        .collect();
    println!("Outgoing ({}):", out.len());
    for e in out.iter().take(30) {
        println!("  {} -> {}", e.get_str("from"), e.get_str("to"));
    }
    println!("Incoming ({}):", inc.len());
    for e in inc.iter().take(30) {
        println!("  {} -> {}", e.get_str("from"), e.get_str("to"));
    }
    true
}

pub fn query_impact(root: &Path, term: &str) -> bool {
    let (Some(deps), Some(tests)) = (
        load_index(root, "dependencies.json"),
        load_index(root, "tests.json"),
    ) else {
        return false;
    };
    let edges = deps
        .get("static_edges")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[]);
    let direct: Vec<&str> = edges
        .iter()
        .filter(|e| matches_term(e.get_str("to"), term))
        .map(|e| e.get_str("from"))
        .collect();
    println!("=== IMPACT ANALYSIS: \"{}\" ===", term);
    println!("Direct dependents ({}):", direct.len());
    for d in direct.iter().take(40) {
        println!("  - {}", d);
    }
    let related_tests: Vec<&str> = tests
        .get("test_files")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|t| {
            matches_term(t.get_str("file"), term)
                || t.get("tested_files")
                    .and_then(JsonValue::as_array)
                    .unwrap_or(&[])
                    .iter()
                    .any(|f| matches_term(f.as_str().unwrap_or(""), term))
        })
        .map(|t| t.get_str("file"))
        .collect();
    println!("Related test files ({}):", related_tests.len());
    for t in related_tests {
        println!("  - {}", t);
    }
    true
}

pub fn query_db(root: &Path, term: &str) -> bool {
    let Some(db) = load_index(root, "database.json") else {
        return false;
    };
    let cols: Vec<&JsonValue> = db
        .get("collections")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|c| matches_term(c.get_str("name"), term))
        .collect();
    let models: Vec<&JsonValue> = db
        .get("models")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|m| matches_term(m.get_str("symbol"), term))
        .collect();
    println!("Collections ({}):", cols.len());
    for c in cols {
        let refs: Vec<&str> = c
            .get("referenced_in")
            .and_then(JsonValue::as_array)
            .unwrap_or(&[])
            .iter()
            .filter_map(JsonValue::as_str)
            .collect();
        println!("  - {} -> {}", c.get_str("name"), refs.join(", "));
    }
    println!("Models ({}):", models.len());
    for m in models.iter().take(25) {
        println!(
            "  - {} ({}:L{})",
            m.get_str("symbol"),
            m.get_str("file"),
            m.get_u64("start_line")
        );
    }
    true
}

pub fn query_api(root: &Path, term: &str) -> bool {
    let Some(apis) = load_index(root, "apis.json") else {
        return false;
    };
    let wasm: Vec<&JsonValue> = apis
        .get("wasm_exports")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|w| matches_term(w.get_str("symbol"), term))
        .collect();
    let fs_methods: Vec<&JsonValue> = apis
        .get("firestore_methods")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|m| matches_term(m.get_str("symbol"), term))
        .collect();
    println!("WASM Exports ({}):", wasm.len());
    for w in wasm {
        println!(
            "  - {} ({}:L{})",
            w.get_str("symbol"),
            w.get_str("file"),
            w.get_u64("start_line")
        );
    }
    println!("Firestore Methods ({}):", fs_methods.len());
    for m in fs_methods.iter().take(30) {
        println!(
            "  - Db.{} ({}:L{})",
            m.get_str("symbol"),
            m.get_str("file"),
            m.get_u64("start_line")
        );
    }
    true
}

pub fn query_tests(root: &Path, term: &str) -> bool {
    let Some(tests) = load_index(root, "tests.json") else {
        return false;
    };
    for t in tests
        .get("test_files")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|t| {
            matches_term(t.get_str("file"), term)
                || t.get("tested_files")
                    .and_then(JsonValue::as_array)
                    .unwrap_or(&[])
                    .iter()
                    .any(|f| matches_term(f.as_str().unwrap_or(""), term))
                || t.get("tested_modules")
                    .and_then(JsonValue::as_array)
                    .unwrap_or(&[])
                    .iter()
                    .any(|m| matches_term(m.as_str().unwrap_or(""), term))
        })
    {
        let cases = t
            .get("cases")
            .and_then(JsonValue::as_array)
            .map_or(0, |a| a.len());
        println!(
            "{} [{}] ({} cases)",
            t.get_str("file"),
            t.get_str("framework"),
            cases
        );
    }
    true
}
