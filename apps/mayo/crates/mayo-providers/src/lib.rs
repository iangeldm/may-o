//! La capa de proveedores: el motor pide una respuesta con [`ModelRequest`]
//! y recibe [`ModelEvent`]s, sin saber qué API hay detrás.
//!
//! Cada adaptador tiene dos mitades: `encode` (petición → JSON del
//! proveedor) y un [`sse::Decoder`] (eventos SSE → `ModelEvent`). Las dos
//! son funciones puras, probadas sin red.

pub mod anthropic;
pub mod catalog;
pub mod error;
pub mod google;
mod http;
pub mod openai;
pub mod sse;
pub mod testing;

use std::pin::Pin;
use std::sync::Arc;

use async_trait::async_trait;
use futures_util::Stream;
use mayo_protocol::{Message, ModelEvent, ToolSpec};

pub use catalog::{
    PROVIDERS, ProviderInfo, Resolved, context_window, find_provider, parse_model_id, resolve,
};
pub use error::ProviderError;

/// Una llamada al modelo.
#[derive(Debug, Clone, Default)]
pub struct ModelRequest {
    /// El id del modelo dentro del proveedor (sin el prefijo `proveedor:`).
    pub model: String,
    pub system: Option<String>,
    pub messages: Vec<Message>,
    pub tools: Vec<ToolSpec>,
    pub max_output_tokens: Option<u32>,
}

pub type EventStream = Pin<Box<dyn Stream<Item = Result<ModelEvent, ProviderError>> + Send>>;

#[async_trait]
pub trait Provider: Send + Sync + std::fmt::Debug {
    /// El id del catálogo ("anthropic", "ollama"…).
    fn id(&self) -> &str;

    /// Empieza una respuesta. Soltar el stream cancela la petición.
    async fn stream(&self, request: ModelRequest) -> Result<EventStream, ProviderError>;

    /// Los modelos que el proveedor dice tener.
    async fn list_models(&self) -> Result<Vec<String>, ProviderError>;
}

pub type SharedProvider = Arc<dyn Provider>;
