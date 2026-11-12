//! Un modelo con tu cuenta de May-O: cada llamada va a `POST
//! /api/models/stream` de May-O Server, que la hace con la clave guardada en
//! tu cuenta (y tu límite de gasto) y devuelve las partes del stream, una por
//! línea (NDJSON).
//!
//! El formato es el del AI SDK (`LanguageModelV4CallOptions` de ida y
//! `LanguageModelV4StreamPart` de vuelta), pasado por `toWire` del server
//! (`apps/server/src/libs/ai/wire.ts`): bytes, URLs y errores van marcados
//! (`{ "$bytes": … }`, `{ "$error": … }`). `encode` y [`RemoteDecoder`] son
//! puros, como los demás adaptadores.

use async_trait::async_trait;
use mayo_protocol::{Message, ModelEvent, Part, Role, StopReason, Usage};
use serde_json::{Value, json};

use crate::account::SharedAccount;
use crate::error::ProviderError;
use crate::http;
use crate::sse::{Decoded, Decoder, SseEvent};
use crate::{EventStream, ModelRequest, Provider};

/// Los modelos de un proveedor (`source`) a través de la cuenta.
#[derive(Debug)]
pub struct Remote {
    source: String,
    account: SharedAccount,
}

impl Remote {
    pub fn new(source: impl Into<String>, account: SharedAccount) -> Self {
        Self { source: source.into(), account }
    }
}

#[async_trait]
impl Provider for Remote {
    fn id(&self) -> &str {
        &self.source
    }

    async fn stream(&self, request: ModelRequest) -> Result<EventStream, ProviderError> {
        let body = json!({
            "model": format!("{}:{}", self.source, request.model),
            "options": encode(&request),
        });
        let response =
            self.account.request(reqwest::Method::POST, "/models/stream", Some(&body)).await?;
        Ok(http::line_stream(response, RemoteDecoder::default()))
    }

    async fn list_models(&self) -> Result<Vec<String>, ProviderError> {
        let prefix = format!("{}:", self.source);
        let mut models: Vec<String> = account_models(&self.account)
            .await?
            .into_iter()
            .filter_map(|id| id.strip_prefix(&prefix).map(str::to_owned))
            .collect();
        models.sort();
        Ok(models)
    }
}

/// Los modelos de la cuenta, "proveedor:modelo" (`GET /api/models`).
pub async fn account_models(account: &SharedAccount) -> Result<Vec<String>, ProviderError> {
    let json = account.get_json("/models").await?;
    Ok(json["models"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|model| model["id"].as_str().map(str::to_owned))
        .collect())
}

/// La petición como `LanguageModelV4CallOptions` (sin la señal de abortar:
/// soltar el stream corta la conexión y el server corta el modelo).
pub fn encode(request: &ModelRequest) -> Value {
    let mut prompt = Vec::new();
    if let Some(system) = request.system.as_deref().filter(|system| !system.is_empty()) {
        prompt.push(json!({ "role": "system", "content": system }));
    }
    for message in &request.messages {
        encode_message(message, &mut prompt);
    }
    let mut options = json!({ "prompt": prompt });
    if let Some(max) = request.max_output_tokens {
        options["maxOutputTokens"] = json!(max);
    }
    if !request.tools.is_empty() {
        options["tools"] = request
            .tools
            .iter()
            .map(|tool| {
                json!({
                    "type": "function",
                    "name": tool.name,
                    "description": tool.description,
                    "inputSchema": tool.input_schema,
                })
            })
            .collect();
    }
    options
}

