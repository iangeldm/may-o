//! Lo que comparten los escenarios de punta a punta: el binario `mayo` de
//! verdad contra un «modelo» que es un servidor HTTP local hablando Chat
//! Completions por SSE. El binario, la configuración, la base, los permisos,
//! las herramientas y el disco son los reales.
//!
//! Dos maneras de simular al modelo:
//!
//! - [`script`]: respuestas fijas, en orden (lo que el modelo «dice» no
//!   depende de lo que recibe).
//! - [`Brain`]: un modelo **reactivo**. Decide cada respuesta leyendo la
//!   petición que le llegó (lo último que pidió la persona, los resultados de
//!   las herramientas, el resumen). Solo puede usar lo que `mayo` le mandó:
//!   si un dato se perdió por el camino, no puede contestarlo, y el test falla.
//!   Así se comprueba que la información necesaria llega, no solo que nada
//!   revienta.

// Cada archivo de tests usa una parte de esto.
#![allow(dead_code)]

use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

use serde_json::{Value, json};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, Request, Respond, ResponseTemplate};

// ---- respuestas del «modelo» ------------------------------------------------

/// Una respuesta SSE que pide herramientas: `(id, nombre, argumentos)`.
pub fn tool_calls(calls: &[(&str, &str, Value)]) -> ResponseTemplate {
    let mut body = String::new();
    for (index, (id, name, arguments)) in calls.iter().enumerate() {
        // Los argumentos llegan a trozos, como en la API real.
        let text = arguments.to_string();
        let middle = text.len() / 2;
        let middle = (0..=middle).rev().find(|at| text.is_char_boundary(*at)).unwrap_or(0);
        let start = json!({ "choices": [{ "delta": { "tool_calls": [{
            "index": index, "id": id, "type": "function",
            "function": { "name": name, "arguments": &text[..middle] },
        }] } }] });
        let rest = json!({ "choices": [{ "delta": { "tool_calls": [{
            "index": index, "function": { "arguments": &text[middle..] },
        }] } }] });
        body.push_str(&format!("data: {start}\n\ndata: {rest}\n\n"));
    }
    let finish = json!({ "choices": [{ "delta": {}, "finish_reason": "tool_calls" }] });
    body.push_str(&format!("data: {finish}\n\n"));
    sse(body)
}

/// Una llamada que se queda a medias porque se acabaron los tokens de salida.
pub fn cut_tool_call(id: &str, name: &str, partial_arguments: &str) -> ResponseTemplate {
    let start = json!({ "choices": [{ "delta": { "tool_calls": [{
        "index": 0, "id": id, "type": "function",
        "function": { "name": name, "arguments": partial_arguments },
    }] } }] });
    let finish = json!({ "choices": [{ "delta": {}, "finish_reason": "length" }] });
    sse(format!("data: {start}\n\ndata: {finish}\n\n"))
}

pub fn text(chunks: &[&str]) -> ResponseTemplate {
    let mut body = String::new();
    for chunk in chunks {
        let delta = json!({ "choices": [{ "delta": { "content": chunk } }] });
        body.push_str(&format!("data: {delta}\n\n"));
    }
    let finish = json!({ "choices": [{ "delta": {}, "finish_reason": "stop" }] });
    body.push_str(&format!("data: {finish}\n\n"));
    sse(body)
}

/// Un texto que se queda a medias porque se acabaron los tokens de salida.
pub fn cut_text(chunks: &[&str]) -> ResponseTemplate {
    let mut body = String::new();
    for chunk in chunks {
        let delta = json!({ "choices": [{ "delta": { "content": chunk } }] });
        body.push_str(&format!("data: {delta}\n\n"));
    }
    let finish = json!({ "choices": [{ "delta": {}, "finish_reason": "length" }] });
    body.push_str(&format!("data: {finish}\n\n"));
    sse(body)
}

/// Una respuesta sin nada dentro (pasa con algunos modelos).
pub fn empty() -> ResponseTemplate {
    let finish = json!({ "choices": [{ "delta": {}, "finish_reason": "stop" }] });
    sse(format!("data: {finish}\n\n"))
}

/// Un fallo del proveedor: `status` con un mensaje y, si se da, `retry-after`.
pub fn http_error(status: u16, message: &str, retry_after: Option<u32>) -> ResponseTemplate {
    let response =
        ResponseTemplate::new(status).set_body_json(json!({ "error": { "message": message } }));
    match retry_after {
        Some(seconds) => response.insert_header("retry-after", seconds.to_string().as_str()),
        None => response,
    }
}

fn sse(mut body: String) -> ResponseTemplate {
    let usage =
        json!({ "choices": [], "usage": { "prompt_tokens": 900, "completion_tokens": 20 } });
    body.push_str(&format!("data: {usage}\n\ndata: [DONE]\n\n"));
    ResponseTemplate::new(200).set_body_raw(body, "text/event-stream")
}

