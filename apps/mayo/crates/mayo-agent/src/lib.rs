//! El motor del agente. No conoce ninguna cara: recibe [`Command`]s por un
//! canal y cuenta todo lo que pasa con [`AgentEvent`]s por otro.
//!
//! Hoy el ciclo de un turno es `Entrada → Contexto → Razonar (stream) →
//! Evaluar → Terminar`, con reintentos y cancelación. La selección de
//! herramientas, los permisos y la ejecución entran en la fase 5 sobre esta
//! misma máquina.
//!
//! [`Command`]: mayo_protocol::Command
//! [`AgentEvent`]: mayo_protocol::AgentEvent

mod collect;
mod engine;
mod prompt;
mod retry;

pub use collect::Collector;
pub use engine::{EngineHandle, EngineOptions, ModelResolver, spawn};
pub use prompt::{Environment, system_prompt};
pub use retry::RetryPolicy;
