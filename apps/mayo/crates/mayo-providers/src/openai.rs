//! Chat Completions compatible con OpenAI: OpenAI, OpenRouter, Groq,
//! DeepSeek, Mistral, xAI y los servidores locales (Ollama, LM Studio,
//! llama.cpp, vLLM).

use async_trait::async_trait;
use mayo_protocol::{Message, ModelEvent, Part, Role, StopReason, Usage};
use serde_json::{Value, json};

use crate::anthropic::output_text;
use crate::error::ProviderError;
use crate::http;
use crate::sse::{Decoded, Decoder, SseEvent};
use crate::{EventStream, ModelRequest, Provider};

pub struct OpenAiCompat {
    id: String,
    base_url: String,
    /// Los servidores locales no suelen pedir clave.
    api_key: Option<String>,
}

impl std::fmt::Debug for OpenAiCompat {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("OpenAiCompat")
            .field("id", &self.id)
            .field("base_url", &self.base_url)
            .finish_non_exhaustive()
    }
}

impl OpenAiCompat {
    pub fn new(
        id: impl Into<String>,
        base_url: impl Into<String>,
        api_key: Option<String>,
    ) -> Self {
        Self { id: id.into(), base_url: base_url.into().trim_end_matches('/').to_owned(), api_key }
    }

    fn request(&self, method: reqwest::Method, path: &str) -> reqwest::RequestBuilder {
        let builder = http::client().request(method, format!("{}{path}", self.base_url));
        match &self.api_key {
            Some(key) => builder.bearer_auth(key),
            None => builder,
        }
    }
}

#[async_trait]
impl Provider for OpenAiCompat {
    fn id(&self) -> &str {
        &self.id
    }

    async fn stream(&self, request: ModelRequest) -> Result<EventStream, ProviderError> {
        let response = self
            .request(reqwest::Method::POST, "/chat/completions")
            .json(&encode(&request))
            .send()
            .await
            .map_err(http::network)?;
        let response = http::check(&self.id, response).await?;
        Ok(http::sse_stream(response, OpenAiDecoder::default()))
    }

    async fn list_models(&self) -> Result<Vec<String>, ProviderError> {
        let response =
            self.request(reqwest::Method::GET, "/models").send().await.map_err(http::network)?;
        let json: Value =
            http::check(&self.id, response).await?.json().await.map_err(http::network)?;
        let mut models: Vec<String> = json["data"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|model| model["id"].as_str().map(str::to_owned))
            .collect();
        models.sort();
        Ok(models)
    }
}

/// La petición en el formato de Chat Completions.
pub fn encode(request: &ModelRequest) -> Value {
    let mut messages = Vec::new();
    if let Some(system) = request.system.as_deref().filter(|system| !system.is_empty()) {
        messages.push(json!({ "role": "system", "content": system }));
    }
    for message in &request.messages {
        encode_message(message, &mut messages);
    }
    let mut body = json!({
        "model": request.model,
        "messages": messages,
        "stream": true,
        "stream_options": { "include_usage": true },
    });
    if let Some(max) = request.max_output_tokens {
        body["max_completion_tokens"] = json!(max);
    }
    if !request.tools.is_empty() {
        body["tools"] = request
            .tools
            .iter()
            .map(|tool| {
                json!({
                    "type": "function",
                    "function": {
                        "name": tool.name,
                        "description": tool.description,
                        "parameters": tool.input_schema,
                    },
                })
            })
            .collect();
    }
    body
}

