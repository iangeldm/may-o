//! Anthropic Messages API (`POST /v1/messages`, streaming SSE).

use std::collections::HashMap;

use async_trait::async_trait;
use mayo_protocol::{Message, ModelEvent, Part, Role, StopReason, Usage};
use serde_json::{Value, json};

use crate::error::ProviderError;
use crate::http;
use crate::sse::{Decoded, Decoder, SseEvent};
use crate::{EventStream, ModelRequest, Provider};

const VERSION: &str = "2023-06-01";
/// Si nadie fija un tope: cabe en todos los modelos actuales.
const DEFAULT_MAX_TOKENS: u32 = 8192;

pub struct Anthropic {
    base_url: String,
    api_key: String,
}

impl std::fmt::Debug for Anthropic {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        // Sin la clave.
        f.debug_struct("Anthropic").field("base_url", &self.base_url).finish_non_exhaustive()
    }
}

impl Anthropic {
    pub fn new(base_url: impl Into<String>, api_key: impl Into<String>) -> Self {
        Self { base_url: base_url.into().trim_end_matches('/').to_owned(), api_key: api_key.into() }
    }

    fn request(&self, method: reqwest::Method, path: &str) -> reqwest::RequestBuilder {
        http::client()
            .request(method, format!("{}{path}", self.base_url))
            .header("x-api-key", &self.api_key)
            .header("anthropic-version", VERSION)
    }
}

#[async_trait]
impl Provider for Anthropic {
    fn id(&self) -> &str {
        "anthropic"
    }

    async fn stream(&self, request: ModelRequest) -> Result<EventStream, ProviderError> {
        let response = self
            .request(reqwest::Method::POST, "/messages")
            .json(&encode(&request))
            .send()
            .await
            .map_err(http::network)?;
        let response = http::check(self.id(), response).await?;
        Ok(http::sse_stream(response, AnthropicDecoder::default()))
    }

    async fn list_models(&self) -> Result<Vec<String>, ProviderError> {
        let response = self
            .request(reqwest::Method::GET, "/models?limit=1000")
            .send()
            .await
            .map_err(http::network)?;
        let json: Value =
            http::check(self.id(), response).await?.json().await.map_err(http::network)?;
        Ok(json["data"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|model| model["id"].as_str().map(str::to_owned))
            .collect())
    }
}

/// La petición en el formato de Anthropic.
pub fn encode(request: &ModelRequest) -> Value {
    let mut body = json!({
        "model": request.model,
        "max_tokens": request.max_output_tokens.unwrap_or(DEFAULT_MAX_TOKENS),
        "stream": true,
        "messages": request.messages.iter().filter_map(encode_message).collect::<Vec<_>>(),
    });
    if let Some(system) = request.system.as_deref().filter(|system| !system.is_empty()) {
        body["system"] = json!(system);
    }
    if !request.tools.is_empty() {
        body["tools"] = request
            .tools
            .iter()
            .map(|tool| {
                json!({
                    "name": tool.name,
                    "description": tool.description,
                    "input_schema": tool.input_schema,
                })
            })
            .collect();
    }
    body
}

fn encode_message(message: &Message) -> Option<Value> {
    let content: Vec<Value> = message.parts.iter().filter_map(encode_part).collect();
    if content.is_empty() {
        return None;
    }
    let role = match message.role {
        Role::User => "user",
        Role::Assistant => "assistant",
    };
    Some(json!({ "role": role, "content": content }))
}

fn encode_part(part: &Part) -> Option<Value> {
    match part {
        // La API rechaza bloques de texto vacíos.
        Part::Text { text } if text.is_empty() => None,
        Part::Notice { text } if text.is_empty() => None,
        Part::Text { text } | Part::Notice { text } => {
            Some(json!({ "type": "text", "text": text }))
        }
        // Sin firma no se puede devolver el razonamiento: se omite.
        Part::Reasoning { text, signature: Some(signature) } => {
            Some(json!({ "type": "thinking", "thinking": text, "signature": signature }))
        }
        Part::Reasoning { signature: None, .. } => None,
        Part::ToolCall { id, name, input, .. } => {
            Some(json!({ "type": "tool_use", "id": id, "name": name, "input": input }))
        }
        Part::ToolResult { call_id, output, is_error, .. } => Some(json!({
            "type": "tool_result",
            "tool_use_id": call_id,
            "content": output_text(output),
            "is_error": is_error,
        })),
        Part::Image { media_type, data } => Some(json!({
            "type": "image",
            "source": { "type": "base64", "media_type": media_type, "data": data },
        })),
    }
}

