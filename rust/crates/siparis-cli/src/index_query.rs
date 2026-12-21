//! Native Rust Codebase Intelligence Query Engine (`siparis-cli index-query`).

use crate::index_query_catalog::{query_api, query_db, query_deps, query_impact, query_tests};
use crate::index_query_tree::{query_ai_context, query_docs, query_graph, query_tree};
use crate::json_mini::{self, JsonValue};
use siparis_domain::search::fold_turkish;
use std::fs;
use std::path::Path;

pub fn load_index(root: &Path, name: &str) -> Option<JsonValue> {
    let raw = fs::read_to_string(root.join("docs/codebase/indexes").join(name)).ok()?;
    json_mini::parse(&raw).ok()
}

pub fn matches_term(haystack: &str, term: &str) -> bool {
    if term.is_empty() {
        return true;
    }
    fold_turkish(haystack).contains(&fold_turkish(term))
}

pub fn run(root: &Path, args: &[String]) -> bool {
    let cmd = args.first().map(String::as_str).unwrap_or("");
    let term = args.get(1).map(String::as_str).unwrap_or("");

    match cmd {
        "search" => query_search(root, term),
        "symbol" => query_symbol(root, term),
        "file" => query_file(root, term),
        "module" => query_module(root, term),
        "deps" => query_deps(root, term),
        "impact" => query_impact(root, term),
        "db" => query_db(root, term),
        "api" => query_api(root, term),
        "tests" => query_tests(root, term),
        "tree" => query_tree(root, term),
        "docs" => query_docs(root, term),
        "graph" => query_graph(root, term),
        "ai-context" => query_ai_context(root, term),
        _ => {
            eprintln!("Usage: npm run index:query -- <search|symbol|file|module|deps|impact|db|api|tests|tree|docs|graph|ai-context> <term>");
            false
        }
    }
}

fn query_search(root: &Path, term: &str) -> bool {
    let (Some(files), Some(symbols)) = (
        load_index(root, "files.json"),
        load_index(root, "symbols.json"),
    ) else {
        eprintln!("Missing index files. Run `npm run index:build`.");
        return false;
    };
    let f_hits: Vec<&JsonValue> = files
        .get("files")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|f| matches_term(f.get_str("path"), term))
        .take(20)
        .collect();
    let s_hits: Vec<&JsonValue> = symbols
        .get("symbols")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|s| matches_term(s.get_str("symbol"), term))
        .take(25)
        .collect();

    println!("=== SEARCH: \"{}\" ===", term);
    println!("Files ({}):", f_hits.len());
    for f in f_hits {
        println!(
            "  - {} [{} | {}L]",
            f.get_str("path"),
            f.get_str("module"),
            f.get_u64("lines")
        );
    }
    println!("Symbols ({}):", s_hits.len());
    for s in s_hits {
        println!(
            "  - {} [{}] -> {}:L{}-L{}",
            s.get_str("symbol"),
            s.get_str("type"),
            s.get_str("file"),
            s.get_u64("start_line"),
            s.get_u64("end_line")
        );
    }
    true
}

fn query_symbol(root: &Path, term: &str) -> bool {
    let Some(symbols) = load_index(root, "symbols.json") else {
        return false;
    };
    for s in symbols
        .get("symbols")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|s| matches_term(s.get_str("symbol"), term))
        .take(40)
    {
        println!(
            "{} [{}] -> {}:L{}-L{} ({})",
            s.get_str("symbol"),
            s.get_str("type"),
            s.get_str("file"),
            s.get_u64("start_line"),
            s.get_u64("end_line"),
            s.get_str("module")
        );
    }
    true
}

fn query_file(root: &Path, term: &str) -> bool {
    let Some(files) = load_index(root, "files.json") else {
        return false;
    };
    for f in files
        .get("files")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|f| matches_term(f.get_str("path"), term))
        .take(25)
    {
        println!(
            "{} | mod={} | layer={} | {}L | symbols={}",
            f.get_str("path"),
            f.get_str("module"),
            f.get_str("layer"),
            f.get_u64("lines"),
            f.get_u64("symbol_count")
        );
    }
    true
}

fn query_module(root: &Path, term: &str) -> bool {
    let Some(mods) = load_index(root, "modules.json") else {
        return false;
    };
    for m in mods
        .get("modules")
        .and_then(JsonValue::as_array)
        .unwrap_or(&[])
        .iter()
        .filter(|m| matches_term(m.get_str("name"), term))
    {
        let svcs = m
            .get("services")
            .and_then(JsonValue::as_array)
            .map_or(0, |a| a.len());
        let comps = m
            .get("components")
            .and_then(JsonValue::as_array)
            .map_or(0, |a| a.len());
        let logic = m
            .get("logic_files")
            .and_then(JsonValue::as_array)
            .map_or(0, |a| a.len());
        let tests = m
            .get("test_files")
            .and_then(JsonValue::as_array)
            .map_or(0, |a| a.len());
        println!(
            "{}: files={}, services={}, components={}, logic={}, tests={}",
            m.get_str("name"),
            m.get_u64("file_count"),
            svcs,
            comps,
            logic,
            tests
        );
    }
    true
}
