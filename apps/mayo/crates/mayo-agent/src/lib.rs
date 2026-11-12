//! El motor del agente. No conoce ninguna cara: recibe [`Command`]s por un
//! canal y cuenta todo lo que pasa con [`AgentEvent`]s por otro.
//!
//! El ciclo de un turno:
//!
//! ```text
//! Entrada → Contexto → Modelo (stream) ─┬─ sin llamadas → Terminar
//!              ▲                        └─ llamadas → por cada una:
//!              │                             Plan → Permiso → Ejecutar → Resultado
//!              └──────────── resultados ◄────┘
//! ```
//!
//! Cada vuelta es un «paso»; el turno acaba cuando el modelo responde sin
//! pedir herramientas, cuando la persona lo detiene o al llegar al tope de
//! pasos. Nada se ejecuta sin pasar por `mayo_permissions::decide`.
//!
//! [`Command`]: mayo_protocol::Command
//! [`AgentEvent`]: mayo_protocol::AgentEvent

mod collect;
pub mod context;
mod engine;
mod prompt;
mod recall;
mod retry;
pub mod security;
mod tools;

pub use collect::Collector;
pub use engine::{
    DEFAULT_MAX_CONTINUATIONS, DEFAULT_MAX_STEPS, DEFAULT_MAX_TOOL_CALLS, DEFAULT_TOOL_TIMEOUT,
    EngineHandle, EngineOptions, ModelResolver, spawn,
};
pub use prompt::{Environment, system_prompt};
pub use retry::RetryPolicy;