/// El resultado de una herramienta como texto para el modelo.
pub(crate) fn output_text(output: &Value) -> String {
    match output {
        Value::String(text) => text.clone(),
        other => other.to_string(),
    }
}

#[derive(Debug)]
enum Block {
    Text,
    Thinking,
    Tool { id: String, name: String, json: String },
    Other,
}

#[derive(Debug, Default)]
pub struct AnthropicDecoder {
    blocks: HashMap<u64, Block>,
    usage: Usage,
    reason: Option<StopReason>,
    finished: bool,
}

impl Decoder for AnthropicDecoder {
    fn on_event(&mut self, event: &SseEvent) -> Decoded {
        let Ok(json) = serde_json::from_str::<Value>(&event.data) else {
            return vec![Err(ProviderError::Decode(event.data.chars().take(200).collect()))];
        };
        let index = json["index"].as_u64().unwrap_or(0);
        let mut out = Vec::new();
        match json["type"].as_str().unwrap_or_default() {
            "message_start" => {
                let usage = &json["message"]["usage"];
                self.usage.input_tokens = usage["input_tokens"].as_u64().unwrap_or(0);
                self.usage.cache_read_tokens =
                    usage["cache_read_input_tokens"].as_u64().unwrap_or(0);
                self.usage.cache_write_tokens =
                    usage["cache_creation_input_tokens"].as_u64().unwrap_or(0);
            }
            "content_block_start" => {
                let block = &json["content_block"];
                let kind = match block["type"].as_str().unwrap_or_default() {
                    "text" => Block::Text,
                    "thinking" => Block::Thinking,
                    "tool_use" => {
                        let id = block["id"].as_str().unwrap_or_default().to_owned();
                        let name = block["name"].as_str().unwrap_or_default().to_owned();
                        out.push(Ok(ModelEvent::ToolCallStart {
                            id: id.clone(),
                            name: name.clone(),
                        }));
                        Block::Tool { id, name, json: String::new() }
                    }
                    _ => Block::Other,
                };
                self.blocks.insert(index, kind);
            }
            "content_block_delta" => {
                let delta = &json["delta"];
                let text = |key: &str| delta[key].as_str().unwrap_or_default().to_owned();
                match delta["type"].as_str().unwrap_or_default() {
                    "text_delta" => out.push(Ok(ModelEvent::TextDelta { text: text("text") })),
                    "thinking_delta" => {
                        out.push(Ok(ModelEvent::ReasoningDelta { text: text("thinking") }));
                    }
                    "signature_delta" => out
                        .push(Ok(ModelEvent::ReasoningSignature { signature: text("signature") })),
                    "input_json_delta" => {
                        if let Some(Block::Tool { id, json, .. }) = self.blocks.get_mut(&index) {
                            let piece = text("partial_json");
                            json.push_str(&piece);
                            out.push(Ok(ModelEvent::ToolCallDelta { id: id.clone(), json: piece }));
                        }
                    }
                    _ => {}
                }
            }
            "content_block_stop" => {
                if let Some(Block::Tool { id, name, json }) = self.blocks.remove(&index) {
                    // Una entrada cortada (tope de tokens) no tumba la
                    // respuesta: el motor se lo dice al modelo.
                    let input = crate::tool_input(&json);
                    out.push(Ok(ModelEvent::ToolCall { id, name, input }));
                }
            }
            "message_delta" => {
                if let Some(output) = json["usage"]["output_tokens"].as_u64() {
                    self.usage.output_tokens = output;
                }
                if let Some(reason) = json["delta"]["stop_reason"].as_str() {
                    self.reason = Some(match reason {
                        "end_turn" | "stop_sequence" => StopReason::End,
                        "tool_use" => StopReason::ToolUse,
                        "max_tokens" => StopReason::MaxTokens,
                        "refusal" => StopReason::Refusal,
                        other => StopReason::Other(other.to_owned()),
                    });
                }
            }
            "message_stop" => out.extend(self.finish()),
            "error" => {
                let message = json["error"]["message"].as_str().unwrap_or("error del proveedor");
                out.push(Err(ProviderError::Api(message.to_owned())));
            }
            _ => {}
        }
        out
    }

