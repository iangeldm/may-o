//! El modelo simulado: un servidor HTTP/1.1 mínimo en `127.0.0.1` que habla
//! Chat Completions por SSE con respuestas fijas. No usa la red de fuera ni
//! depende de un modelo de verdad, así que mide a `mayo`, no al proveedor.
//!
//! Cada petición a `POST …/chat/completions` se responde con lo que diga el
//! [`Script`] (recibe el cuerpo JSON de la petición); cualquier otra ruta da
//! 404. Una conexión = una petición (`Connection: close`).

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Shutdown, SocketAddr, TcpListener, TcpStream};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::thread::JoinHandle;
use std::time::Duration;

use anyhow::Context as _;
use serde_json::{Value, json};

/// Decide la respuesta SSE (el cuerpo entero) a partir de la petición.
pub type Script = Arc<dyn Fn(&Value) -> String + Send + Sync>;

/// Un servidor en marcha. Se apaga al soltarlo.
pub struct FakeModel {
    address: SocketAddr,
    stop: Arc<AtomicBool>,
    requests: Arc<AtomicUsize>,
    thread: Option<JoinHandle<()>>,
}

impl std::fmt::Debug for FakeModel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("FakeModel").field("address", &self.address).finish_non_exhaustive()
    }
}

impl FakeModel {
    /// Escucha en `127.0.0.1:port` (0 = el que dé el sistema).
    pub fn start(port: u16, script: Script) -> anyhow::Result<Self> {
        let listener = TcpListener::bind(("127.0.0.1", port))
            .with_context(|| format!("no pude escuchar en 127.0.0.1:{port}"))?;
        let address = listener.local_addr()?;
        let stop = Arc::new(AtomicBool::new(false));
        let requests = Arc::new(AtomicUsize::new(0));
        let thread = {
            let stop = stop.clone();
            let requests = requests.clone();
            std::thread::spawn(move || {
                for connection in listener.incoming() {
                    if stop.load(Ordering::SeqCst) {
                        break;
                    }
                    let Ok(connection) = connection else { continue };
                    let script = script.clone();
                    let requests = requests.clone();
                    std::thread::spawn(move || {
                        // Un fallo de una conexión no tumba al servidor: el
                        // proceso medido lo verá como error y la corrida falla.
                        let _ = serve(connection, &script, &requests);
                    });
                }
            })
        };
        Ok(Self { address, stop, requests, thread: Some(thread) })
    }

    /// La URL base para `[providers.*] base_url` (termina en `/v1`).
    pub fn base_url(&self) -> String {
        format!("http://{}/v1", self.address)
    }

    pub fn address(&self) -> SocketAddr {
        self.address
    }

    /// Cuántas peticiones de chat respondió.
    pub fn requests(&self) -> usize {
        self.requests.load(Ordering::SeqCst)
    }
}

impl Drop for FakeModel {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        // Despierta al `accept` para que vea la bandera.
        let _ = TcpStream::connect_timeout(&self.address, Duration::from_secs(1));
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

fn serve(connection: TcpStream, script: &Script, requests: &AtomicUsize) -> anyhow::Result<()> {
    connection.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut reader = BufReader::new(connection.try_clone()?);
    let mut first = String::new();
    reader.read_line(&mut first)?;
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or_default().to_owned();
    let path = parts.next().unwrap_or_default().to_owned();

    let mut length = 0usize;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line)? == 0 {
            break;
        }
        let line = line.trim_end();
        if line.is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':')
            && name.trim().eq_ignore_ascii_case("content-length")
        {
            length = value.trim().parse().unwrap_or(0);
        }
    }
    let mut body = vec![0u8; length];
    reader.read_exact(&mut body)?;

    let mut out = connection;
    if method == "POST" && path.ends_with("/chat/completions") {
        requests.fetch_add(1, Ordering::SeqCst);
        let request: Value = serde_json::from_slice(&body).unwrap_or(Value::Null);
        let sse = script(&request);
        write!(
            out,
            "HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ncontent-length: {}\r\n\
             connection: close\r\n\r\n{sse}",
            sse.len()
        )?;
    } else {
        let text = r#"{"error":{"message":"no existe"}}"#;
        write!(
            out,
            "HTTP/1.1 404 Not Found\r\ncontent-type: application/json\r\ncontent-length: {}\r\n\
             connection: close\r\n\r\n{text}",
            text.len()
        )?;
    }
    out.flush()?;
    // Cierre ordenado: avisar del fin y vaciar lo que quede por leer. Si se
    // cierra con bytes sin leer, Windows manda un RST y el cliente puede
    // perder la respuesta.
    out.shutdown(Shutdown::Write)?;
    out.set_read_timeout(Some(Duration::from_secs(1)))?;
    let mut rest = [0u8; 1024];
    while matches!(reader.read(&mut rest), Ok(read) if read > 0) {}
    Ok(())
}

