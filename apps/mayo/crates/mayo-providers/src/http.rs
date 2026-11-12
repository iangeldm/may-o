//! Lo que comparten los adaptadores: el cliente HTTP, los errores con su
//! `retry-after` y el paso de una respuesta SSE a un stream de eventos.

use std::sync::OnceLock;
use std::time::Duration;

use futures_util::StreamExt;
use serde_json::Value;
use tokio::sync::mpsc;

use crate::EventStream;
use crate::error::ProviderError;
use crate::sse::{Decoder, SseParser};

/// Un solo cliente por proceso: reutiliza conexiones y la sesión TLS.
pub(crate) fn client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .user_agent(concat!("mayo/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(15))
            // Sin tope total: una respuesta larga puede durar minutos. Sí
            // un tope de silencio, para no colgarse con una conexión muerta.
            .read_timeout(Duration::from_secs(120))
            .build()
            .unwrap_or_default()
    })
}

pub(crate) fn network(error: reqwest::Error) -> ProviderError {
    // Sin la URL: puede llevar la clave en la consulta.
    ProviderError::Network(error.without_url().to_string())
}

/// Una respuesta correcta, o el error del proveedor ya legible.
pub(crate) async fn check(
    provider: &str,
    response: reqwest::Response,
) -> Result<reqwest::Response, ProviderError> {
    let status = response.status();
    if status.is_success() {
        return Ok(response);
    }
    let retry_after = response
        .headers()
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.trim().parse::<f64>().ok())
        .filter(|seconds| seconds.is_finite() && *seconds >= 0.0)
        .map(Duration::from_secs_f64);
    let body = response.text().await.unwrap_or_default();
    Err(ProviderError::Http {
        provider: provider.to_owned(),
        status: status.as_u16(),
        message: error_message(&body),
        retry_after,
    })
}

/// El mensaje dentro de `{"error":{"message":…}}` (o lo que haya), acortado.
pub(crate) fn error_message(body: &str) -> String {
    let message = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|json| {
            let error = json.get("error")?;
            error
                .get("message")
                .and_then(Value::as_str)
                .or_else(|| error.as_str())
                .map(str::to_owned)
        })
        .unwrap_or_else(|| body.trim().to_owned());
    let mut short: String = message.chars().take(400).collect();
    if short.len() < message.len() {
        short.push('…');
    }
    short
}

/// Lee la respuesta SSE en una tarea aparte y entrega los eventos por un
/// canal acotado. Si quien escucha suelta el stream, la tarea termina y la
/// conexión se cierra.
pub(crate) fn sse_stream(response: reqwest::Response, mut decoder: impl Decoder) -> EventStream {
    let (sender, receiver) = mpsc::channel(64);
    tokio::spawn(async move {
        let mut parser = SseParser::default();
        let mut bytes = response.bytes_stream();
        while let Some(chunk) = bytes.next().await {
            let chunk = match chunk {
                Ok(chunk) => chunk,
                Err(error) => {
                    let _ = sender.send(Err(network(error))).await;
                    return;
                }
            };
            for event in parser.feed(&chunk) {
                for item in decoder.on_event(&event) {
                    if sender.send(item).await.is_err() {
                        return;
                    }
                }
            }
        }
        let rest = parser.finish().map(|event| decoder.on_event(&event)).unwrap_or_default();
        for item in rest.into_iter().chain(decoder.finish()) {
            if sender.send(item).await.is_err() {
                return;
            }
        }
    });
    Box::pin(futures_util::stream::unfold(receiver, |mut receiver| async move {
        receiver.recv().await.map(|item| (item, receiver))
    }))
}

/// Como [`sse_stream`], pero con una parte por línea (NDJSON de May-O
/// Server): cada línea llega al decodificador como `data` de un evento.
pub(crate) fn line_stream(response: reqwest::Response, mut decoder: impl Decoder) -> EventStream {
    let (sender, receiver) = mpsc::channel(64);
    tokio::spawn(async move {
        let mut buffer: Vec<u8> = Vec::new();
        let mut bytes = response.bytes_stream();
        let event = |line: &[u8]| crate::sse::SseEvent {
            event: None,
            data: String::from_utf8_lossy(line).trim_end_matches('\r').to_owned(),
        };
        while let Some(chunk) = bytes.next().await {
            let chunk = match chunk {
                Ok(chunk) => chunk,
                Err(error) => {
                    let _ = sender.send(Err(network(error))).await;
                    return;
                }
            };
            buffer.extend_from_slice(&chunk);
            while let Some(end) = buffer.iter().position(|byte| *byte == b'\n') {
                let line: Vec<u8> = buffer.drain(..=end).collect();
                for item in decoder.on_event(&event(&line[..line.len() - 1])) {
                    if sender.send(item).await.is_err() {
                        return;
                    }
                }
            }
        }
        let rest = if buffer.is_empty() { Vec::new() } else { decoder.on_event(&event(&buffer)) };
        for item in rest.into_iter().chain(decoder.finish()) {
            if sender.send(item).await.is_err() {
                return;
            }
        }
    });
    Box::pin(futures_util::stream::unfold(receiver, |mut receiver| async move {
        receiver.recv().await.map(|item| (item, receiver))
    }))
}

#[cfg(test)]
mod tests {
    use super::error_message;

    #[test]
    fn saca_el_mensaje_del_json() {
        assert_eq!(error_message("{\"error\":{\"message\":\"clave mala\"}}"), "clave mala");
        assert_eq!(error_message("{\"error\":\"sin modelo\"}"), "sin modelo");
        assert_eq!(error_message("  texto plano "), "texto plano");
        assert!(error_message(&"x".repeat(900)).chars().count() == 401);
    }
}
