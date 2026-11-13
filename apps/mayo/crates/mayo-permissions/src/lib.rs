//! Qué puede hacer el agente sin preguntar. Todo aquí es puro: texto y
//! rutas entran, una decisión sale; nada se ejecuta ni se toca en disco
//! (salvo seguir enlaces al resolver una ruta).
//!
//! Portado del motor de TypeScript (`packages/agent/src/permissions`), con
//! sus tablas de casos como tests.
//!
//! - [`split`]: parte una línea de PowerShell o bash en comandos simples.
//! - [`command`]: el riesgo de un comando (`ReadOnly`, `Normal`, `Dangerous`).
//! - [`hardline`]: lo que nunca se hace, ni con permiso.
//! - [`net`]: una petición de red normalizada y clasificada (N0).
//! - [`path`]: una ruta escrita por el modelo → absoluta y clasificada.
//! - [`rules`]: reglas de la persona por patrón (gana la última que coincide).
//! - [`gate`]: la decisión final (`Allow`, `Ask`, `Deny`).
//! - [`secrets`]: secretos en texto (detector y huellas).
//!
//! Es una ayuda para decidir cuándo preguntar, no un aislamiento: un
//! programa aprobado corre el código que sea.

pub mod command;
pub mod gate;
pub mod hardline;
pub mod net;
pub mod path;
mod re;
pub mod rules;
pub mod secrets;
pub mod split;

pub use command::{
    CommandRisk, classify_command, fetches_network, is_compound_command, reads_secrets,
};
pub use gate::{Action, Decision, DenyCause, GateContext, GateRule, Mode, decide, needs_approval};
pub use hardline::{DataHome, hardline_reason};
pub use net::{
    HostClass, NetDeny, NetDenyKind, NetMethod, NetScheme, NetTarget, NetVia, PSL_VERSION,
};
pub use path::{PathContext, Platform, ResolvedPath, resolve_path};
pub use rules::{PermissionRule, RuleAction};
pub use split::{Dialect, command_prefix, split_command};
