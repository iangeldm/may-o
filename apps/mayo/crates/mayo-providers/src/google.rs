//! Google Gemini (`models/<id>:streamGenerateContent?alt=sse`).
//!
//! Las llamadas a herramientas son `functionCall` / `functionResponse`. Los
//! modelos que razonan firman la llamada (`thoughtSignature`) y exigen la
//! firma de vuelta en la misma parte: se guarda en `Part::ToolCall`. Gemini
//! no siempre da id a las llamadas: se numeran aquí y el motor las hace
//! únicas dentro de la conversación.

use async_trait::async_trait;
use mayo_protocol::{Message, ModelEvent, Part, Role, StopReason, Usage};
use serde_json::{Value, json};

use crate::error::ProviderError;
use crate::http;
use crate::sse::{Decoded, Decoder, SseEvent};
use crate::{EventStream, ModelRequest, Provider};

pub struct Google {
    base_url: String,
    api_key: String,
}

impl std::fmt::Debug for Google {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Google").field("base_url", &self.base_url).finish_non_exhaustive()
    }
}

impl Google {
    pub fn new(base_url: impl Into<String>, api_key: impl Into<String>) -> Self {
        Self { base_url: base_url.into().trim_end_matches('/').to_owned(), api_key: api_key.into() }
    }

    /// La clave va en una cabecera, nunca en la URL (acabaría en registros).
    fn request(&self, method: reqwest::Method, path: &str) -> reqwest::RequestBuilder {
        http::client()
            .request(method, format!("{}{path}", self.base_url))
            .header("x-goog-api-key", &self.api_key)
    }
}

#[async_trait]
impl Provider for Google {
    fn id(&self) -> &str {
        "google"
    }

    async fn stream(&self, request: ModelRequest) -> Result<EventStream, ProviderError> {
        let path = format!("/models/{}:streamGenerateContent?alt=sse", request.model);
        let response = self
            .request(reqwest::Method::POST, &path)
            .json(&encode(&request))
            .send()
            .await
            .map_err(http::network)?;
        let response = http::check(self.id(), response).await?;
        Ok(http::sse_stream(response, GoogleDecoder::default()))
    }

    async fn list_models(&self) -> Result<Vec<String>, ProviderError> {
        let response = self
            .request(reqwest::Method::GET, "/models?pageSize=1000")
            .send()
            .await
            .map_err(http::network)?;
        let json: Value =
            http::check(self.id(), response).await?.json().await.map_err(http::network)?;
        Ok(json["models"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|model| {
                model["supportedGenerationMethods"]
                    .as_array()
                    .is_some_and(|methods| methods.iter().any(|m| m == "generateContent"))
            })
            .filter_map(|model| model["name"].as_str())
            .map(|name| name.trim_start_matches("models/").to_owned())
            .collect())
    }
}

pub fn encode(request: &ModelRequest) -> Value {
    let mut body = json!({
        "contents": request.messages.iter().filter_map(encode_message).collect::<Vec<_>>(),
    });
    if let Some(system) = request.system.as_deref().filter(|system| !system.is_empty()) {
        body["systemInstruction"] = json!({ "parts": [{ "text": system }] });
    }
    if let Some(max) = request.max_output_tokens {
        body["generationConfig"] = json!({ "maxOutputTokens": max });
    }
    if !request.tools.is_empty() {
        let declarations: Vec<Value> = request
            .tools
            .iter()
            .map(|tool| {
                json!({
                    "name": tool.name,
                    "description": tool.description,
                    "parametersJsonSchema": tool.input_schema,
                })
            })
            .collect();
        body["tools"] = json!([{ "functionDeclarations": declarations }]);
    }
    body
}