fn encode_message(message: &Message, out: &mut Vec<Value>) {
    match message.role {
        Role::Assistant => {
            let content: Vec<Value> = message
                .parts
                .iter()
                .filter_map(|part| match part {
                    Part::Text { text } if !text.is_empty() => {
                        Some(json!({ "type": "text", "text": text }))
                    }
                    Part::ToolCall { id, name, input, signature } => {
                        let mut call = json!({
                            "type": "tool-call",
                            "toolCallId": id,
                            "toolName": name,
                            "input": input,
                        });
                        // Gemini exige de vuelta la firma de cada llamada.
                        if let Some(signature) = signature {
                            call["providerOptions"] =
                                json!({ "google": { "thoughtSignature": signature } });
                        }
                        Some(call)
                    }
                    // El razonamiento no viaja de vuelta (como en Chat Completions).
                    _ => None,
                })
                .collect();
            if !content.is_empty() {
                out.push(json!({ "role": "assistant", "content": content }));
            }
        }
        Role::User => {
            let results: Vec<Value> = message
                .parts
                .iter()
                .filter_map(|part| match part {
                    Part::ToolResult { call_id, name, output, is_error, .. } => Some(json!({
                        "type": "tool-result",
                        "toolCallId": call_id,
                        "toolName": name,
                        "output": tool_output(output, *is_error),
                    })),
                    _ => None,
                })
                .collect();
            if !results.is_empty() {
                out.push(json!({ "role": "tool", "content": results }));
            }
            let content: Vec<Value> = message
                .parts
                .iter()
                .filter_map(|part| match part {
                    Part::Text { text } | Part::Notice { text } if !text.is_empty() => {
                        Some(json!({ "type": "text", "text": text }))
                    }
                    Part::Image { media_type, data } => Some(json!({
                        "type": "file",
                        "mediaType": media_type,
                        "data": { "type": "data", "data": data },
                    })),
                    _ => None,
                })
                .collect();
            if !content.is_empty() {
                out.push(json!({ "role": "user", "content": content }));
            }
        }
    }
}

fn tool_output(output: &Value, is_error: bool) -> Value {
    match (output, is_error) {
        (Value::String(text), true) => json!({ "type": "error-text", "value": text }),
        (value, true) => json!({ "type": "error-json", "value": value }),
        (Value::String(text), false) => json!({ "type": "text", "value": text }),
        (value, false) => json!({ "type": "json", "value": value }),
    }
}

/// Las partes del stream del AI SDK → `ModelEvent`. Cada línea llega como un
/// [`SseEvent`] con la línea en `data`.
#[derive(Debug, Default)]
pub struct RemoteDecoder {
    finished: bool,
    got_anything: bool,
}

impl Decoder for RemoteDecoder {
    fn on_event(&mut self, event: &SseEvent) -> Decoded {
        let line = event.data.trim();
        if line.is_empty() || self.finished {
            return Vec::new();
        }
        let Ok(part) = serde_json::from_str::<Value>(line) else {
            return vec![Err(ProviderError::Decode(line.chars().take(200).collect()))];
        };
        self.got_anything = true;
        let text = |key: &str| part[key].as_str().unwrap_or_default().to_owned();
        match part["type"].as_str().unwrap_or_default() {
            "text-delta" if !text("delta").is_empty() => {
                vec![Ok(ModelEvent::TextDelta { text: text("delta") })]
            }
            "reasoning-delta" if !text("delta").is_empty() => {
                vec![Ok(ModelEvent::ReasoningDelta { text: text("delta") })]
            }
            "tool-input-start" => {
                vec![Ok(ModelEvent::ToolCallStart { id: text("id"), name: text("toolName") })]
            }
            "tool-input-delta" if !text("delta").is_empty() => {
                vec![Ok(ModelEvent::ToolCallDelta { id: text("id"), json: text("delta") })]
            }
            "tool-call" => {
                let id = text("toolCallId");
                let mut out = Vec::new();
                if let Some(signature) =
                    part["providerMetadata"]["google"]["thoughtSignature"].as_str()
                {
                    out.push(Ok(ModelEvent::ToolCallSignature {
                        id: id.clone(),
                        signature: signature.to_owned(),
                    }));
                }
                // `input` es el JSON como texto; algunos proveedores lo mandan ya parseado.
                let input = match &part["input"] {
                    Value::String(raw) => crate::tool_input(raw),
                    Value::Object(_) => part["input"].clone(),
                    _ => json!({}),
                };
                out.push(Ok(ModelEvent::ToolCall { id, name: text("toolName"), input }));
                out
            }
            "finish" => {
                self.finished = true;
                vec![
                    Ok(ModelEvent::Usage { usage: usage(&part["usage"]) }),
                    Ok(ModelEvent::Finish { reason: finish_reason(&part["finishReason"]) }),
                ]
            }
            "error" => {
                self.finished = true;
                vec![Err(ProviderError::Api(error_text(&part["error"])))]
            }
            _ => Vec::new(),
        }
    }

    fn finish(&mut self) -> Decoded {
        if self.finished {
            return Vec::new();
        }
        self.finished = true;
        vec![Err(ProviderError::Network(
            if self.got_anything {
                "la respuesta se cortó a medias"
            } else {
                "May-O Server cerró la conexión sin responder"
            }
            .into(),
        ))]
    }
}