/// Las respuestas del modelo, en orden: cada una se usa una vez.
pub async fn script(server: &MockServer, replies: Vec<ResponseTemplate>) {
    for reply in replies {
        Mock::given(method("POST"))
            .and(path("/v1/chat/completions"))
            .respond_with(reply)
            .up_to_n_times(1)
            .mount(server)
            .await;
    }
}

// ---- el modelo reactivo -----------------------------------------------------

/// Lo que el «modelo» recibió en una petición.
#[derive(Debug, Clone)]
pub struct Seen {
    pub body: Value,
    /// Cuántas peticiones llegaron antes que esta.
    pub index: usize,
}

impl Seen {
    fn messages(&self) -> &[Value] {
        self.body["messages"].as_array().map_or(&[], Vec::as_slice)
    }

    fn content(message: &Value) -> String {
        match &message["content"] {
            Value::String(text) => text.clone(),
            Value::Array(parts) => {
                parts.iter().filter_map(|part| part["text"].as_str()).collect::<Vec<_>>().join("\n")
            }
            _ => String::new(),
        }
    }

    pub fn system(&self) -> String {
        self.messages()
            .iter()
            .find(|message| message["role"] == "system")
            .map(Self::content)
            .unwrap_or_default()
    }

    /// ¿Es la petición de resumir para compactar?
    pub fn is_summary_request(&self) -> bool {
        self.system().starts_with("Eres el compactador de contexto")
    }

    /// El rol del último mensaje.
    pub fn last_role(&self) -> &str {
        self.messages().last().and_then(|message| message["role"].as_str()).unwrap_or_default()
    }

    /// El texto del último mensaje `user` (lo que pidió la persona o una
    /// nota del motor).
    pub fn last_user(&self) -> String {
        self.messages()
            .iter()
            .rev()
            .find(|message| message["role"] == "user")
            .map(Self::content)
            .unwrap_or_default()
    }

    /// Todos los resultados de herramientas que viajan en la petición.
    pub fn results(&self) -> Vec<String> {
        self.messages()
            .iter()
            .filter(|message| message["role"] == "tool")
            .map(Self::content)
            .collect()
    }

    /// El último resultado de herramienta, si lo último que pasó fue eso.
    pub fn last_result(&self) -> Option<String> {
        let last = self.messages().last()?;
        (last["role"] == "tool").then(|| Self::content(last))
    }

    /// Los resultados del último paso (los `tool` del final).
    pub fn last_results(&self) -> Vec<String> {
        let mut found: Vec<String> = self
            .messages()
            .iter()
            .rev()
            .take_while(|message| message["role"] == "tool")
            .map(Self::content)
            .collect();
        found.reverse();
        found
    }

    /// Las llamadas a `tool` que hay en la petición, con sus argumentos.
    pub fn calls(&self, tool: &str) -> Vec<Value> {
        self.messages()
            .iter()
            .flat_map(|message| message["tool_calls"].as_array().into_iter().flatten())
            .filter(|call| call["function"]["name"] == tool)
            .filter_map(|call| {
                serde_json::from_str(call["function"]["arguments"].as_str().unwrap_or("{}")).ok()
            })
            .collect()
    }

    /// Todo lo que el modelo tiene delante, menos el sistema: lo único de
    /// lo que puede sacar una respuesta.
    pub fn visible(&self) -> String {
        self.messages()
            .iter()
            .filter(|message| message["role"] != "system")
            .map(|message| {
                let calls = message.get("tool_calls").map(Value::to_string).unwrap_or_default();
                format!("{}{calls}", Self::content(message))
            })
            .collect::<Vec<_>>()
            .join("\n")
    }
}

/// Un modelo que decide leyendo lo que recibe. Guarda todo lo que vio.
pub struct Brain<F> {
    think: F,
    count: AtomicUsize,
    seen: std::sync::Arc<Mutex<Vec<Seen>>>,
}

impl<F> Respond for Brain<F>
where
    F: Fn(&Seen) -> ResponseTemplate + Send + Sync,
{
    fn respond(&self, request: &Request) -> ResponseTemplate {
        let body = serde_json::from_slice(&request.body).unwrap_or(Value::Null);
        let seen = Seen { body, index: self.count.fetch_add(1, Ordering::SeqCst) };
        let reply = (self.think)(&seen);
        self.seen.lock().unwrap_or_else(std::sync::PoisonError::into_inner).push(seen);
        reply
    }
}

/// Lo que el modelo reactivo fue recibiendo, en orden.
#[derive(Debug, Clone, Default)]
pub struct Memory(std::sync::Arc<Mutex<Vec<Seen>>>);

