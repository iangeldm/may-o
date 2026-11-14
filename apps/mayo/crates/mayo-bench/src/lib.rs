//! `mayo-bench`: mide `mayo` como lo siente la persona (procesos completos
//! contra un modelo simulado) y compara lados y ramas. Ver
//! `docs/PERFORMANCE.md` y `specs/mayo/70-benchmarks-y-linea-base.md`.
//!
//! Es una hoja del workspace: puede usar cualquier crate de `mayo`, y
//! ninguno puede depender de él (`crates/mayo/tests/architecture.rs`).

pub mod compare;
pub mod fake_model;
pub mod instructions;
pub mod internals;
pub mod machine;
pub mod measurement;
pub mod metrics;
pub mod panel;
pub mod process;
pub mod pty;
pub mod repo;
pub mod rss;
pub mod sandbox;
pub mod size;