/// `{ unified, raw }` (v4) o el texto suelto (versiones anteriores).
fn finish_reason(value: &Value) -> StopReason {
    let unified = value["unified"].as_str().or(value.as_str()).unwrap_or("other");
    match unified {
        "stop" => StopReason::End,
        "tool-calls" => StopReason::ToolUse,
        "length" => StopReason::MaxTokens,
        "content-filter" => StopReason::Refusal,
        other => StopReason::Other(value["raw"].as_str().unwrap_or(other).to_owned()),
    }
}

fn usage(value: &Value) -> Usage {
    let number = |path: &[&str]| {
        path.iter().try_fold(value, |node, key| node.get(key)).and_then(Value::as_u64)
    };
    // v4: `{ inputTokens: { total, noCache, cacheRead, cacheWrite }, outputTokens: { total, reasoning } }`;
    // antes eran números sueltos.
    let input_total = number(&["inputTokens", "total"]).or_else(|| number(&["inputTokens"]));
    let cache_read = number(&["inputTokens", "cacheRead"]).unwrap_or(0);
    let cache_write = number(&["inputTokens", "cacheWrite"]).unwrap_or(0);
    let input = number(&["inputTokens", "noCache"]).unwrap_or_else(|| {
        input_total.unwrap_or(0).saturating_sub(cache_read).saturating_sub(cache_write)
    });
    Usage {
        input_tokens: input,
        output_tokens: number(&["outputTokens", "total"])
            .or_else(|| number(&["outputTokens"]))
            .unwrap_or(0),
        cache_read_tokens: cache_read,
        cache_write_tokens: cache_write,
        reasoning_tokens: number(&["outputTokens", "reasoning"]).unwrap_or(0),
    }
}

/// `{ "$error": "…" }` (toWire), `{ message }` o un texto.
fn error_text(value: &Value) -> String {
    value["$error"]
        .as_str()
        .or_else(|| value["message"].as_str())
        .or_else(|| value.as_str())
        .map_or_else(|| "Falló el modelo.".to_owned(), str::to_owned)
}

#[cfg(test)]
mod tests {
    use super::*;
    use mayo_protocol::ToolSpec;

    fn decode(lines: &[&str]) -> Decoded {
        let mut decoder = RemoteDecoder::default();
        let mut out = Vec::new();
        for line in lines {
            out.extend(decoder.on_event(&SseEvent { event: None, data: (*line).to_owned() }));
        }
        out.extend(decoder.finish());
        out
    }

    fn ok(lines: &[&str]) -> Vec<ModelEvent> {
        decode(lines).into_iter().collect::<Result<_, _>>().expect("sin errores")
    }

    #[test]
    fn texto_razonamiento_y_uso() {
        let events = ok(&[
            r#"{"type":"stream-start","warnings":[]}"#,
            r#"{"type":"response-metadata","id":"r1","timestamp":{"$date":"2026-11-11T00:00:00Z"}}"#,
            r#"{"type":"reasoning-start","id":"0"}"#,
            r#"{"type":"reasoning-delta","id":"0","delta":"mm"}"#,
            r#"{"type":"text-start","id":"1"}"#,
            r#"{"type":"text-delta","id":"1","delta":"Ho"}"#,
            r#"{"type":"text-delta","id":"1","delta":"la"}"#,
            r#"{"type":"text-end","id":"1"}"#,
            r#"{"type":"finish","finishReason":{"unified":"stop","raw":"end_turn"},"usage":{"inputTokens":{"total":30,"noCache":20,"cacheRead":10,"cacheWrite":0},"outputTokens":{"total":5,"text":3,"reasoning":2}}}"#,
        ]);
        assert_eq!(
            events,
            vec![
                ModelEvent::ReasoningDelta { text: "mm".into() },
                ModelEvent::TextDelta { text: "Ho".into() },
                ModelEvent::TextDelta { text: "la".into() },
                ModelEvent::Usage {
                    usage: Usage {
                        input_tokens: 20,
                        output_tokens: 5,
                        cache_read_tokens: 10,
                        cache_write_tokens: 0,
                        reasoning_tokens: 2,
                    },
                },
                ModelEvent::Finish { reason: StopReason::End },
            ]
        );
    }