    fn finish(&mut self) -> Decoded {
        if self.finished {
            return Vec::new();
        }
        self.finished = true;
        match self.reason.take() {
            Some(reason) => {
                vec![Ok(ModelEvent::Usage { usage: self.usage }), Ok(ModelEvent::Finish { reason })]
            }
            // La conexión se cortó antes de `message_delta`.
            None => vec![Err(ProviderError::Network("la respuesta se cortó a medias".into()))],
        }
    }
}

#[cfg(test)]
mod tests {
    use mayo_protocol::ToolSpec;

    use super::*;
    use crate::sse::decode_all;

    const TEXT_AND_TOOL: &str = r#"event: message_start
data: {"type":"message_start","message":{"id":"msg_1","usage":{"input_tokens":25,"cache_read_input_tokens":100,"cache_creation_input_tokens":7,"output_tokens":1}}}

event: content_block_start
data: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"Veo "}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"firma=="}}

event: content_block_stop
data: {"type":"content_block_stop","index":0}

event: content_block_start
data: {"type":"content_block_start","index":1,"content_block":{"type":"text","text":""}}

event: ping
data: {"type":"ping"}

event: content_block_delta
data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"Leo el archivo."}}

event: content_block_stop
data: {"type":"content_block_stop","index":1}

event: content_block_start
data: {"type":"content_block_start","index":2,"content_block":{"type":"tool_use","id":"toolu_1","name":"fs_read","input":{}}}

event: content_block_delta
data: {"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"{\"path\":"}}

event: content_block_delta
data: {"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"\"a.rs\"}"}}

event: content_block_stop
data: {"type":"content_block_stop","index":2}

event: message_delta
data: {"type":"message_delta","delta":{"stop_reason":"tool_use"},"usage":{"output_tokens":42}}

event: message_stop
data: {"type":"message_stop"}

