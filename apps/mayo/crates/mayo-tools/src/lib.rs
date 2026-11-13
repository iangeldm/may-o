//! Las herramientas del agente: lo que `mayo` puede hacer en el equipo.
//!
//! Una herramienta es un [`Tool`]: un nombre, un esquema de entrada y dos
//! mitades.
//!
//! - `plan`: valida la entrada y dice **qué va a hacer** ([`Plan`]: la acción
//!   para `mayo-permissions`, el texto que se compara con las reglas y una
//!   línea para la persona). No toca nada.
//! - `run`: lo hace. Solo se llama si el motor ya decidió que se puede.
//!
//! El motor nunca ejecuta sin pasar el `Plan` por `mayo_permissions::decide`.
//! Las herramientas se escriben con [`TypedTool`] (entrada con tipo, `serde`
//! la valida) y se guardan en un [`Registry`].
//!
//! Familias de hoy: [`fs`] (archivos) y [`shell`] (consola y procesos). Web,
//! navegador y control del equipo entran después con este mismo trait y las
//! acciones `Network` y `System` que `mayo-permissions` ya conoce.

mod context;
pub mod fs;
mod redact;
mod registry;
pub mod shell;
mod spill;
#[cfg(any(test, feature = "testing"))]
pub mod testing;
pub mod text;

use std::future::Future;

use async_trait::async_trait;
use mayo_permissions::command::CommandRisk;
use mayo_permissions::gate::Action;
use mayo_permissions::net::NetMethod;
use mayo_protocol::{PermissionClass, RiskLevel, ToolSpec};
use serde::de::DeserializeOwned;
use serde_json::Value;
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

pub use context::ToolContext;
pub use registry::Registry;
pub use spill::{Spill, SpillMarks};

/// Por qué una herramienta no pudo hacer lo pedido. El texto es para el
/// modelo: tiene que decirle cómo arreglarlo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ToolError {
    #[error("Argumentos inválidos: {0}")]
    InvalidInput(String),
    #[error("{0}")]
    Failed(String),
    #[error("Cancelado por la persona.")]
    Cancelled,
}

impl ToolError {
    pub fn failed(message: impl Into<String>) -> Self {
        ToolError::Failed(message.into())
    }

    /// Un error del disco con la ruta y el verbo («leer», «escribir»).
    pub fn io(verb: &str, path: &str, error: &std::io::Error) -> Self {
        let detail = match error.kind() {
            std::io::ErrorKind::NotFound => "no existe".to_owned(),
            std::io::ErrorKind::PermissionDenied => "el sistema no da permiso".to_owned(),
            _ => error.to_string(),
        };
        ToolError::Failed(format!("No pude {verb} {path}: {detail}."))
    }
}

/// Lo que una llamada va a hacer, antes de hacerlo.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Plan {
    /// Para `mayo_permissions::decide`. `None`: no toca nada fuera del
    /// agente (leer la salida de un proceso propio).
    pub action: Option<Action>,
    /// Lo que se compara con las reglas: el comando o la ruta absoluta.
    pub subject: String,
    /// Una línea para la persona («Leer src/main.rs»).
    pub summary: String,
    /// Patrones que aprobarían esto mismo el resto de la sesión. Vacío: se
    /// pregunta cada vez.
    pub remember: Vec<String>,
}

impl Plan {
    pub fn class(&self) -> PermissionClass {
        match &self.action {
            None | Some(Action::Read { .. }) => PermissionClass::Read,
            Some(Action::Write { .. } | Action::Create { .. }) => PermissionClass::Write,
            Some(Action::Delete { .. } | Action::Kill) => PermissionClass::Destructive,
            Some(Action::Command { risk: CommandRisk::Dangerous, .. }) => {
                PermissionClass::Destructive
            }
            Some(Action::Command { .. }) => PermissionClass::Execute,
            Some(Action::Network { .. } | Action::Publish) => PermissionClass::Network,
            Some(Action::System) => PermissionClass::System,
        }
    }

    pub fn risk(&self) -> RiskLevel {
        match &self.action {
            None => RiskLevel::Low,
            // N1 bajo; N2 y N5 medio; N6 alto (§1.6). N3/N4 dependen de la
            // conversación: el diálogo los muestra con sus reglas.
            Some(Action::Network { target }) => match target {
                Ok(t) if t.method == NetMethod::Submit => RiskLevel::High,
                Ok(t) if t.method == NetMethod::Interact || !t.is_public() => RiskLevel::Medium,
                _ => RiskLevel::Low,
            },
            Some(Action::Read { target }) => {
                if target.sensitive {
                    RiskLevel::Medium
                } else {
                    RiskLevel::Low
                }
            }
            Some(Action::Write { targets }) => {
                if targets.iter().any(|target| target.sensitive || !target.inside) {
                    RiskLevel::High
                } else {
                    RiskLevel::Medium
                }
            }
            Some(Action::Create { target }) => {
                if target.sensitive || !(target.inside || target.user_folder) {
                    RiskLevel::High
                } else {
                    RiskLevel::Medium
                }
            }
            Some(Action::Command { risk, .. }) => match risk {
                CommandRisk::ReadOnly => RiskLevel::Low,
                CommandRisk::Normal => RiskLevel::Medium,
                CommandRisk::Dangerous => RiskLevel::High,
            },
            Some(Action::Kill | Action::System) => RiskLevel::Medium,
            Some(Action::Delete { .. } | Action::Publish) => RiskLevel::High,
        }
    }

    /// ¿Puede correr a la vez que otras? Solo lo que únicamente lee del
    /// disco: no cambia nada ni depende del orden.
    pub fn is_parallel_safe(&self) -> bool {
        matches!(self.action, Some(Action::Read { .. }))
    }