    #[test]
    fn llamadas_con_su_firma() {
        let events = ok(&[
            r#"{"type":"tool-input-start","id":"a","toolName":"fs_read"}"#,
            r#"{"type":"tool-input-delta","id":"a","delta":"{\"path\":"}"#,
            r#"{"type":"tool-input-delta","id":"a","delta":"\"x\"}"}"#,
            r#"{"type":"tool-input-end","id":"a"}"#,
            r#"{"type":"tool-call","toolCallId":"a","toolName":"fs_read","input":"{\"path\":\"x\"}","providerMetadata":{"google":{"thoughtSignature":"sig"}}}"#,
            r#"{"type":"finish","finishReason":"tool-calls","usage":{"inputTokens":7,"outputTokens":3}}"#,
        ]);
        assert_eq!(
            events,
            vec![
                ModelEvent::ToolCallStart { id: "a".into(), name: "fs_read".into() },
                ModelEvent::ToolCallDelta { id: "a".into(), json: "{\"path\":".into() },
                ModelEvent::ToolCallDelta { id: "a".into(), json: "\"x\"}".into() },
                ModelEvent::ToolCallSignature { id: "a".into(), signature: "sig".into() },
                ModelEvent::ToolCall {
                    id: "a".into(),
                    name: "fs_read".into(),
                    input: json!({ "path": "x" })
                },
                ModelEvent::Usage {
                    usage: Usage { input_tokens: 7, output_tokens: 3, ..Usage::default() },
                },
                ModelEvent::Finish { reason: StopReason::ToolUse },
            ]
        );
    }

    #[test]
    fn errores_y_cortes() {
        let events = decode(&[r#"{"type":"error","error":{"$error":"Rate limit reached"}}"#]);
        assert_eq!(events, vec![Err(ProviderError::Api("Rate limit reached".into()))]);

        let cut = decode(&[r#"{"type":"text-delta","id":"1","delta":"a"}"#]);
        assert!(cut.last().expect("algo").as_ref().expect_err("corte").is_retryable());
        assert!(decode(&[])[0].as_ref().expect_err("corte").is_retryable());
        assert!(matches!(decode(&["no es json"])[0], Err(ProviderError::Decode(_))));
    }

    #[test]
    fn codifica_la_conversacion_como_el_ai_sdk() {
        let request = ModelRequest {
            model: "claude-x".into(),
            system: Some("Eres mayo.".into()),
            messages: vec![
                Message::user("lee a.rs"),
                Message::assistant(vec![
                    Part::Reasoning { text: "no viaja".into(), signature: None },
                    Part::ToolCall {
                        id: "t1".into(),
                        name: "fs_read".into(),
                        input: json!({ "path": "a.rs" }),
                        signature: Some("sig".into()),
                    },
                ]),
                Message {
                    role: Role::User,
                    parts: vec![
                        Part::ToolResult {
                            call_id: "t1".into(),
                            name: "fs_read".into(),
                            output: json!("fn main() {}"),
                            is_error: false,
                            external: None,
                            sensitive: None,
                        },
                        Part::Text { text: "¿y ahora?".into() },
                        Part::Image { media_type: "image/png".into(), data: "QUJD".into() },
                    ],
                },
            ],
            tools: vec![ToolSpec {
                name: "fs_read".into(),
                description: "Lee".into(),
                input_schema: json!({ "type": "object" }),
            }],
            max_output_tokens: Some(100),
        };
        assert_eq!(
            encode(&request),
            json!({
                "prompt": [
                    { "role": "system", "content": "Eres mayo." },
                    { "role": "user", "content": [{ "type": "text", "text": "lee a.rs" }] },
                    { "role": "assistant", "content": [{
                        "type": "tool-call", "toolCallId": "t1", "toolName": "fs_read",
                        "input": { "path": "a.rs" },
                        "providerOptions": { "google": { "thoughtSignature": "sig" } },
                    }] },
                    { "role": "tool", "content": [{
                        "type": "tool-result", "toolCallId": "t1", "toolName": "fs_read",
                        "output": { "type": "text", "value": "fn main() {}" },
                    }] },
                    { "role": "user", "content": [
                        { "type": "text", "text": "¿y ahora?" },
                        { "type": "file", "mediaType": "image/png",
                          "data": { "type": "data", "data": "QUJD" } },
                    ] },
                ],
                "maxOutputTokens": 100,
                "tools": [{
                    "type": "function", "name": "fs_read", "description": "Lee",
                    "inputSchema": { "type": "object" },
                }],
            })
        );
        assert_eq!(
            tool_output(&json!({ "e": 1 }), true),
            json!({ "type": "error-json", "value": { "e": 1 } })
        );
    }
}