/// Un mensaje nuestro puede ser varios aquí: cada resultado de herramienta
/// va en su propio mensaje `tool`.
fn encode_message(message: &Message, out: &mut Vec<Value>) {
    match message.role {
        Role::Assistant => {
            let text = message.text();
            let calls: Vec<Value> = message
                .tool_calls()
                .map(|(id, name, input)| {
                    json!({
                        "id": id,
                        "type": "function",
                        "function": { "name": name, "arguments": input.to_string() },
                    })
                })
                .collect();
            if text.is_empty() && calls.is_empty() {
                return;
            }
            let mut entry = json!({ "role": "assistant" });
            entry["content"] = if text.is_empty() { Value::Null } else { json!(text) };
            if !calls.is_empty() {
                entry["tool_calls"] = Value::Array(calls);
            }
            out.push(entry);
        }
        Role::User => {
            let mut content = Vec::new();
            for part in &message.parts {
                match part {
                    Part::ToolResult { call_id, output, .. } => out.push(json!({
                        "role": "tool",
                        "tool_call_id": call_id,
                        "content": output_text(output),
                    })),
                    Part::Text { text } | Part::Notice { text } if !text.is_empty() => {
                        content.push(json!({ "type": "text", "text": text }));
                    }
                    Part::Image { media_type, data } => content.push(json!({
                        "type": "image_url",
                        "image_url": { "url": format!("data:{media_type};base64,{data}") },
                    })),
                    _ => {}
                }
            }
            match content.as_slice() {
                [] => {}
                // Solo texto: la forma simple, que entienden todos los servidores.
                [only] if only["type"] == "text" => {
                    out.push(json!({ "role": "user", "content": only["text"] }));
                }
                _ => out.push(json!({ "role": "user", "content": content })),
            }
        }
    }
}

#[derive(Debug, Default)]
struct PendingCall {
    id: String,
    name: String,
    arguments: String,
    started: bool,
}

#[derive(Debug, Default)]
pub struct OpenAiDecoder {
    calls: Vec<PendingCall>,
    reason: Option<StopReason>,
    got_anything: bool,
    /// Llegó `[DONE]`: el servidor cerró la respuesta a propósito.
    done: bool,
    finished: bool,
}

impl OpenAiDecoder {
    fn flush_calls(&mut self, out: &mut Decoded) {
        for call in self.calls.drain(..) {
            // Un hueco en los índices (un servidor que salta uno) no es una llamada.
            if call.name.is_empty() && call.arguments.is_empty() {
                continue;
            }
            // Unos argumentos cortados (tope de tokens) no tumban la
            // respuesta: el motor se lo dice al modelo.
            let input = crate::tool_input(&call.arguments);
            out.push(Ok(ModelEvent::ToolCall { id: call.id, name: call.name, input }));
        }
    }
}

impl Decoder for OpenAiDecoder {
    fn on_event(&mut self, event: &SseEvent) -> Decoded {
        if event.data.trim() == "[DONE]" {
            self.done = true;
            return self.finish();
        }
        let Ok(json) = serde_json::from_str::<Value>(&event.data) else {
            return vec![Err(ProviderError::Decode(event.data.chars().take(200).collect()))];
        };
        let mut out = Vec::new();
        if let Some(error) = json.get("error") {
            let message = error["message"].as_str().or(error.as_str()).unwrap_or("error");
            return vec![Err(ProviderError::Api(message.to_owned()))];
        }
        self.got_anything = true;

        let choice = &json["choices"][0];
        let delta = &choice["delta"];
        // `reasoning_content` (DeepSeek, vLLM) o `reasoning` (OpenRouter, Ollama).
        for key in ["reasoning_content", "reasoning"] {
            if let Some(text) = delta[key].as_str().filter(|text| !text.is_empty()) {
                out.push(Ok(ModelEvent::ReasoningDelta { text: text.to_owned() }));
                break;
            }
        }
        if let Some(text) = delta["content"].as_str().filter(|text| !text.is_empty()) {
            out.push(Ok(ModelEvent::TextDelta { text: text.to_owned() }));
        }
        for piece in delta["tool_calls"].as_array().into_iter().flatten() {
            let index = usize::try_from(piece["index"].as_u64().unwrap_or(0)).unwrap_or(0);
            if self.calls.len() <= index {
                self.calls.resize_with(index + 1, PendingCall::default);
            }
            let call = &mut self.calls[index];
            if let Some(id) = piece["id"].as_str().filter(|id| !id.is_empty()) {
                call.id = id.to_owned();
            }
            if let Some(name) = piece["function"]["name"].as_str() {
                call.name.push_str(name);
            }
            if !call.started && !call.name.is_empty() {
                if call.id.is_empty() {
                    // Algunos servidores locales no mandan id.
                    call.id = format!("call_{index}");
                }
                call.started = true;
                out.push(Ok(ModelEvent::ToolCallStart {
                    id: call.id.clone(),
                    name: call.name.clone(),
                }));
            }
            if let Some(arguments) =
                piece["function"]["arguments"].as_str().filter(|text| !text.is_empty())
            {
                call.arguments.push_str(arguments);
                if call.started {
                    out.push(Ok(ModelEvent::ToolCallDelta {
                        id: call.id.clone(),
                        json: arguments.to_owned(),
                    }));
                }
            }
        }
        if let Some(reason) = choice["finish_reason"].as_str() {
            let had_calls = !self.calls.is_empty();
            self.flush_calls(&mut out);
            self.reason = Some(match reason {
                "tool_calls" | "function_call" => StopReason::ToolUse,
                "stop" if had_calls => StopReason::ToolUse,
                "stop" => StopReason::End,
                "length" => StopReason::MaxTokens,
                "content_filter" => StopReason::Refusal,
                other => StopReason::Other(other.to_owned()),
            });
        }
        if let Some(usage) = json.get("usage").filter(|usage| usage.is_object()) {
            let prompt = usage["prompt_tokens"].as_u64().unwrap_or(0);
            let cached = usage["prompt_tokens_details"]["cached_tokens"].as_u64().unwrap_or(0);
            out.push(Ok(ModelEvent::Usage {
                usage: Usage {
                    input_tokens: prompt.saturating_sub(cached),
                    output_tokens: usage["completion_tokens"].as_u64().unwrap_or(0),
                    cache_read_tokens: cached,
                    cache_write_tokens: 0,
                    reasoning_tokens: usage["completion_tokens_details"]["reasoning_tokens"]
                        .as_u64()
                        .unwrap_or(0),
                },
            }));
        }
        out
    }

