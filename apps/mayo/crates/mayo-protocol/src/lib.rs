//! El contrato entre el motor y cualquier cara (TUI, `-p`, servidor,
//! escritorio). Solo tipos y `serde`: sin IO, sin red, sin reloj.
//!
//! - [`message`]: la conversación tal como se guarda y se manda al modelo.
//! - [`model`]: lo que un proveedor emite mientras responde.
//! - [`event`]: lo que el motor cuenta a la cara.
//! - [`command`]: lo que la cara le pide al motor.
//! - [`tool`]: permisos y estado de las herramientas.

pub mod command;
pub mod event;
pub mod message;
pub mod model;
pub mod tool;

pub use command::Command;
pub use event::{
    AgentEvent, AgentState, DenialCause, DenialReason, FinishReason, PermissionDenial,
    SecuritySource, SecuritySummary, ThreadSummary,
};
pub use message::{CONTINUATION_TAG, ExternalMark, Message, Part, Role, SensitiveMark};
pub use model::{ModelEvent, StopReason, ToolSpec, Usage};
pub use tool::{
    NetClass, NetMethodKind, NetworkRequest, PermissionClass, PermissionMode, PermissionReply,
    PermissionRequest, RiskLevel, ToolStatus,
};
