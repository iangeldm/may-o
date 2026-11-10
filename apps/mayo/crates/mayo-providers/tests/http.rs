//! Los adaptadores contra un servidor HTTP de verdad (local): cabeceras,
//! rutas, streaming SSE por la red y errores con `retry-after`.

use std::time::Duration;

use futures_util::StreamExt;
use mayo_protocol::{Message, ModelEvent, StopReason};
use mayo_providers::anthropic::Anthropic;
use mayo_providers::google::Google;
use mayo_providers::openai::OpenAiCompat;
use mayo_providers::{ModelRequest, Provider, ProviderError};
use wiremock::matchers::{body_partial_json, header, method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

fn request(model: &str) -> ModelRequest {
    ModelRequest {
        model: model.into(),
        system: Some("Eres mayo.".into()),
        messages: vec![Message::user("hola")],
        ..ModelRequest::default()
    }
}

fn sse(body: &str) -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_raw(body.to_owned(), "text/event-stream")
}

async fn collect(provider: &dyn Provider, model: &str) -> Vec<ModelEvent> {
    let mut stream = provider.stream(request(model)).await.expect("abre el stream");
    let mut events = Vec::new();
    while let Some(event) = stream.next().await {
        events.push(event.expect("evento válido"));
    }
    events
}

fn text(events: &[ModelEvent]) -> String {
    events
        .iter()
        .filter_map(|event| match event {
            ModelEvent::TextDelta { text } => Some(text.as_str()),
            _ => None,
        })
        .collect()
}

#[tokio::test]
async fn openai_compatible_manda_la_clave_y_lee_el_stream() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/v1/chat/completions"))
        .and(header("authorization", "Bearer clave-1"))
        .and(body_partial_json(serde_json::json!({
            "model": "modelo-x",
            "stream": true,
            "messages": [
                { "role": "system", "content": "Eres mayo." },
                { "role": "user", "content": "hola" },
            ],
        })))
        .respond_with(sse(concat!(
            "data: {\"choices\":[{\"delta\":{\"content\":\"Ho\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"la\"},\"finish_reason\":\"stop\"}]}\n\n",
            "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":7,\"completion_tokens\":2}}\n\n",
            "data: [DONE]\n\n",
        )))
        .expect(1)
        .mount(&server)
        .await;

    let provider =
        OpenAiCompat::new("custom", format!("{}/v1/", server.uri()), Some("clave-1".into()));
    let events = collect(&provider, "modelo-x").await;
    assert_eq!(text(&events), "Hola");
    assert_eq!(events.last(), Some(&ModelEvent::Finish { reason: StopReason::End }));
    assert!(events.iter().any(|event| matches!(
        event,
        ModelEvent::Usage { usage } if usage.input_tokens == 7 && usage.output_tokens == 2
    )));
}

#[tokio::test]
async fn un_servidor_local_no_recibe_cabecera_de_clave() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/v1/models"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "data": [{ "id": "qwen3:8b" }, { "id": "gemma4" }],
        })))
        .mount(&server)
        .await;

    let provider = OpenAiCompat::new("ollama", format!("{}/v1", server.uri()), None);
    assert_eq!(provider.list_models().await.expect("lista"), vec!["gemma4", "qwen3:8b"]);
    let received = server.received_requests().await.expect("peticiones");
    assert!(!received[0].headers.contains_key("authorization"));
}

#[tokio::test]
async fn anthropic_manda_sus_cabeceras_y_lee_el_stream() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/v1/messages"))
        .and(header("x-api-key", "clave-a"))
        .and(header("anthropic-version", "2023-06-01"))
        .and(body_partial_json(serde_json::json!({ "system": "Eres mayo.", "stream": true })))
        .respond_with(sse(concat!(
            "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":9}}}\n\n",
            "event: content_block_start\ndata: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"text\",\"text\":\"\"}}\n\n",
            "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"¡Hola!\"}}\n\n",
            "event: content_block_stop\ndata: {\"type\":\"content_block_stop\",\"index\":0}\n\n",
            "event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":3}}\n\n",
            "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n",
        )))
        .expect(1)
        .mount(&server)
        .await;

    let provider = Anthropic::new(format!("{}/v1", server.uri()), "clave-a");
    let events = collect(&provider, "claude-x").await;
    assert_eq!(text(&events), "¡Hola!");
    assert_eq!(events.last(), Some(&ModelEvent::Finish { reason: StopReason::End }));
}

#[tokio::test]
async fn un_429_trae_el_mensaje_y_cuanto_esperar() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(
            ResponseTemplate::new(429).insert_header("retry-after", "3").set_body_json(
                serde_json::json!({ "error": { "type": "rate_limit_error", "message": "Demasiadas peticiones" } }),
            ),
        )
        .mount(&server)
        .await;

    let provider = Anthropic::new(format!("{}/v1", server.uri()), "clave-a");
    let error = provider.stream(request("claude-x")).await.err().expect("debe fallar");
    assert_eq!(
        error,
        ProviderError::Http {
            provider: "anthropic".into(),
            status: 429,
            message: "Demasiadas peticiones".into(),
            retry_after: Some(Duration::from_secs(3)),
        }
    );
    assert!(error.is_retryable());
}

#[tokio::test]
async fn una_clave_mala_no_se_reintenta_y_no_aparece_en_el_error() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(
            ResponseTemplate::new(401)
                .set_body_json(serde_json::json!({ "error": { "message": "Clave inválida" } })),
        )
        .mount(&server)
        .await;

    let provider =
        OpenAiCompat::new("openai", format!("{}/v1", server.uri()), Some("sk-secreta-123".into()));
    let error = provider.stream(request("gpt-x")).await.err().expect("debe fallar");
    assert!(!error.is_retryable());
    assert_eq!(error.to_string(), "openai respondió 401: Clave inválida");
    assert!(!format!("{provider:?}").contains("sk-secreta-123"));
}

#[tokio::test]
async fn google_manda_la_clave_en_cabecera_no_en_la_url() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/v1beta/models/gemini-x:streamGenerateContent"))
        .and(query_param("alt", "sse"))
        .and(header("x-goog-api-key", "clave-g"))
        .respond_with(sse(
            "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Hola\"}]},\"finishReason\":\"STOP\"}],\"usageMetadata\":{\"promptTokenCount\":4,\"candidatesTokenCount\":1}}\n\n",
        ))
        .expect(1)
        .mount(&server)
        .await;

    let provider = Google::new(format!("{}/v1beta", server.uri()), "clave-g");
    let events = collect(&provider, "gemini-x").await;
    assert_eq!(text(&events), "Hola");
    let received = server.received_requests().await.expect("peticiones");
    assert!(!received[0].url.as_str().contains("clave-g"));
}

#[tokio::test]
async fn sin_servidor_es_un_error_de_red_reintentable() {
    // Un puerto donde no escucha nadie.
    let provider = OpenAiCompat::new("custom", "http://127.0.0.1:9/v1", None);
    let error = provider.stream(request("x")).await.err().expect("debe fallar");
    assert!(matches!(error, ProviderError::Network(_)), "{error:?}");
    assert!(error.is_retryable());
}