impl Memory {
    pub fn all(&self) -> Vec<Seen> {
        self.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner).clone()
    }

    pub fn len(&self) -> usize {
        self.all().len()
    }

    pub fn last(&self) -> Seen {
        self.all().pop().expect("el modelo recibió al menos una petición")
    }
}

/// Monta un modelo reactivo en `server`.
pub async fn think<F>(server: &MockServer, think: F) -> Memory
where
    F: Fn(&Seen) -> ResponseTemplate + Send + Sync + 'static,
{
    let memory = Memory::default();
    Mock::given(method("POST"))
        .and(path("/v1/chat/completions"))
        .respond_with(Brain { think, count: AtomicUsize::new(0), seen: memory.0.clone() })
        .mount(server)
        .await;
    memory
}

/// Una sola llamada, con un id que no se repite entre respuestas.
pub fn call(seen: &Seen, name: &str, arguments: Value) -> ResponseTemplate {
    tool_calls(&[(&format!("c{}", seen.index), name, arguments)])
}

// ---- el mundo de un escenario -------------------------------------------------

/// Una carpeta de datos (`MAYO_HOME`) y un proyecto, los dos temporales.
pub struct World {
    dir: tempfile::TempDir,
    pub home: PathBuf,
    pub project: PathBuf,
}

impl World {
    /// `settings` son líneas de `config.toml` de la persona (antes de las tablas).
    pub fn new(server: &MockServer, settings: &str) -> Self {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let home = dir.path().join("home");
        let project = dir.path().join("proyecto");
        std::fs::create_dir_all(&project).expect("crea");
        std::fs::create_dir_all(&home).expect("crea");
        std::fs::write(
            home.join("config.toml"),
            format!(
                "model = \"custom:modelo\"\n{settings}\n\n[providers.custom]\nbase_url = \
                 \"{}/v1\"\n",
                server.uri()
            ),
        )
        .expect("configura");
        Self { dir, home, project }
    }

    pub fn write(&self, name: &str, content: &str) {
        let path = self.project.join(name);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).expect("crea");
        }
        std::fs::write(path, content).expect("escribe");
    }

    pub fn read(&self, name: &str) -> String {
        std::fs::read_to_string(self.project.join(name))
            .unwrap_or_else(|error| panic!("no pude leer {name}: {error}"))
    }

    pub fn exists(&self, name: &str) -> bool {
        self.project.join(name).exists()
    }

    pub fn command(&self, args: &[&str]) -> Command {
        mayo_command(&self.home, &self.project, args)
    }

    pub fn mayo(&self, args: &[&str]) -> Output {
        self.command(args).output().expect("mayo arranca")
    }
}

/// `mayo` con una carpeta de datos propia y sin llavero.
pub fn mayo_command(home: &Path, project: &Path, args: &[&str]) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mayo"));
    command
        .args(args)
        .current_dir(project)
        .env("MAYO_HOME", home)
        .env("MAYO_NO_KEYRING", "1")
        .env_remove("MAYO_MODEL")
        .env_remove("MAYO_MODE")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    command
}

/// Corre `mayo` con una carpeta de datos propia y sin llavero.
pub fn mayo(home: &Path, project: &Path, args: &[&str]) -> Output {
    mayo_command(home, project, args).output().expect("mayo arranca")
}

pub fn stdout(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).into_owned()
}

pub fn stderr(output: &Output) -> String {
    String::from_utf8_lossy(&output.stderr).into_owned()
}

/// Los eventos que `mayo -p --json` escribió, uno por línea.
pub fn events(output: &Output) -> Vec<Value> {
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter_map(|line| serde_json::from_str(line).ok())
        .collect()
}

/// Los eventos de un tipo.
pub fn events_of<'a>(events: &'a [Value], kind: &str) -> Vec<&'a Value> {
    events.iter().filter(|event| event["type"] == kind).collect()
}

/// Por qué terminó el turno, según el último evento.
pub fn finish_reason(events: &[Value]) -> String {
    events
        .iter()
        .rev()
        .find(|event| event["type"] == "turn_finished")
        .and_then(|event| event["reason"].as_str())
        .unwrap_or("sin turn_finished")
        .to_owned()
}

/// Los cuerpos de las peticiones que recibió el «modelo», en orden.
pub async fn requests(server: &MockServer) -> Vec<Value> {
    server
        .received_requests()
        .await
        .expect("el servidor graba")
        .iter()
        .map(|request| serde_json::from_slice(&request.body).expect("JSON"))
        .collect()
}

/// El contenido de los mensajes `tool` de una petición.
pub fn tool_results(request: &Value) -> Vec<String> {
    request["messages"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|message| message["role"] == "tool")
        .filter_map(|message| message["content"].as_str().map(str::to_owned))
        .collect()
}
