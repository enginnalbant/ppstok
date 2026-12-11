//! Pure Rust ERP Domain Compute Engine (zero external crates, zero `unsafe`).

pub mod csv_fields;
pub mod currency;
pub mod financial;
pub mod inventory;
pub mod order_status;
pub mod purchasing;
pub mod reconciliation;
pub mod search;
pub mod text_tools;
pub mod vendor_kpi;

#[cfg(test)]
mod tests_core;
#[cfg(test)]
mod tests_extended;
