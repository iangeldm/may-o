//! Piezas puras del paso de herramientas: qué pidió el modelo, cuándo se
//! está repitiendo y cómo se le contesta.

use std::collections::HashSet;

use mayo_protocol::{Message, Part, ToolStatus};
use serde_json::Value;

/// Una llamada que el modelo pidió.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Call {
    pub id: String,
    pub name: String,
    pub input: Value,
}

pub(crate) fn calls_of(message: &Message) -> Vec<Call> {
    message
        .tool_calls()
        .map(|(id, name, input)| Call {
            id: id.to_owned(),
            name: name.to_owned(),
            input: input.clone(),
        })
        .collect()
}

/// Cómo acabó una llamada: lo que va al modelo y lo que ve la persona.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Outcome {
    pub content: Value,
    pub status: ToolStatus,
    pub summary: String,
}

impl Outcome {
    pub fn error(message: impl Into<String>) -> Self {
        let message = message.into();
        let summary = message.lines().next().unwrap_or_default().to_owned();
        Self { content: Value::String(message), status: ToolStatus::Error, summary }
    }

    pub fn denied(message: impl Into<String>) -> Self {
        Self { status: ToolStatus::Denied, ..Self::error(message) }
    }

    pub fn cancelled() -> Self {
        Self {
            content: Value::String(
                "Cancelado: la persona detuvo el turno antes de que esto terminara.".into(),
            ),
            status: ToolStatus::Cancelled,
            summary: "cancelado".into(),
        }
    }

    pub fn into_part(self, call: &Call) -> Part {
        Part::ToolResult {
            call_id: call.id.clone(),
            name: call.name.clone(),
            output: self.content,
            is_error: self.status != ToolStatus::Ok,
        }
    }
}

/// Los ids de las llamadas tienen que ser únicos en la conversación: los
/// resultados se emparejan por id. Algunos proveedores no dan id o lo
/// repiten en cada respuesta (`call_1`); esos se cambian por uno propio.
#[derive(Debug, Default)]
pub(crate) struct CallIds {
    seen: HashSet<String>,
}

impl CallIds {
    pub fn from_history(history: &[Message]) -> Self {
        let mut ids = Self::default();
        for message in history {
            for (id, _, _) in message.tool_calls() {
                ids.seen.insert(id.to_owned());
            }
        }
        ids
    }

    /// Deja únicos los ids de `message`. `fresh` da un id nuevo.
    pub fn normalize(&mut self, message: &mut Message, mut fresh: impl FnMut() -> String) {
        for part in &mut message.parts {
            if let Part::ToolCall { id, .. } = part {
                if id.is_empty() || self.seen.contains(id.as_str()) {
                    *id = fresh();
                }
                self.seen.insert(id.clone());
            }
        }
    }
}

/// Cuántas veces seguidas se admite la misma llamada con la misma entrada.
pub(crate) const MAX_REPEATS: u32 = 3;

/// Detecta al modelo dando vueltas: la misma llamada una y otra vez.
#[derive(Debug, Default)]
pub(crate) struct RepeatGuard {
    last: Option<(String, Value)>,
    count: u32,
}

impl RepeatGuard {
    /// Anota la llamada y dice si ya se repitió demasiado.
    pub fn is_stuck(&mut self, call: &Call) -> bool {
        let same = self
            .last
            .as_ref()
            .is_some_and(|(name, input)| *name == call.name && *input == call.input);
        if same {
            self.count += 1;
        } else {
            self.last = Some((call.name.clone(), call.input.clone()));
            self.count = 1;
        }
        self.count > MAX_REPEATS
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn call(name: &str, input: Value) -> Call {
        Call { id: "x".into(), name: name.into(), input }
    }

    #[test]
    fn los_ids_repetidos_o_vacios_se_cambian() {
        let tool_call = |id: &str| Part::ToolCall {
            id: id.into(),
            name: "fs_read".into(),
            input: json!({}),
            signature: None,
        };
        let history = vec![Message::assistant(vec![tool_call("call_1")])];
        let mut ids = CallIds::from_history(&history);
        let mut message =
            Message::assistant(vec![tool_call("call_1"), tool_call(""), tool_call("propio")]);
        let mut next = 0;
        ids.normalize(&mut message, || {
            next += 1;
            format!("nuevo_{next}")
        });
        let got: Vec<&str> = message.tool_calls().map(|(id, _, _)| id).collect();
        assert_eq!(got, vec!["nuevo_1", "nuevo_2", "propio"]);
    }

    #[test]
    fn la_misma_llamada_muchas_veces_es_un_atasco() {
        let mut guard = RepeatGuard::default();
        let read = call("fs_read", json!({ "path": "a" }));
        assert!(!guard.is_stuck(&read));
        assert!(!guard.is_stuck(&read));
        assert!(!guard.is_stuck(&read));
        assert!(guard.is_stuck(&read));
        // Otra entrada reinicia la cuenta.
        assert!(!guard.is_stuck(&call("fs_read", json!({ "path": "b" }))));
        assert!(!guard.is_stuck(&read));
    }

    #[test]
    fn los_resultados_llevan_el_id_y_marcan_el_error() {
        let read = call("fs_read", json!({}));
        let part = Outcome::error("No existe.\nMás detalle").into_part(&read);
        assert_eq!(
            part,
            Part::ToolResult {
                call_id: "x".into(),
                name: "fs_read".into(),
                output: json!("No existe.\nMás detalle"),
                is_error: true,
            }
        );
        assert_eq!(Outcome::error("No existe.\nMás").summary, "No existe.");
        assert_eq!(Outcome::denied("no").status, ToolStatus::Denied);
    }
}
