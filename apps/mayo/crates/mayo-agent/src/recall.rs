//! `ctx_recall`: buscar en la conversación guardada lo que ya no está en el
//! contexto. Cuando lo viejo se resume, el detalle exacto (una ruta, un
//! número, lo que decía un error) puede quedar fuera del resumen; los
//! mensajes originales siguen en la base y esta herramienta los consulta.
//!
//! Vive en el motor y no en `mayo-tools` porque necesita la base.

use std::sync::{Arc, Mutex, PoisonError};

use async_trait::async_trait;
use mayo_protocol::ToolSpec;
use mayo_store::Store;
use mayo_tools::{Plan, Tool, ToolContext, ToolError, ToolIo, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::context::recall;

const DEFAULT_RESULTS: usize = 8;
const MAX_RESULTS: usize = 30;

/// La conversación activa, compartida entre el motor y la herramienta.
pub(crate) type ActiveThread = Arc<Mutex<Option<String>>>;

#[derive(Debug)]
pub(crate) struct Recall {
    pub store: Arc<Store>,
    pub thread: ActiveThread,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct RecallInput {
    query: String,
    limit: Option<usize>,
}

fn parse(input: &Value) -> Result<RecallInput, ToolError> {
    let parsed = RecallInput::deserialize(input)
        .map_err(|error| ToolError::InvalidInput(error.to_string()))?;
    if parsed.query.trim().is_empty() {
        return Err(ToolError::InvalidInput("`query` no puede estar vacío".into()));
    }
    Ok(parsed)
}

#[async_trait]
impl Tool for Recall {
    fn name(&self) -> &'static str {
        "ctx_recall"
    }

    fn spec(&self) -> ToolSpec {
        ToolSpec {
            name: self.name().to_owned(),
            description: "Busca en los mensajes guardados de ESTA conversación (lo que dijo la \
                persona, tus respuestas, llamadas y resultados de herramientas), incluido lo que \
                se compactó y ya no ves. Úsala cuando el resumen no traiga un detalle exacto que \
                necesitas: una ruta, un valor, el texto de un error, una instrucción. Devuelve \
                los trozos donde aparecen las palabras buscadas."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "Palabras a buscar (sin distinguir mayúsculas). Con varias, sale primero lo que las contiene todas." },
                    "limit": { "type": "integer", "minimum": 1, "maximum": MAX_RESULTS, "description": "Cuántos trozos devolver (8 por defecto)." },
                },
                "required": ["query"],
                "additionalProperties": false,
            }),
        }
    }

    fn plan(&self, input: &Value, _context: &ToolContext) -> Result<Plan, ToolError> {
        let input = parse(input)?;
        Ok(Plan {
            // Lee la memoria del propio agente: no toca nada de fuera.
            action: None,
            subject: input.query.clone(),
            summary: format!("Buscar «{}» en la conversación", input.query.trim()),
            remember: Vec::new(),
        })
    }

    async fn run(
        &self,
        input: Value,
        _context: &ToolContext,
        _io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let input = parse(&input)?;
        let thread = self.thread.lock().unwrap_or_else(PoisonError::into_inner).clone();
        let Some(thread) = thread else {
            return Ok(ToolOutput::text(
                "La conversación aún no tiene mensajes guardados.",
                "vacía",
            ));
        };
        let messages = self
            .store
            .numbered_messages(&thread)
            .map_err(|error| ToolError::failed(format!("No pude leer la conversación: {error}")))?;
        // Lo recordado lleva las marcas de la conversación (`docs/SEGURIDAD.md`
        // §1.1): si estaba contaminada o expuesta, lo que devuelve también.
        // Sin poder leer el estado, no se devuelve nada.
        let security = self.store.security(&thread).map_err(|error| {
            ToolError::failed(format!("No pude leer el estado de la conversación: {error}"))
        })?;
        let limit = input.limit.unwrap_or(DEFAULT_RESULTS).clamp(1, MAX_RESULTS);
        let found = recall(&messages, &input.query, limit);
        let summary = if found.starts_with('#') { "encontrado" } else { "sin coincidencias" };
        let mut output = ToolOutput::text(found, summary);
        if security.tainted {
            output = output.external(format!("recall:{thread}"));
        }
        if security.exposed {
            output = output.sensitive();
        }
        Ok(output)
    }
}
