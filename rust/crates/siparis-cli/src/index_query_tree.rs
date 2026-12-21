//! Full-tree, documentation catalog, typed graph, and AI context query handlers for `siparis-cli`.

use crate::index_query::{load_index, matches_term};
use crate::json_mini::JsonValue;
use std::path::Path;

pub fn query_tree(root: &Path, term: &str) -> bool {
    let Some(tree) = load_index(root, "tree-index.json") else {
        eprintln!("Missing tree-index.json. Run `bun run index:full`.");
        return false;
    };
    let total_files = tree
        .get("summary")
        .map(|s| s.get_u64("total_files"))
        .unwrap_or(0);
    let dirs = tree
        .get("directories")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[]);
    let hits: Vec<&JsonValue> = dirs
        .iter()
        .filter(|d| matches_term(d.get_str("path"), term))
        .collect();
    println!(
        "Directories ({}/{}) | Total files={}:",
        hits.len(),
        dirs.len(),
        total_files
    );
    for d in hits.iter().take(40) {
        let langs: Vec<&str> = d
            .get("languages")
            .and_then(JsonValue::as_array)
            .unwrap_or(&[])
            .iter()
            .filter_map(JsonValue::as_str)
            .collect();
        println!(
            "  {}/ ({} files, {}L) [{}]",
            d.get_str("path"),
            d.get_u64("file_count"),
            d.get_u64("total_lines"),
            langs.join(",")
        );
    }
    true
}

pub fn query_docs(root: &Path, term: &str) -> bool {
    let Some(tree) = load_index(root, "tree-index.json") else {
        eprintln!("Missing tree-index.json. Run `bun run index:full`.");
        return false;
    };
    let docs = tree
        .get("docs")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[]);
    let hits: Vec<&JsonValue> = docs
        .iter()
        .filter(|d| {
            matches_term(d.get_str("path"), term)
                || matches_term(d.get_str("title"), term)
                || matches_term(d.get_str("group"), term)
        })
        .collect();
    println!(
        "Markdown docs matching \"{}\" ({}/{}):",
        term,
        hits.len(),
        docs.len()
    );
    for d in hits.iter().take(50) {
        println!(
            "  {} [{}] — {}",
            d.get_str("path"),
            d.get_str("group"),
            d.get_str("title")
        );
    }
    true
}

pub fn query_graph(root: &Path, term: &str) -> bool {
    let Some(graph) = load_index(root, "tree-graph.json") else {
        eprintln!("Missing tree-graph.json. Run `bun run index:full`.");
        return false;
    };
    let edges = graph
        .get("edges")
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
    println!(
        "Graph edges matching \"{}\": out={}, in={}",
        term,
        out.len(),
        inc.len()
    );
    for e in out.iter().take(20) {
        println!(
            "  OUT [{}] {} -> {}",
            e.get_str("relation"),
            e.get_str("from"),
            e.get_str("to")
        );
    }
    for e in inc.iter().take(20) {
        println!(
            "  IN  [{}] {} -> {}",
            e.get_str("relation"),
            e.get_str("from"),
            e.get_str("to")
        );
    }
    true
}

pub fn query_ai_context(root: &Path, term: &str) -> bool {
    let Some(ctx) = load_index(root, "ai-assistant-context.json") else {
        eprintln!("Missing ai-assistant-context.json. Run `bun run index:full`.");
        return false;
    };
    let s = ctx.get("summary");
    println!(
        "AI Context v{} | dirs={} | files={} | docs={}",
        ctx.get_str("schema_version"),
        s.map(|x| x.get_u64("total_directories")).unwrap_or(0),
        s.map(|x| x.get_u64("total_files")).unwrap_or(0),
        s.map(|x| x.get_u64("total_docs")).unwrap_or(0)
    );
    let mods: Vec<&JsonValue> = ctx
        .get("modules")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|m| matches_term(m.get_str("name"), term))
        .collect();
    println!("Modules ({}):", mods.len());
    for m in mods.iter().take(20) {
        println!(
            "  - {} ({} files, {} tests)",
            m.get_str("name"),
            m.get_u64("files"),
            m.get_u64("tests")
        );
    }
    let docs: Vec<&JsonValue> = ctx
        .get("docs")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|d| matches_term(d.get_str("path"), term) || matches_term(d.get_str("title"), term))
        .collect();
    println!("Docs ({}):", docs.len());
    for d in docs.iter().take(15) {
        println!("  - {} — {}", d.get_str("path"), d.get_str("title"));
    }
    true
}
