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
    /// Qué reglas piden la aprobación, de la más grave a la menos
    /// (`"N3a"`, `"N4b"`, `"http"`, `"tainted"`, `"base"`; `docs/SEGURIDAD.md` §1.8).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub rules: Vec<String>,
    /// Una petición de red: adónde va y cuánto lleva (§1.6).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub network: Option<NetworkRequest>,
}

/// Lo que el diálogo muestra de una petición de red. Nunca la URL con su
/// consulta: esa va en `subject`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NetworkRequest {
    /// Host normalizado (punycode, minúsculas).
    pub host: String,
    pub port: u16,
    /// La clase del destino: `public`, `loopback`, `private`, `link_local`.
    pub class: NetClass,
    /// `read`, `interact` o `submit`.
    pub method: NetMethodKind,
    /// Caracteres que eligió el agente y que salen del equipo.
    pub carga: usize,
    /// N3b: de dónde salió el secreto que lleva (el origen, nunca el valor).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub secret_from: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NetClass {
    Public,
    Loopback,
    Private,
    LinkLocal,
}

impl NetClass {
    pub fn label(self) -> &'static str {
        match self {
            NetClass::Public => "internet",
            NetClass::Loopback => "este equipo",
            NetClass::Private => "red privada",
            NetClass::LinkLocal => "enlace local",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NetMethodKind {
    Read,
    Interact,
    Submit,
}

impl NetMethodKind {
    pub fn label(self) -> &'static str {
        match self {
            NetMethodKind::Read => "leer",
            NetMethodKind::Interact => "interactuar",
            NetMethodKind::Submit => "enviar",
        }
    }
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