    /// ¿Se puede aprobar para la sesión? Lo protegido pregunta siempre.
    pub fn can_remember(&self) -> bool {
        !self.remember.is_empty() && self.action.as_ref().is_some_and(|a| !a.is_protected())
    }
}

/// De dónde viene lo que devuelve una herramienta (`docs/SEGURIDAD.md` §1.1).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Provenance {
    /// Lo produjo el equipo de la persona (disco del proyecto, comandos locales).
    #[default]
    Local,
    /// Viene de afuera: lo escribió alguien que no es la persona.
    External {
        /// `https://ejemplo.com/a`, `search:brave`, `mcp:github`, una ruta…
        source: String,
    },
}

/// Lo que una herramienta devuelve.
#[derive(Debug, Clone, PartialEq)]
pub struct ToolOutput {
    /// Para el modelo: texto, o JSON cuando son datos.
    pub content: Value,
    /// Para la persona, en una línea («120 líneas», «código 1»).
    pub summary: String,
    /// Corrió pero salió mal (un comando con código distinto de 0).
    pub is_error: bool,
    /// De dónde viene el contenido. `External` contamina la conversación.
    pub provenance: Provenance,
    /// El contenido puede ser sensible (una ruta sensible): enciende
    /// `exposed`. El motor toma el origen del plan (la ruta o el comando).
    pub sensitive: bool,
}

impl ToolOutput {
    pub fn text(content: impl Into<String>, summary: impl Into<String>) -> Self {
        Self::json(Value::String(content.into()), summary)
    }

    pub fn json(content: Value, summary: impl Into<String>) -> Self {
        Self {
            content,
            summary: summary.into(),
            is_error: false,
            provenance: Provenance::Local,
            sensitive: false,
        }
    }

    /// Marca el contenido como venido de afuera.
    pub fn external(mut self, source: impl Into<String>) -> Self {
        self.provenance = Provenance::External { source: source.into() };
        self
    }

    /// Marca el contenido como potencialmente sensible.
    pub fn sensitive(mut self) -> Self {
        self.sensitive = true;
        self
    }

    /// Con la procedencia y la sensibilidad de otro resultado (p. ej. un
    /// archivo de spill que guarda las de quien lo escribió).
    pub fn with_marks(mut self, provenance: Provenance, sensitive: bool) -> Self {
        self.provenance = provenance;
        self.sensitive = sensitive;
        self
    }
}

/// Lo que el motor le da a una herramienta mientras corre.
#[derive(Debug, Clone, Default)]
pub struct ToolIo {
    /// Se dispara cuando la persona detiene el turno: hay que soltar ya.
    pub cancel: CancellationToken,
    /// Salida en vivo (lo que un comando va escribiendo).
    pub output: Option<mpsc::Sender<String>>,
}

impl ToolIo {
    pub async fn emit(&self, text: String) {
        if let Some(output) = &self.output {
            // Si el motor ya no escucha, la salida final lo lleva igual.
            let _ = output.send(text).await;
        }
    }
}

/// Una herramienta, tal como la usa el motor.
#[async_trait]
pub trait Tool: Send + Sync + std::fmt::Debug {
    fn name(&self) -> &'static str;

    /// Nombre, descripción y esquema: lo que ve el modelo.
    fn spec(&self) -> ToolSpec;

    /// Valida la entrada y dice qué haría. No toca nada.
    fn plan(&self, input: &Value, context: &ToolContext) -> Result<Plan, ToolError>;

    async fn run(
        &self,
        input: Value,
        context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError>;
}

/// Una herramienta con entrada tipada. Implementar esto da [`Tool`] gratis:
/// `serde` valida la entrada antes de `plan` y de `run`.
pub trait TypedTool: Send + Sync + std::fmt::Debug + 'static {
    const NAME: &'static str;
    const DESCRIPTION: &'static str;
    type Input: DeserializeOwned + Send + 'static;

    /// ¿Se pasa el detector de secretos por lo que devuelve? No en los
    /// listados de nombres (`fs_list`, `fs_find`, `fs_info`): un nombre de
    /// archivo no es un secreto (`docs/SEGURIDAD.md` §1.4).
    const SCANS_CONTENT: bool = true;

    /// El JSON Schema de `Input` (un objeto con `properties` y `required`).
    fn schema() -> Value;

    fn plan(&self, input: &Self::Input, context: &ToolContext) -> Result<Plan, ToolError>;

    fn run(
        &self,
        input: Self::Input,
        context: &ToolContext,
        io: ToolIo,
    ) -> impl Future<Output = Result<ToolOutput, ToolError>> + Send;
}

fn parse<T: DeserializeOwned>(input: &Value) -> Result<T, ToolError> {
    T::deserialize(input).map_err(|error| ToolError::InvalidInput(error.to_string()))
}

#[async_trait]
impl<T: TypedTool> Tool for T {
    fn name(&self) -> &'static str {
        T::NAME
    }

    fn spec(&self) -> ToolSpec {
        ToolSpec {
            name: T::NAME.to_owned(),
            description: T::DESCRIPTION.to_owned(),
            input_schema: T::schema(),
        }
    }

    fn plan(&self, input: &Value, context: &ToolContext) -> Result<Plan, ToolError> {
        TypedTool::plan(self, &parse::<T::Input>(input)?, context)
    }

    async fn run(
        &self,
        input: Value,
        context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let result = TypedTool::run(self, parse::<T::Input>(&input)?, context, io).await;
        // Todo resultado sale oculto y marcado (`docs/SEGURIDAD.md` §1.7).
        redact::finish(result, context, T::SCANS_CONTENT)
    }
}
