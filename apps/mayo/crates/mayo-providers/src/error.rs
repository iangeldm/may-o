use std::time::Duration;

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ProviderError {
    #[error("{provider} respondió {status}: {message}")]
    Http { provider: String, status: u16, message: String, retry_after: Option<Duration> },
    #[error("sin conexión con el proveedor: {0}")]
    Network(String),
    #[error("no entiendo la respuesta del proveedor: {0}")]
    Decode(String),
    /// Un error que el proveedor mandó dentro del stream.
    #[error("{0}")]
    Api(String),
    /// Falta una clave, el modelo no existe en el catálogo…
    #[error("{0}")]
    Config(String),
}

impl ProviderError {
    /// ¿Vale la pena reintentar? Nunca si el contexto no cabe o falta la clave.
    pub fn is_retryable(&self) -> bool {
        match self {
            ProviderError::Network(_) => true,
            ProviderError::Http { status, .. } => {
                matches!(status, 408 | 409 | 425 | 429) || *status >= 500
            }
            ProviderError::Api(message) => {
                let lower = message.to_lowercase();
                lower.contains("overloaded") || lower.contains("rate limit")
            }
            ProviderError::Decode(_) | ProviderError::Config(_) => false,
        }
    }

    /// ¿El proveedor rechazó la petición porque la conversación no cabe en
    /// el contexto del modelo? Se arregla compactando, no reintentando igual.
    pub fn is_context_overflow(&self) -> bool {
        let message = match self {
            ProviderError::Http { status: 400 | 413 | 422, message, .. }
            | ProviderError::Api(message) => message,
            _ => return false,
        };
        let lower = message.to_lowercase();
        [
            "prompt is too long",
            "context length",
            "context_length_exceeded",
            "context window",
            "maximum context",
            "too many tokens",
            "input token count",
            "exceeds the maximum number of tokens",
            "reduce the length",
            "request too large",
        ]
        .iter()
        .any(|needle| lower.contains(needle))
    }

    pub fn retry_after(&self) -> Option<Duration> {
        match self {
            ProviderError::Http { retry_after, .. } => *retry_after,
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solo_lo_pasajero_se_reintenta() {
        let http = |status| ProviderError::Http {
            provider: "x".into(),
            status,
            message: String::new(),
            retry_after: None,
        };
        assert!(http(429).is_retryable());
        assert!(http(503).is_retryable());
        assert!(!http(400).is_retryable());
        assert!(!http(401).is_retryable());
        assert!(ProviderError::Network("x".into()).is_retryable());
        assert!(ProviderError::Api("Overloaded".into()).is_retryable());
        assert!(!ProviderError::Config("sin clave".into()).is_retryable());
    }

    #[test]
    fn reconoce_que_el_contexto_no_cabe() {
        let http = |status, message: &str| ProviderError::Http {
            provider: "x".into(),
            status,
            message: message.into(),
            retry_after: None,
        };
        // Anthropic, OpenAI y Google, con sus palabras.
        assert!(
            http(400, "prompt is too long: 210000 tokens > 200000 maximum").is_context_overflow()
        );
        assert!(
            http(400, "This model's maximum context length is 128000 tokens.")
                .is_context_overflow()
        );
        assert!(
            http(
                400,
                "The input token count (1200000) exceeds the maximum number of tokens allowed"
            )
            .is_context_overflow()
        );
        assert!(!http(400, "invalid tool schema").is_context_overflow());
        assert!(!http(401, "prompt is too long").is_context_overflow());
        assert!(!http(400, "prompt is too long").is_retryable());
    }
}
