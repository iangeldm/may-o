use std::collections::HashMap;

use mayo_protocol::{Message, ModelEvent, Part, StopReason, Usage};

/// Junta los eventos de una respuesta en el mensaje del asistente,
/// respetando el orden en que llegaron texto, razonamiento y llamadas.
#[derive(Debug, Default)]
pub struct Collector {
    parts: Vec<Part>,
    /// Firmas que llegaron antes que su llamada.
    signatures: HashMap<String, String>,
    pub usage: Usage,
    pub stop: Option<StopReason>,
}

impl Collector {
    pub fn push(&mut self, event: &ModelEvent) {
        match event {
            ModelEvent::TextDelta { text } => match self.parts.last_mut() {
                Some(Part::Text { text: last }) => last.push_str(text),
                _ => self.parts.push(Part::Text { text: text.clone() }),
            },
            ModelEvent::ReasoningDelta { text } => match self.parts.last_mut() {
                Some(Part::Reasoning { text: last, signature: None }) => last.push_str(text),
                _ => self.parts.push(Part::Reasoning { text: text.clone(), signature: None }),
            },
            ModelEvent::ReasoningSignature { signature } => {
                let last = self.parts.iter_mut().rev().find_map(|part| match part {
                    Part::Reasoning { signature, .. } => Some(signature),
                    _ => None,
                });
                if let Some(slot) = last {
                    *slot = Some(signature.clone());
                }
            }
            ModelEvent::ToolCallSignature { id, signature } => {
                self.signatures.insert(id.clone(), signature.clone());
            }
            ModelEvent::ToolCall { id, name, input } => self.parts.push(Part::ToolCall {
                id: id.clone(),
                name: name.clone(),
                input: input.clone(),
                signature: self.signatures.remove(id),
            }),
            ModelEvent::Usage { usage } => self.usage = *usage,
            ModelEvent::Finish { reason } => self.stop = Some(reason.clone()),
            // Los trozos de una llamada solo sirven para mostrarla en vivo.
            ModelEvent::ToolCallStart { .. } | ModelEvent::ToolCallDelta { .. } => {}
        }
    }

    /// ¿Ya hay algo que la persona vio? (Entonces no se reintenta en silencio.)
    pub fn has_output(&self) -> bool {
        !self.parts.is_empty()
    }

    /// ¿Llegó texto visible? (Una respuesta cortada solo con razonamiento no
    /// tiene nada que continuar.)
    pub fn has_text(&self) -> bool {
        self.parts.iter().any(|part| matches!(part, Part::Text { text } if !text.is_empty()))
    }

    pub fn into_message(self) -> Message {
        Message::assistant(self.parts)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn junta_en_orden() {
        let mut collector = Collector::default();
        for event in [
            ModelEvent::ReasoningDelta { text: "pien".into() },
            ModelEvent::ReasoningDelta { text: "so".into() },
            ModelEvent::ReasoningSignature { signature: "f".into() },
            ModelEvent::TextDelta { text: "Ho".into() },
            ModelEvent::TextDelta { text: "la".into() },
            ModelEvent::ToolCallStart { id: "t".into(), name: "x".into() },
            ModelEvent::ToolCallSignature { id: "t".into(), signature: "g".into() },
            ModelEvent::ToolCall { id: "t".into(), name: "x".into(), input: json!({ "a": 1 }) },
            ModelEvent::TextDelta { text: "fin".into() },
            ModelEvent::Finish { reason: StopReason::End },
        ] {
            collector.push(&event);
        }
        assert!(collector.has_output());
        assert_eq!(collector.stop, Some(StopReason::End));
        assert_eq!(
            collector.into_message().parts,
            vec![
                Part::Reasoning { text: "pienso".into(), signature: Some("f".into()) },
                Part::Text { text: "Hola".into() },
                Part::ToolCall {
                    id: "t".into(),
                    name: "x".into(),
                    input: json!({ "a": 1 }),
                    signature: Some("g".into()),
                },
                Part::Text { text: "fin".into() },
            ]
        );
    }
}