    fn finish(&mut self) -> Decoded {
        if self.finished {
            return Vec::new();
        }
        self.finished = true;
        let mut out = Vec::new();
        self.flush_calls(&mut out);
        match self.reason.take() {
            Some(reason) => out.push(Ok(ModelEvent::Finish { reason })),
            // Cerró bien (`[DONE]`) sin decir por qué paró: hay servidores
            // locales que no mandan `finish_reason`. Si no escribió nada, es
            // una respuesta vacía y el motor le da otra oportunidad.
            None if self.done => out.push(Ok(ModelEvent::Finish { reason: StopReason::End })),
            // La conexión se cerró sin `[DONE]`: un corte, se puede reintentar.
            None => out.push(Err(ProviderError::Network(
                if self.got_anything {
                    "la respuesta se cortó a medias"
                } else {
                    "el proveedor cerró la conexión sin responder"
                }
                .into(),
            ))),
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sse::decode_all;

    fn ok(text: &str) -> Vec<ModelEvent> {
        decode_all(&mut OpenAiDecoder::default(), text)
            .into_iter()
            .collect::<Result<_, _>>()
            .expect("sin errores")
    }

    #[test]
    fn texto_razonamiento_y_uso() {
        let events = ok(concat!(
            "data: {\"choices\":[{\"delta\":{\"role\":\"assistant\",\"content\":\"\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"mm\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"Ho\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"la\"},\"finish_reason\":\"stop\"}]}\n\n",
            "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":30,\"completion_tokens\":5,",
            "\"prompt_tokens_details\":{\"cached_tokens\":10},",
            "\"completion_tokens_details\":{\"reasoning_tokens\":2}}}\n\n",
            "data: [DONE]\n\n",
        ));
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
    fn dos_llamadas_en_paralelo() {
        let events = ok(concat!(
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"a\",\"function\":{\"name\":\"fs_read\",\"arguments\":\"\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"{\\\"path\\\":\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":1,\"id\":\"b\",\"function\":{\"name\":\"fs_list\",\"arguments\":\"{}\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"\\\"x\\\"}\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"tool_calls\"}]}\n\n",
            "data: [DONE]\n\n",
        ));
        assert_eq!(
            events,
            vec![
                ModelEvent::ToolCallStart { id: "a".into(), name: "fs_read".into() },
                ModelEvent::ToolCallDelta { id: "a".into(), json: "{\"path\":".into() },
                ModelEvent::ToolCallStart { id: "b".into(), name: "fs_list".into() },
                ModelEvent::ToolCallDelta { id: "b".into(), json: "{}".into() },
                ModelEvent::ToolCallDelta { id: "a".into(), json: "\"x\"}".into() },
                ModelEvent::ToolCall {
                    id: "a".into(),
                    name: "fs_read".into(),
                    input: json!({ "path": "x" }),
                },
                ModelEvent::ToolCall { id: "b".into(), name: "fs_list".into(), input: json!({}) },
                ModelEvent::Finish { reason: StopReason::ToolUse },
            ]
        );
    }

    #[test]
    fn errores_y_cortes() {
        let events = decode_all(
            &mut OpenAiDecoder::default(),
            "data: {\"error\":{\"message\":\"Rate limit reached\"}}\n\n",
        );
        assert_eq!(events[0], Err(ProviderError::Api("Rate limit reached".into())));

        let cut = decode_all(
            &mut OpenAiDecoder::default(),
            "data: {\"choices\":[{\"delta\":{\"content\":\"a\"}}]}\n\n",
        );
        assert!(cut.last().expect("algo").as_ref().expect_err("corte").is_retryable());

        // Se cerró sin mandar nada ni `[DONE]`: también es un corte.
        let nothing = decode_all(&mut OpenAiDecoder::default(), "");
        assert!(nothing[0].as_ref().expect_err("corte").is_retryable());
    }

    #[test]
    fn una_respuesta_vacia_bien_cerrada_no_es_un_error() {
        // Solo `[DONE]`: vacía. El motor decide (reintenta un par de veces).
        assert_eq!(ok("data: [DONE]\n\n"), vec![ModelEvent::Finish { reason: StopReason::End }]);
        // Texto y `[DONE]` sin `finish_reason` (pasa con servidores locales).
        assert_eq!(
            ok("data: {\"choices\":[{\"delta\":{\"content\":\"hola\"}}]}\n\ndata: [DONE]\n\n"),
            vec![
                ModelEvent::TextDelta { text: "hola".into() },
                ModelEvent::Finish { reason: StopReason::End },
            ]
        );
    }

    #[test]
    fn unos_argumentos_cortados_por_el_tope_de_tokens_llegan_como_texto() {
        let events = ok(concat!(
            "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"a\",\"function\":{\"name\":\"fs_write\",\"arguments\":\"{\\\"path\\\":\\\"a.rs\\\",\\\"content\\\":\\\"fn ma\"}}]}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"length\"}]}\n\n",
            "data: [DONE]\n\n",
        ));
        assert_eq!(
            events[2],
            ModelEvent::ToolCall {
                id: "a".into(),
                name: "fs_write".into(),
                input: json!("{\"path\":\"a.rs\",\"content\":\"fn ma"),
            }
        );
        assert_eq!(events[3], ModelEvent::Finish { reason: StopReason::MaxTokens });
        // Un JSON válido que no es un objeto tampoco es una entrada.
        assert_eq!(crate::tool_input("[1, 2]"), json!("[1, 2]"));
        assert_eq!(crate::tool_input("  "), json!({}));
    }

    #[test]
    fn codifica_la_conversacion() {
        let request = ModelRequest {
            model: "gpt-x".into(),
            system: Some("Eres mayo.".into()),
            messages: vec![
                Message::user("lee a.rs"),
                Message::assistant(vec![
                    Part::Reasoning { text: "no viaja".into(), signature: None },
                    Part::ToolCall {
                        id: "t1".into(),
                        name: "fs_read".into(),
                        input: json!({ "path": "a.rs" }),
                        signature: None,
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
                    ],
                },
            ],
            tools: vec![],
            max_output_tokens: Some(100),
        };
        assert_eq!(
            encode(&request),
            json!({
                "model": "gpt-x",
                "stream": true,
                "stream_options": { "include_usage": true },
                "max_completion_tokens": 100,
                "messages": [
                    { "role": "system", "content": "Eres mayo." },
                    { "role": "user", "content": "lee a.rs" },
                    { "role": "assistant", "content": null, "tool_calls": [{
                        "id": "t1", "type": "function",
                        "function": { "name": "fs_read", "arguments": "{\"path\":\"a.rs\"}" },
                    }] },
                    { "role": "tool", "tool_call_id": "t1", "content": "fn main() {}" },
                    { "role": "user", "content": "¿y ahora?" },
                ],
            })
        );
    }
}
