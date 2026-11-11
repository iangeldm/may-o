use serde::{Deserialize, Serialize};
use serde_json::Value;

/// La clase de permiso de una acción: qué toca.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PermissionClass {
    Read,
    Write,
    Execute,
    Network,
    System,
    /// Borra o no tiene vuelta atrás.
    Destructive,
}

impl PermissionClass {
    /// En palabras de persona.
    pub fn label(self) -> &'static str {
        match self {
            PermissionClass::Read => "lectura",
            PermissionClass::Write => "escritura",
            PermissionClass::Execute => "ejecución",
            PermissionClass::Network => "red",
            PermissionClass::System => "sistema",
            PermissionClass::Destructive => "destructivo",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    Low,
    Medium,
    High,
}

impl RiskLevel {
    pub fn label(self) -> &'static str {
        match self {
            RiskLevel::Low => "bajo",
            RiskLevel::Medium => "medio",
            RiskLevel::High => "alto",
        }
    }
}

/// Cuánto pregunta el agente. En `Auto` van solos los comandos normales
/// dentro de la carpeta; borrar y lo peligroso preguntan siempre.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PermissionMode {
    #[default]
    Manual,
    Auto,
}

impl PermissionMode {
    pub fn parse(text: &str) -> Option<Self> {
        match text.trim().to_lowercase().as_str() {
            "manual" => Some(PermissionMode::Manual),
            "auto" | "automatico" | "automático" => Some(PermissionMode::Auto),
            _ => None,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            PermissionMode::Manual => "manual",
            PermissionMode::Auto => "auto",
        }
    }
}

/// El motor pide permiso para una llamada. La cara responde con
/// `Command::PermissionReply` y el mismo `id`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PermissionRequest {
    pub id: String,
    pub call_id: String,
    pub tool: String,
    /// Qué va a hacer, en una línea («Borrar notas.txt»).
    pub summary: String,
    /// Lo que se compara con las reglas: el comando o la ruta completa.
    pub subject: String,
    pub input: Value,
    pub class: PermissionClass,
    pub risk: RiskLevel,
    /// Si se puede aprobar para el resto de la sesión, qué se aprobaría
    /// («git commit *»). `None`: borrar y lo peligroso preguntan cada vez.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub remember: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PermissionReply {
    /// Solo esta vez.
    Once,
    /// Esto y lo que se le parezca (`remember`) hasta cerrar la sesión.
    Session,
    Deny,
}

/// Cómo terminó una llamada a una herramienta.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ToolStatus {
    Ok,
    Error,
    /// Las reglas o la persona dijeron que no.
    Denied,
    Cancelled,
}