"#;

    #[test]
    fn decodifica_razonamiento_texto_y_herramienta() {
        let events: Vec<ModelEvent> = decode_all(&mut AnthropicDecoder::default(), TEXT_AND_TOOL)
            .into_iter()
            .collect::<Result<_, _>>()
            .expect("sin errores");
        assert_eq!(
            events,
            vec![
                ModelEvent::ReasoningDelta { text: "Veo ".into() },
                ModelEvent::ReasoningSignature { signature: "firma==".into() },
                ModelEvent::TextDelta { text: "Leo el archivo.".into() },
                ModelEvent::ToolCallStart { id: "toolu_1".into(), name: "fs_read".into() },
                ModelEvent::ToolCallDelta { id: "toolu_1".into(), json: "{\"path\":".into() },
                ModelEvent::ToolCallDelta { id: "toolu_1".into(), json: "\"a.rs\"}".into() },
                ModelEvent::ToolCall {
                    id: "toolu_1".into(),
                    name: "fs_read".into(),
                    input: json!({ "path": "a.rs" }),
                },
                ModelEvent::Usage {
                    usage: Usage {
                        input_tokens: 25,
                        output_tokens: 42,
                        cache_read_tokens: 100,
                        cache_write_tokens: 7,
                        reasoning_tokens: 0,
                    },
                },
                ModelEvent::Finish { reason: StopReason::ToolUse },
            ]
        );
    }

    #[test]
    fn un_error_dentro_del_stream_llega_como_error() {
        let text = "event: error\ndata: {\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\",\"message\":\"Overloaded\"}}\n\n";
        let events = decode_all(&mut AnthropicDecoder::default(), text);
        assert_eq!(events[0], Err(ProviderError::Api("Overloaded".into())));
        assert!(events[0].as_ref().expect_err("error").is_retryable());
    }

    #[test]
    fn una_llamada_cortada_por_el_tope_de_tokens_llega_como_texto() {
        let text = concat!(
            "data: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":9}}}\n\n",
            "data: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"tool_use\",\"id\":\"t1\",\"name\":\"fs_write\",\"input\":{}}}\n\n",
            "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"input_json_delta\",\"partial_json\":\"{\\\"path\\\":\\\"a.rs\\\",\\\"content\\\":\\\"fn ma\"}}\n\n",
            "data: {\"type\":\"content_block_stop\",\"index\":0}\n\n",
            "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"max_tokens\"},\"usage\":{\"output_tokens\":8192}}\n\n",
            "data: {\"type\":\"message_stop\"}\n\n",
        );
        let events: Vec<ModelEvent> = decode_all(&mut AnthropicDecoder::default(), text)
            .into_iter()
            .collect::<Result<_, _>>()
            .expect("un corte por tokens no es un error del proveedor");
        assert_eq!(
            events[2],
            ModelEvent::ToolCall {
                id: "t1".into(),
                name: "fs_write".into(),
                input: json!("{\"path\":\"a.rs\",\"content\":\"fn ma"),
            }
        );
        assert_eq!(events.last(), Some(&ModelEvent::Finish { reason: StopReason::MaxTokens }));
    }

    #[test]
    fn un_corte_a_medias_es_un_error_reintentable() {
        let text = "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"ho\"}}\n\n";
        let events = decode_all(&mut AnthropicDecoder::default(), text);
        assert_eq!(events.len(), 2);
        assert!(events[1].as_ref().expect_err("corte").is_retryable());
    }

    #[test]
    fn codifica_la_conversacion() {
        let request = ModelRequest {
            model: "claude-x".into(),
            system: Some("Eres mayo.".into()),
            messages: vec![
                Message::user("lee a.rs"),
                Message::assistant(vec![
                    Part::Reasoning { text: "sin firma".into(), signature: None },
                    Part::Reasoning { text: "con firma".into(), signature: Some("f".into()) },
                    Part::Text { text: String::new() },
                    Part::ToolCall {
                        id: "t1".into(),
                        name: "fs_read".into(),
                        input: json!({ "path": "a.rs" }),
                        signature: None,
                    },
                ]),
                Message {
                    role: Role::User,
                    parts: vec![Part::ToolResult {
                        call_id: "t1".into(),
                        name: "fs_read".into(),
                        output: json!({ "lines": 3 }),
                        is_error: false,
                        external: None,
                        sensitive: None,
                    }],
                },
                Message::assistant(vec![]),
            ],
            tools: vec![ToolSpec {
                name: "fs_read".into(),
                description: "Lee un archivo".into(),
                input_schema: json!({ "type": "object" }),
            }],
            max_output_tokens: None,
        };
        assert_eq!(
            encode(&request),
            json!({
                "model": "claude-x",
                "max_tokens": 8192,
                "stream": true,
                "system": "Eres mayo.",
                "messages": [
                    { "role": "user", "content": [{ "type": "text", "text": "lee a.rs" }] },
                    { "role": "assistant", "content": [
                        { "type": "thinking", "thinking": "con firma", "signature": "f" },
                        { "type": "tool_use", "id": "t1", "name": "fs_read", "input": { "path": "a.rs" } },
                    ] },
                    { "role": "user", "content": [{
                        "type": "tool_result", "tool_use_id": "t1",
                        "content": "{\"lines\":3}", "is_error": false,
                    }] },
                ],
                "tools": [{
                    "name": "fs_read", "description": "Lee un archivo",
                    "input_schema": { "type": "object" },
                }],
            })
        );
    }
}
