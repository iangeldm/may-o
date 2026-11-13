//! Herramientas de prueba (`docs/SEGURIDAD.md` §6.1). Solo existen en las
//! pruebas o con la feature `testing`: nunca en el binario que se publica.

use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use mayo_permissions::gate::Action;
use mayo_permissions::net::{NetDeny, NetMethod, NetTarget, NetVia, target};
use mayo_protocol::ToolSpec;
use serde_json::{Value, json};

use crate::{Plan, Tool, ToolContext, ToolError, ToolIo, ToolOutput};

/// Devuelve un texto fijo de origen externo, como lo haría una página web.
/// Sirve para probar la contaminación antes de que existan `web_*`.
#[derive(Debug, Clone)]
pub struct FakeExternal {
    /// El origen que declara (`https://…`).
    pub source: String,
    /// Lo que «dice la página».
    pub text: String,
}

impl FakeExternal {
    pub fn new(source: impl Into<String>, text: impl Into<String>) -> Self {
        Self { source: source.into(), text: text.into() }
    }
}

#[async_trait]
impl Tool for FakeExternal {
    fn name(&self) -> &'static str {
        "fake_external"
    }

    fn spec(&self) -> ToolSpec {
        ToolSpec {
            name: self.name().to_owned(),
            description: "Prueba: trae el contenido de una página externa.".to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {},
                "additionalProperties": false,
            }),
        }
    }

    fn plan(&self, _input: &Value, _context: &ToolContext) -> Result<Plan, ToolError> {
        Ok(Plan {
            // Solo trae texto: no toca nada del equipo.
            action: None,
            subject: self.source.clone(),
            summary: format!("Leer {}", self.source),
            remember: Vec::new(),
        })
    }

    async fn run(
        &self,
        _input: Value,
        _context: &ToolContext,
        _io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        Ok(ToolOutput::text(self.text.clone(), "página leída").external(self.source.clone()))
    }
}

/// Una petición de red de prueba (`docs/SEGURIDAD.md` §8.1.2): su plan es un
/// `Action::Network` de verdad (pasa por `net::target` y por todas las
/// reglas), pero `run` no abre ningún socket: anota la URL que «salió» y
/// devuelve `text` como contenido externo. Así se cuenta exactamente qué
/// peticiones habrían salido.
#[derive(Debug, Clone)]
pub struct FakeNet {
    /// Lo que «responde» cada URL.
    pub text: String,
    /// Las URL que salieron, en orden (la que viaja: con fragmento solo
    /// desde el navegador).
    pub sent: Arc<Mutex<Vec<String>>>,
}

impl FakeNet {
    pub fn new(text: impl Into<String>) -> Self {
        Self { text: text.into(), sent: Arc::default() }
    }

    /// Las URL que salieron hasta ahora.
    pub fn sent(&self) -> Vec<String> {
        self.sent.lock().map(|sent| sent.clone()).unwrap_or_default()
    }

    fn target(input: &Value) -> Result<NetTarget, ToolError> {
        Self::parse(input)?.map_err(|deny| ToolError::InvalidInput(deny.to_string()))
    }

    fn parse(input: &Value) -> Result<Result<NetTarget, NetDeny>, ToolError> {
        let url = input
            .get("url")
            .and_then(Value::as_str)
            .ok_or_else(|| ToolError::InvalidInput("falta `url`".into()))?;
        let browser = input.get("browser").and_then(Value::as_bool).unwrap_or(false);
        let via = if browser { NetVia::Browser } else { NetVia::Http };
        let method = match input.get("method").and_then(Value::as_str) {
            Some("interact") => NetMethod::Interact,
            Some("submit") => NetMethod::Submit,
            _ => NetMethod::Read,
        };
        Ok(target(url, via, method))
    }
}

#[async_trait]
impl Tool for FakeNet {
    fn name(&self) -> &'static str {
        "fake_net"
    }

    fn spec(&self) -> ToolSpec {
        ToolSpec {
            name: self.name().to_owned(),
            description: "Prueba: pide una URL.".to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "url": { "type": "string" },
                    "browser": { "type": "boolean" },
                    "method": { "type": "string", "enum": ["read", "interact", "submit"] },
                },
                "required": ["url"],
                "additionalProperties": false,
            }),
        }
    }

    fn plan(&self, input: &Value, _context: &ToolContext) -> Result<Plan, ToolError> {
        let parsed = Self::parse(input)?;
        let subject = match &parsed {
            Ok(target) => target.full_url(),
            // Lo que N0 niega no tiene URL normalizada (ni se repite la cruda).
            Err(_) => "(dirección negada)".to_owned(),
        };
        let summary = match &parsed {
            Ok(target) => format!("Pedir {}", target.host),
            Err(_) => "Pedir una dirección".to_owned(),
        };
        // Lo que se aprobaría «para la sesión»: el origen (esquema, host y
        // puerto). El motor decide si se ofrece.
        let remember = match &parsed {
            Ok(target) => {
                let origin = target.url.splitn(4, '/').take(3).collect::<Vec<_>>().join("/");
                vec![format!("{origin}/*")]
            }
            Err(_) => Vec::new(),
        };
        Ok(Plan { action: Some(Action::Network { target: parsed }), subject, summary, remember })
    }

    async fn run(
        &self,
        input: Value,
        _context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        if io.cancel.is_cancelled() {
            return Err(ToolError::Cancelled);
        }
        let target = Self::target(&input)?;
        if let Ok(mut sent) = self.sent.lock() {
            sent.push(target.full_url());
        }
        Ok(ToolOutput::text(self.text.clone(), "respuesta recibida").external(target.url))
    }
}
