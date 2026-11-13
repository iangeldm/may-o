//! `mayo-bench`: mide `mayo` como lo siente la persona (procesos completos
//! contra un modelo simulado) y compara lados y ramas. Ver
//! `docs/RENDIMIENTO.md` y `specs/mayo/70-benchmarks-y-linea-base.md`.
//!
//! Es una hoja del workspace: puede usar cualquier crate de `mayo`, y
//! ninguno puede depender de él (`crates/mayo/tests/architecture.rs`).

pub mod entorno;
pub mod medida;
pub mod metricas;
pub mod modelo;
pub mod proceso;
pub mod pty;
pub mod repo;
pub mod rss;
