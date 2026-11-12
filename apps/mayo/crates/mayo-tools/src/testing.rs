//! Herramientas de prueba (`docs/FASE5.md` §6.1). Solo existen en las
//! pruebas o con la feature `testing`: nunca en el binario que se publica.

use async_trait::async_trait;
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