// ---- respuestas SSE ---------------------------------------------------------

/// Una respuesta de texto en trozos, terminada en `stop`.
pub fn text(chunks: &[&str]) -> String {
    let mut body = String::new();
    for chunk in chunks {
        let delta = json!({ "choices": [{ "delta": { "content": chunk } }] });
        body.push_str(&format!("data: {delta}\n\n"));
    }
    let finish = json!({ "choices": [{ "delta": {}, "finish_reason": "stop" }] });
    body.push_str(&format!("data: {finish}\n\n"));
    finish_stream(body)
}

/// Una respuesta que pide una herramienta (`id`, `name`, argumentos JSON).
/// Los argumentos llegan en dos trozos, como en la API real.
pub fn tool_call(id: &str, name: &str, arguments: &Value) -> String {
    let text = arguments.to_string();
    let middle = (0..=text.len() / 2).rev().find(|at| text.is_char_boundary(*at)).unwrap_or(0);
    let start = json!({ "choices": [{ "delta": { "tool_calls": [{
        "index": 0, "id": id, "type": "function",
        "function": { "name": name, "arguments": &text[..middle] },
    }] } }] });
    let rest = json!({ "choices": [{ "delta": { "tool_calls": [{
        "index": 0, "function": { "arguments": &text[middle..] },
    }] } }] });
    let finish = json!({ "choices": [{ "delta": {}, "finish_reason": "tool_calls" }] });
    finish_stream(format!("data: {start}\n\ndata: {rest}\n\ndata: {finish}\n\n"))
}

/// El contenido de los mensajes de un rol en una petición, en orden.
pub fn contents(request: &Value, role: &str) -> Vec<String> {
    request["messages"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|message| message["role"] == role)
        .map(|message| match &message["content"] {
            Value::String(text) => text.clone(),
            Value::Array(parts) => {
                parts.iter().filter_map(|part| part["text"].as_str()).collect::<Vec<_>>().join("\n")
            }
            _ => String::new(),
        })
        .collect()
}

/// El rol del último mensaje de la petición.
pub fn last_role(request: &Value) -> &str {
    request["messages"]
        .as_array()
        .and_then(|messages| messages.last())
        .and_then(|message| message["role"].as_str())
        .unwrap_or_default()
}

/// El uso de tokens y `[DONE]`, como manda la API.
fn finish_stream(mut body: String) -> String {
    let usage =
        json!({ "choices": [], "usage": { "prompt_tokens": 900, "completion_tokens": 20 } });
    body.push_str(&format!("data: {usage}\n\ndata: [DONE]\n\n"));
    body
}

/// Un guion que siempre contesta lo mismo.
pub fn always(reply: &str) -> Script {
    let sse = text(&[reply]);
    Arc::new(move |_| sse.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn post(model: &FakeModel, path: &str, body: &str) -> String {
        let mut connection = TcpStream::connect(model.address()).expect("conecta");
        write!(
            connection,
            "POST {path} HTTP/1.1\r\nHost: x\r\nContent-Length: {}\r\n\r\n{body}",
            body.len()
        )
        .expect("escribe");
        let mut response = String::new();
        connection.read_to_string(&mut response).expect("lee");
        response
    }

    #[test]
    fn answers_the_script_over_sse() {
        let model = FakeModel::start(0, always("hola")).expect("arranca");
        let response = post(&model, "/v1/chat/completions", r#"{"messages":[]}"#);
        assert!(response.starts_with("HTTP/1.1 200"), "{response}");
        assert!(response.contains("text/event-stream"));
        assert!(response.contains(r#""content":"hola""#));
        assert!(response.trim_end().ends_with("data: [DONE]"));
        assert_eq!(model.requests(), 1);
    }

    #[test]
    fn other_paths_are_404_and_not_counted() {
        let model = FakeModel::start(0, always("hola")).expect("arranca");
        assert!(post(&model, "/v1/models", "").starts_with("HTTP/1.1 404"));
        assert_eq!(model.requests(), 0);
    }

    #[test]
    fn the_script_sees_the_request() {
        let script: Script =
            Arc::new(|request| text(&[request["model"].as_str().unwrap_or("sin modelo")]));
        let model = FakeModel::start(0, script).expect("arranca");
        let response = post(&model, "/v1/chat/completions", r#"{"model":"eco"}"#);
        assert!(response.contains(r#""content":"eco""#), "{response}");
    }

    #[test]
    fn listens_only_on_loopback() {
        let model = FakeModel::start(0, always("hola")).expect("arranca");
        assert!(model.address().ip().is_loopback());
        assert!(model.base_url().starts_with("http://127.0.0.1:"));
    }
}
