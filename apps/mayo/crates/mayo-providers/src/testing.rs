//! Un proveedor guionizado: responde lo que el test le dicta, sin red ni
//! gasto. Cada llamada a `stream` consume el siguiente guion.

use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::Duration;

use async_trait::async_trait;
use mayo_protocol::{ModelEvent, StopReason, Usage};
use serde_json::Value;

use crate::error::ProviderError;
use crate::{EventStream, ModelRequest, Provider};

/// Lo que pasa en una llamada.
#[derive(Debug, Clone)]
pub enum Script {
    /// `stream` falla antes de empezar.
    Fail(ProviderError),
    /// Los eventos, con una pausa entre cada uno.
    Events { events: Vec<Result<ModelEvent, ProviderError>>, delay: Duration },
}

impl Script {
    /// Una respuesta de texto en trozos, con su uso y su final.
    pub fn text(chunks: &[&str]) -> Self {
        let mut events: Vec<_> = chunks
            .iter()
            .map(|chunk| Ok(ModelEvent::TextDelta { text: (*chunk).to_owned() }))
            .collect();
        events.push(Ok(ModelEvent::Usage {
            usage: Usage { input_tokens: 10, output_tokens: 5, ..Usage::default() },
        }));
        events.push(Ok(ModelEvent::Finish { reason: StopReason::End }));
        Script::Events { events, delay: Duration::ZERO }
    }

    /// Una respuesta que pide herramientas: `(id, nombre, entrada)`.
    pub fn tool_calls(calls: &[(&str, &str, Value)]) -> Self {
        let mut events = Vec::new();
        for (id, name, input) in calls {
            let (id, name) = ((*id).to_owned(), (*name).to_owned());
            events.push(Ok(ModelEvent::ToolCallStart { id: id.clone(), name: name.clone() }));
            events.push(Ok(ModelEvent::ToolCall { id, name, input: input.clone() }));
        }
        events.push(Ok(ModelEvent::Usage {
            usage: Usage { input_tokens: 10, output_tokens: 5, ..Usage::default() },
        }));
        events.push(Ok(ModelEvent::Finish { reason: StopReason::ToolUse }));
        Script::Events { events, delay: Duration::ZERO }
    }

    pub fn events(events: Vec<Result<ModelEvent, ProviderError>>) -> Self {
        Script::Events { events, delay: Duration::ZERO }
    }

    pub fn slow(mut self, pause: Duration) -> Self {
        if let Script::Events { delay, .. } = &mut self {
            *delay = pause;
        }
        self
    }
}

#[derive(Debug, Default)]
pub struct ScriptedProvider {
    scripts: Mutex<VecDeque<Script>>,
    requests: Mutex<Vec<ModelRequest>>,
}

impl ScriptedProvider {
    pub fn new(scripts: impl IntoIterator<Item = Script>) -> Self {
        Self {
            scripts: Mutex::new(scripts.into_iter().collect()),
            requests: Mutex::new(Vec::new()),
        }
    }

    /// Agrega una respuesta al final del guion (para lo que depende de algo
    /// que solo se sabe al correr, como la ruta de un spill).
    pub fn push(&self, script: Script) {
        self.scripts.lock().unwrap_or_else(std::sync::PoisonError::into_inner).push_back(script);
    }

    /// Lo que el motor le pidió, en orden.
    pub fn requests(&self) -> Vec<ModelRequest> {
        self.requests.lock().unwrap_or_else(std::sync::PoisonError::into_inner).clone()
    }
}

#[async_trait]
impl Provider for ScriptedProvider {
    fn id(&self) -> &str {
        "guion"
    }

    async fn stream(&self, request: ModelRequest) -> Result<EventStream, ProviderError> {
        self.requests.lock().unwrap_or_else(std::sync::PoisonError::into_inner).push(request);
        let script = self
            .scripts
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .pop_front()
            .ok_or_else(|| ProviderError::Config("el guion se quedó sin respuestas".into()))?;
        match script {
            Script::Fail(error) => Err(error),
            Script::Events { events, delay } => Ok(Box::pin(futures_util::stream::unfold(
                events.into_iter(),
                move |mut events| async move {
                    let item = events.next()?;
                    if !delay.is_zero() {
                        tokio::time::sleep(delay).await;
                    }
                    Some((item, events))
                },
            ))),
        }
    }

    async fn list_models(&self) -> Result<Vec<String>, ProviderError> {
        Ok(vec!["guion".to_owned()])
    }
}
