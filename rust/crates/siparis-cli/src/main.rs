//! Native Rust CLI replacing Node.js governance scripts (`arch-check`, `index-check`, `index-query`, `audit`).

mod arch_check;
mod arch_graph;
mod audit;
mod index_check;
mod index_query;
mod index_query_catalog;
mod index_query_tree;
mod json_mini;
mod sha256;
#[cfg(test)]
mod tests;

use std::env;
use std::process::ExitCode;

fn print_usage() {
    eprintln!("siparis-cli <command> [args]");
    eprintln!(
        "  arch-check                 Verify TS/Rust file sizes, layer boundaries, and cycles"
    );
    eprintln!("  index-check                Verify SHA-256 freshness of docs/codebase/indexes");
    eprintln!(
        "  index-query <cmd> [term]   Query search|symbol|file|module|deps|impact|db|api|tests|tree|docs|graph|ai-context"
    );
    eprintln!("  audit                      Report effective LOC and Rust adoption share");
}

fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    let Some(cmd) = args.first().map(String::as_str) else {
        print_usage();
        return ExitCode::from(1);
    };
    let root = env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from("."));

    let ok = match cmd {
        "arch-check" => arch_check::run(&root),
        "index-check" => index_check::run(&root),
        "index-query" => index_query::run(&root, &args[1..]),
        "audit" => audit::run(&root),
        _ => {
            print_usage();
            false
        }
    };

    if ok {
        ExitCode::SUCCESS
    } else {
        ExitCode::from(1)
    }
}