fn encode_message(message: &Message) -> Option<Value> {
    let parts: Vec<Value> = message
        .parts
        .iter()
        .filter_map(|part| match part {
            Part::Text { text } | Part::Notice { text } if !text.is_empty() => {
                Some(json!({ "text": text }))
            }
            Part::ToolCall { name, input, signature, .. } => {
                let mut part = json!({ "functionCall": { "name": name, "args": input } });
                if let Some(signature) = signature {
                    part["thoughtSignature"] = json!(signature);
                }
                Some(part)
            }
            Part::ToolResult { name, output, is_error, .. } => {
                let key = if *is_error { "error" } else { "result" };
                Some(json!({ "functionResponse": { "name": name, "response": { key: output } } }))
            }
            Part::Image { media_type, data } => {
                Some(json!({ "inlineData": { "mimeType": media_type, "data": data } }))
            }
            _ => None,
        })
        .collect();
    if parts.is_empty() {
        return None;
    }
    let role = match message.role {
        Role::User => "user",
        Role::Assistant => "model",
    };
    Some(json!({ "role": role, "parts": parts }))
}

#[derive(Debug, Default)]
pub struct GoogleDecoder {
    calls: u32,
    reason: Option<StopReason>,
    usage: Option<Usage>,
    finished: bool,
}

impl Decoder for GoogleDecoder {
    fn on_event(&mut self, event: &SseEvent) -> Decoded {
        let Ok(json) = serde_json::from_str::<Value>(&event.data) else {
            return vec![Err(ProviderError::Decode(event.data.chars().take(200).collect()))];
        };
        if let Some(error) = json.get("error") {
            let message = error["message"].as_str().unwrap_or("error del proveedor");
            return vec![Err(ProviderError::Api(message.to_owned()))];
        }
        // La petición se bloqueó antes de generar nada: no hay candidatos ni
        // `finishReason`. No es un corte de red (reintentar daría lo mismo).
        if let Some(reason) = json["promptFeedback"]["blockReason"].as_str() {
            self.finished = true;
            return vec![Err(ProviderError::Api(format!(
                "Google bloqueó la petición antes de responder ({reason})."
            )))];
        }
        let mut out = Vec::new();
        let candidate = &json["candidates"][0];
        for part in candidate["content"]["parts"].as_array().into_iter().flatten() {
            if let Some(call) = part.get("functionCall") {
                self.calls += 1;
                let id = match call["id"].as_str().filter(|id| !id.is_empty()) {
                    Some(id) => id.to_owned(),
                    None => format!("call_{}", self.calls),
                };
                let name = call["name"].as_str().unwrap_or_default().to_owned();
                out.push(Ok(ModelEvent::ToolCallStart { id: id.clone(), name: name.clone() }));
                if let Some(signature) = part["thoughtSignature"].as_str() {
                    out.push(Ok(ModelEvent::ToolCallSignature {
                        id: id.clone(),
                        signature: signature.to_owned(),
                    }));
                }
                out.push(Ok(ModelEvent::ToolCall {
                    id,
                    name,
                    input: call.get("args").cloned().unwrap_or_else(|| json!({})),
                }));
            } else if let Some(text) = part["text"].as_str().filter(|text| !text.is_empty()) {
                out.push(Ok(if part["thought"].as_bool().unwrap_or(false) {
                    ModelEvent::ReasoningDelta { text: text.to_owned() }
                } else {
                    ModelEvent::TextDelta { text: text.to_owned() }
                }));
            }
        }
        if let Some(reason) = candidate["finishReason"].as_str() {
            self.reason = Some(match reason {
                "STOP" if self.calls > 0 => StopReason::ToolUse,
                "STOP" => StopReason::End,
                "MAX_TOKENS" => StopReason::MaxTokens,
                "SAFETY" | "RECITATION" | "BLOCKLIST" | "PROHIBITED_CONTENT" | "SPII" => {
                    StopReason::Refusal
                }
                other => StopReason::Other(other.to_owned()),
            });
        }
        if let Some(usage) = json.get("usageMetadata") {
            let prompt = usage["promptTokenCount"].as_u64().unwrap_or(0);
            let cached = usage["cachedContentTokenCount"].as_u64().unwrap_or(0);
            let thoughts = usage["thoughtsTokenCount"].as_u64().unwrap_or(0);
            // Cada trozo trae el acumulado: se emite el último, al cerrar.
            self.usage = Some(Usage {
                input_tokens: prompt.saturating_sub(cached),
                output_tokens: usage["candidatesTokenCount"].as_u64().unwrap_or(0) + thoughts,
                cache_read_tokens: cached,
                cache_write_tokens: 0,
                reasoning_tokens: thoughts,
            });
        }
        out
    }

