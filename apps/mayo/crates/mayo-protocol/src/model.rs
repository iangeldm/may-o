use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Una herramienta tal como la ve el modelo: nombre, para qué sirve y el
/// JSON Schema de su entrada.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ToolSpec {
    pub name: String,
    pub description: String,
    pub input_schema: Value,
}

/// Consumo de una llamada al modelo. `input_tokens` no incluye lo leído del
/// caché: cada adaptador lo normaliza así para que sumar sea correcto.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Usage {
    pub input_tokens: u64,
    pub output_tokens: u64,
    #[serde(default)]
    pub cache_read_tokens: u64,
    #[serde(default)]
    pub cache_write_tokens: u64,
    /// Parte de `output_tokens` gastada en razonar.
    #[serde(default)]
    pub reasoning_tokens: u64,
}

impl Usage {
    pub fn add(&mut self, other: &Usage) {
        self.input_tokens += other.input_tokens;
        self.output_tokens += other.output_tokens;
        self.cache_read_tokens += other.cache_read_tokens;
        self.cache_write_tokens += other.cache_write_tokens;
        self.reasoning_tokens += other.reasoning_tokens;
    }

    /// Todo lo que el modelo leyó en esta llamada (lo que ocupa el contexto).
    pub fn context_tokens(&self) -> u64 {
        self.input_tokens + self.cache_read_tokens + self.cache_write_tokens
    }

    pub fn is_empty(&self) -> bool {
        *self == Usage::default()
    }
}

/// Por qué el modelo dejó de escribir.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StopReason {
    End,
    ToolUse,
    MaxTokens,
    Refusal,
    Other(String),
}

/// Lo que un proveedor emite mientras responde, ya normalizado.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ModelEvent {
    TextDelta {
        text: String,
    },
    ReasoningDelta {
        text: String,
    },
    ReasoningSignature {
        signature: String,
    },
    /// El modelo empezó a escribir una llamada (para mostrarla cuanto antes).
    ToolCallStart {
        id: String,
        name: String,
    },
    /// Un trozo del JSON de la entrada, tal como llega.
    ToolCallDelta {
        id: String,
        json: String,
    },
    /// La llamada completa, con la entrada ya parseada (un objeto). Si lo que
    /// escribió el modelo no era un objeto JSON válido (lo más común: la
    /// respuesta se cortó por el tope de tokens a mitad de la entrada),
    /// `input` es ese texto tal cual, como cadena: el motor no la ejecuta y
    /// se lo dice al modelo, en vez de tumbar el turno.
    ToolCall {
        id: String,
        name: String,
        input: Value,
    },
    /// La firma opaca de una llamada (Gemini): llega antes que su `ToolCall`.
    ToolCallSignature {
        id: String,
        signature: String,
    },
    Usage {
        usage: Usage,
    },
    Finish {
        reason: StopReason,
    },
}
