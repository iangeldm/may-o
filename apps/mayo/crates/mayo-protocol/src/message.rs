use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Quién habla. Los resultados de herramientas viajan en un mensaje `User`
/// (cada proveedor los traduce a su forma).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    User,
    Assistant,
}

/// Un trozo de un mensaje, neutro respecto al proveedor.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Part {
    Text {
        text: String,
    },
    /// Lo que el modelo pensó. `signature` es opaca: algunos proveedores la
    /// exigen de vuelta para aceptar el razonamiento en el turno siguiente.
    Reasoning {
        text: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        signature: Option<String>,
    },
    ToolCall {
        id: String,
        name: String,
        input: Value,
        /// Opaca, como la del razonamiento: Gemini la exige de vuelta junto
        /// a la llamada (`thoughtSignature`).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        signature: Option<String>,
    },
    ToolResult {
        call_id: String,
        name: String,
        output: Value,
        #[serde(default)]
        is_error: bool,
    },
    /// Imagen en base64.
    Image {
        media_type: String,
        data: String,
    },
    /// Una nota del motor para el modelo (el resumen de lo compactado, un
    /// aviso de verificación, un turno reanudado). Viaja como texto en un
    /// mensaje `User`, pero no la escribió la persona: la cara la muestra aparte.
    Notice {
        text: String,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Message {
    pub role: Role,
    pub parts: Vec<Part>,
}

/// Con qué empieza la nota que pide seguir una respuesta cortada por el
/// tope de salida (`docs/TRUNCADO.md` §2).
pub const CONTINUATION_TAG: &str = "[Continuación]";

impl Message {
    pub fn user(text: impl Into<String>) -> Self {
        Self { role: Role::User, parts: vec![Part::Text { text: text.into() }] }
    }

    pub fn assistant(parts: Vec<Part>) -> Self {
        Self { role: Role::Assistant, parts }
    }

    /// Una nota del motor (viaja como `User`).
    pub fn notice(text: impl Into<String>) -> Self {
        Self { role: Role::User, parts: vec![Part::Notice { text: text.into() }] }
    }

    /// ¿Es solo una nota del motor?
    pub fn is_notice(&self) -> bool {
        !self.parts.is_empty() && self.parts.iter().all(|part| matches!(part, Part::Notice { .. }))
    }

    /// ¿Es la nota con la que el motor pide seguir una respuesta cortada
    /// por el tope de salida? (Las caras pintan seguida la continuación.)
    pub fn is_continuation(&self) -> bool {
        self.is_notice() && self.notice_text().starts_with(CONTINUATION_TAG)
    }

    /// El texto de las notas del motor.
    pub fn notice_text(&self) -> String {
        let mut out = String::new();
        for part in &self.parts {
            if let Part::Notice { text } = part {
                out.push_str(text);
            }
        }
        out
    }

    /// ¿Lleva resultados de herramientas?
    pub fn has_tool_results(&self) -> bool {
        self.parts.iter().any(|part| matches!(part, Part::ToolResult { .. }))
    }

    /// Los resultados de las herramientas de un paso (viajan como `User`).
    pub fn tool_results(parts: Vec<Part>) -> Self {
        Self { role: Role::User, parts }
    }

    pub fn has_tool_calls(&self) -> bool {
        self.tool_calls().next().is_some()
    }

    /// Solo el texto visible (sin razonamiento ni herramientas).
    pub fn text(&self) -> String {
        let mut out = String::new();
        for part in &self.parts {
            if let Part::Text { text } = part {
                out.push_str(text);
            }
        }
        out
    }

    pub fn tool_calls(&self) -> impl Iterator<Item = (&str, &str, &Value)> {
        self.parts.iter().filter_map(|part| match part {
            Part::ToolCall { id, name, input, .. } => Some((id.as_str(), name.as_str(), input)),
            _ => None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn las_partes_llevan_su_tipo_en_json() {
        let message = Message::assistant(vec![
            Part::Reasoning { text: "pienso".into(), signature: None },
            Part::Text { text: "hola".into() },
        ]);
        let json = serde_json::to_value(&message).expect("serializa");
        assert_eq!(json["role"], "assistant");
        assert_eq!(json["parts"][0]["type"], "reasoning");
        assert!(json["parts"][0].get("signature").is_none());
        assert_eq!(json["parts"][1], serde_json::json!({ "type": "text", "text": "hola" }));
        let back: Message = serde_json::from_value(json).expect("deserializa");
        assert_eq!(back, message);
        assert_eq!(back.text(), "hola");
    }
}