    fn finish(&mut self) -> Decoded {
        if self.finished {
            return Vec::new();
        }
        self.finished = true;
        let mut out = Vec::new();
        if let Some(usage) = self.usage.take() {
            out.push(Ok(ModelEvent::Usage { usage }));
        }
        out.push(match self.reason.take() {
            Some(reason) => Ok(ModelEvent::Finish { reason }),
            None => Err(ProviderError::Network("la respuesta se cortó a medias".into())),
        });
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sse::decode_all;

    #[test]
    fn texto_pensamiento_y_uso() {
        let text = concat!(
            "data: {\"candidates\":[{\"content\":{\"role\":\"model\",\"parts\":[{\"text\":\"pienso\",\"thought\":true}]}}]}\n\n",
            "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Hola\"}]}}],\"usageMetadata\":{\"promptTokenCount\":9,\"candidatesTokenCount\":1}}\n\n",
            "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\" mundo\"}]},\"finishReason\":\"STOP\"}],",
            "\"usageMetadata\":{\"promptTokenCount\":9,\"cachedContentTokenCount\":4,\"candidatesTokenCount\":3,\"thoughtsTokenCount\":6}}\n\n",
        );
        let events: Vec<ModelEvent> = decode_all(&mut GoogleDecoder::default(), text)
            .into_iter()
            .collect::<Result<_, _>>()
            .expect("sin errores");
        assert_eq!(
            events,
            vec![
                ModelEvent::ReasoningDelta { text: "pienso".into() },
                ModelEvent::TextDelta { text: "Hola".into() },
                ModelEvent::TextDelta { text: " mundo".into() },
                ModelEvent::Usage {
                    usage: Usage {
                        input_tokens: 5,
                        output_tokens: 9,
                        cache_read_tokens: 4,
                        cache_write_tokens: 0,
                        reasoning_tokens: 6,
                    },
                },
                ModelEvent::Finish { reason: StopReason::End },
            ]
        );
    }

    #[test]
    fn una_peticion_bloqueada_se_explica_y_no_se_reintenta() {
        let text = "data: {\"promptFeedback\":{\"blockReason\":\"PROHIBITED_CONTENT\"},\"usageMetadata\":{\"promptTokenCount\":12}}\n\n";
        let events = decode_all(&mut GoogleDecoder::default(), text);
        assert_eq!(events.len(), 1, "{events:?}");
        let error = events[0].as_ref().expect_err("bloqueada");
        assert!(error.to_string().contains("PROHIBITED_CONTENT"), "{error}");
        assert!(!error.is_retryable(), "repetirla daría lo mismo");
    }

    #[test]
    fn una_respuesta_sin_partes_termina_sin_error() {
        // Sin texto ni llamadas, pero cerrada: una respuesta vacía, que el
        // motor reintenta; no un corte de red.
        for reason in ["STOP", "MALFORMED_FUNCTION_CALL"] {
            let text = format!(
                "data: {{\"candidates\":[{{\"content\":{{\"role\":\"model\"}},\"finishReason\":\"{reason}\"}}]}}\n\n"
            );
            let events: Vec<ModelEvent> = decode_all(&mut GoogleDecoder::default(), &text)
                .into_iter()
                .collect::<Result<_, _>>()
                .expect("sin errores");
            assert!(matches!(events.as_slice(), [ModelEvent::Finish { .. }]), "{events:?}");
        }
    }

    #[test]
    fn una_llamada_a_herramienta() {
        let text = "data: {\"candidates\":[{\"content\":{\"parts\":[{\"functionCall\":{\"name\":\"fs_list\",\"args\":{\"path\":\".\"}}}]},\"finishReason\":\"STOP\"}]}\n\n";
        let events: Vec<ModelEvent> = decode_all(&mut GoogleDecoder::default(), text)
            .into_iter()
            .collect::<Result<_, _>>()
            .expect("sin errores");
        assert_eq!(
            events,
            vec![
                ModelEvent::ToolCallStart { id: "call_1".into(), name: "fs_list".into() },
                ModelEvent::ToolCall {
                    id: "call_1".into(),
                    name: "fs_list".into(),
                    input: json!({ "path": "." }),
                },
                ModelEvent::Finish { reason: StopReason::ToolUse },
            ]
        );
    }

    #[test]
    fn la_firma_de_una_llamada_va_y_vuelve() {
        let text = concat!(
            r#"data: {"candidates":[{"content":{"parts":["#,
            r#"{"functionCall":{"name":"fs_read","args":{"path":"a"}},"thoughtSignature":"FIRMA"},"#,
            r#"{"functionCall":{"id":"propio","name":"fs_list","args":{}}}"#,
            r#"]},"finishReason":"STOP"}]}"#,
            "\n\n",
        );
        let events: Vec<ModelEvent> = decode_all(&mut GoogleDecoder::default(), text)
            .into_iter()
            .collect::<Result<_, _>>()
            .expect("sin errores");
        assert_eq!(
            events[1],
            ModelEvent::ToolCallSignature { id: "call_1".into(), signature: "FIRMA".into() }
        );
        assert!(matches!(&events[3], ModelEvent::ToolCallStart { id, .. } if id == "propio"));

        let request = ModelRequest {
            model: "gemini-x".into(),
            messages: vec![
                Message::assistant(vec![Part::ToolCall {
                    id: "call_1".into(),
                    name: "fs_read".into(),
                    input: json!({ "path": "a" }),
                    signature: Some("FIRMA".into()),
                }]),
                Message::tool_results(vec![
                    Part::ToolResult {
                        call_id: "call_1".into(),
                        name: "fs_read".into(),
                        output: json!("hola"),
                        is_error: false,
                        external: None,
                        sensitive: None,
                    },
                    Part::ToolResult {
                        call_id: "call_2".into(),
                        name: "fs_list".into(),
                        output: json!("no existe"),
                        is_error: true,
                        external: None,
                        sensitive: None,
                    },
                ]),
            ],
            tools: vec![mayo_protocol::ToolSpec {
                name: "fs_read".into(),
                description: "Lee".into(),
                input_schema: json!({ "type": "object" }),
            }],
            ..ModelRequest::default()
        };
        assert_eq!(
            encode(&request),
            json!({
                "contents": [
                    { "role": "model", "parts": [{
                        "functionCall": { "name": "fs_read", "args": { "path": "a" } },
                        "thoughtSignature": "FIRMA",
                    }] },
                    { "role": "user", "parts": [
                        { "functionResponse": { "name": "fs_read", "response": { "result": "hola" } } },
                        { "functionResponse": { "name": "fs_list", "response": { "error": "no existe" } } },
                    ] },
                ],
                "tools": [{ "functionDeclarations": [{
                    "name": "fs_read",
                    "description": "Lee",
                    "parametersJsonSchema": { "type": "object" },
                }] }],
            })
        );
    }

    #[test]
    fn codifica_sistema_y_turnos() {
        let request = ModelRequest {
            model: "gemini-x".into(),
            system: Some("Eres mayo.".into()),
            messages: vec![
                Message::user("hola"),
                Message::assistant(vec![Part::Text { text: "¡hola!".into() }]),
            ],
            tools: vec![],
            max_output_tokens: Some(64),
        };
        assert_eq!(
            encode(&request),
            json!({
                "systemInstruction": { "parts": [{ "text": "Eres mayo." }] },
                "generationConfig": { "maxOutputTokens": 64 },
                "contents": [
                    { "role": "user", "parts": [{ "text": "hola" }] },
                    { "role": "model", "parts": [{ "text": "¡hola!" }] },
                ],
            })
        );
    }
}
