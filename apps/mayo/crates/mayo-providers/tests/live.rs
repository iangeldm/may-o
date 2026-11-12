//! Los adaptadores contra los proveedores **de verdad**. No corren en
//! `cargo test`: gastan dinero o necesitan un servidor local. Se piden a mano:
//!
//! ```bash
//! # Lo que tenga clave (o servidor) corre; lo demás se salta y lo dice.
//! ANTHROPIC_API_KEY=… GEMINI_API_KEY=… OPENAI_API_KEY=… \
//!   cargo test -p mayo-providers --test live -- --ignored --nocapture --test-threads 1
//!
//! # Un servidor compatible con OpenAI (Ollama, LM Studio, OpenRouter…):
//! MAYO_LIVE_OPENAI_BASE_URL=http://localhost:11434/v1 MAYO_LIVE_OPENAI_MODEL=qwen2.5:3b \
//!   cargo test -p mayo-providers --test live -- --ignored --nocapture openai
//! ```
//!
//! Modelos: `MAYO_LIVE_ANTHROPIC_MODEL`, `MAYO_LIVE_GOOGLE_MODEL` y
//! `MAYO_LIVE_OPENAI_MODEL` (con valores de serie baratos).
//!
//! Por la cuenta de May-O (`mayo login` antes; la sesión se lee del llavero y
//! solo se aceptan modelos gratuitos, para no gastar créditos):
//!
//! ```bash
//! MAYO_LIVE_ACCOUNT_MODEL=openrouter:openrouter/free \
//!   cargo test -p mayo-providers --test live -- --ignored --nocapture cuenta
//! ```
//!
//! Cada proveedor pasa por lo mismo: texto en streaming con su consumo, una
//! llamada a herramienta con argumentos, varias llamadas en una respuesta, la
//! vuelta completa (resultados, uno de ellos con error, y respuesta final), y
//! una clave mala. Lo que se comprueba es el formato de cada API, no lo listo
//! que es el modelo: los avisos al modelo son tan directos como se puede.
#![allow(clippy::print_stdout)]

use std::sync::Arc;

use futures_util::StreamExt;
use mayo_core::Secrets;
use mayo_protocol::{Message, ModelEvent, Part, StopReason, ToolSpec, Usage};
use mayo_providers::anthropic::Anthropic;
use mayo_providers::google::Google;
use mayo_providers::openai::OpenAiCompat;
use mayo_providers::remote::Remote;
use mayo_providers::{
    Account, AuthSession, ModelRequest, Provider, ProviderError, SessionStore, find_provider,
    parse_model_id,
};
use serde_json::{Value, json};

fn env(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|value| !value.trim().is_empty())
}

struct Live {
    provider: Box<dyn Provider>,
    model: String,
    /// El mismo proveedor con una clave inventada (`None`: no usa clave).
    bad_key: Option<Box<dyn Provider>>,
}

fn base_url(id: &str) -> String {
    find_provider(id).expect("está en el catálogo").base_url.to_owned()
}

fn anthropic() -> Option<Live> {
    let key = env("ANTHROPIC_API_KEY")?;
    let url = base_url("anthropic");
    Some(Live {
        provider: Box::new(Anthropic::new(&url, key)),
        model: env("MAYO_LIVE_ANTHROPIC_MODEL").unwrap_or_else(|| "claude-haiku-5-5".into()),
        bad_key: Some(Box::new(Anthropic::new(&url, "sk-ant-clave-inventada"))),
    })
}

fn google() -> Option<Live> {
    let key = env("GEMINI_API_KEY").or_else(|| env("GOOGLE_API_KEY"))?;
    let url = base_url("google");
    Some(Live {
        provider: Box::new(Google::new(&url, key)),
        model: env("MAYO_LIVE_GOOGLE_MODEL").unwrap_or_else(|| "gemini-2.5-flash".into()),
        bad_key: Some(Box::new(Google::new(&url, "clave-inventada"))),
    })
}

fn openai() -> Option<Live> {
    // Un servidor propio (local o un agregador) o, si no, OpenAI con su clave.
    if let Some(url) = env("MAYO_LIVE_OPENAI_BASE_URL") {
        let key = env("MAYO_LIVE_OPENAI_API_KEY");
        let model = env("MAYO_LIVE_OPENAI_MODEL")?;
        let bad_key = key.is_some().then(|| {
            Box::new(OpenAiCompat::new("custom", &url, Some("clave-inventada".into())))
                as Box<dyn Provider>
        });
        return Some(Live {
            provider: Box::new(OpenAiCompat::new("custom", &url, key)),
            model,
            bad_key,
        });
    }
    let key = env("OPENAI_API_KEY")?;
    let url = base_url("openai");
    Some(Live {
        provider: Box::new(OpenAiCompat::new("openai", &url, Some(key))),
        model: env("MAYO_LIVE_OPENAI_MODEL").unwrap_or_else(|| "gpt-5-mini".into()),
        bad_key: Some(Box::new(OpenAiCompat::new("openai", &url, Some("sk-inventada".into())))),
    })
}

/// La sesión de la cuenta, en la misma entrada del llavero que usa `mayo`
/// (`crates/mayo/src/account.rs`): si se renueva, la nueva vuelve ahí.
#[derive(Debug)]
struct KeyringSession(Secrets);

const SESSION_KEY: &str = "account:session";

impl SessionStore for KeyringSession {
    fn load(&self) -> Option<AuthSession> {
        serde_json::from_str(&self.0.store().get(SESSION_KEY).ok()??).ok()
    }
    fn save(&self, session: &AuthSession) -> Result<(), String> {
        let raw = serde_json::to_string(session).map_err(|error| error.to_string())?;
        self.0.store().set(SESSION_KEY, &raw).map_err(|error| error.to_string())
    }
    fn clear(&self) -> Result<(), String> {
        self.0.store().delete(SESSION_KEY).map_err(|error| error.to_string())
    }
}

/// Una sesión inventada que no toca el llavero: para la «clave mala».
#[derive(Debug)]
struct FakeSession;

impl SessionStore for FakeSession {
    fn load(&self) -> Option<AuthSession> {
        Some(AuthSession {
            access_token: "token-inventado".into(),
            refresh_token: "renovacion-inventada".into(),
            expires_at: u64::MAX / 2,
            user: None,
        })
    }
    fn save(&self, _: &AuthSession) -> Result<(), String> {
        Ok(())
    }
    fn clear(&self) -> Result<(), String> {
        Ok(())
    }
}

/// Un modelo que no gasta créditos (el server tampoco los cobra: `spend.ts`).
fn is_free(model: &str) -> bool {
    model.ends_with(":free") || model == "openrouter/free"
}

fn account() -> Option<Live> {
    let id = env("MAYO_LIVE_ACCOUNT_MODEL")?;
    let (source, model) = parse_model_id(&id);
    assert!(is_free(model), "solo modelos gratuitos por la cuenta: {id}");
    let api_url =
        env("MAYO_API_URL").unwrap_or_else(|| mayo_core::config::DEFAULT_API_URL.to_owned());
    let secrets = Secrets::system(&|name| std::env::var(name).ok());
    let store = KeyringSession(secrets);
    if store.load().is_none() {
        println!("SALTADO cuenta: sin sesión en el llavero (corre `mayo login`)");
        return None;
    }
    let account = Arc::new(Account::new(&api_url, Arc::new(store)));
    let fake = Arc::new(Account::new(&api_url, Arc::new(FakeSession)));
    Some(Live {
        provider: Box::new(Remote::new(source, account)),
        model: model.to_owned(),
        bad_key: Some(Box::new(Remote::new(source, fake))),
    })
}

fn tools() -> Vec<ToolSpec> {
    let tool = |name: &str, description: &str, properties: Value, required: &[&str]| ToolSpec {
        name: name.to_owned(),
        description: description.to_owned(),
        input_schema: json!({
            "type": "object",
            "properties": properties,
            "required": required,
            "additionalProperties": false,
        }),
    };
    vec![
        tool(
            "fs_read",
            "Lee un archivo de texto del proyecto y devuelve su contenido.",
            json!({
                "path": { "type": "string", "description": "Ruta del archivo." },
                "limit": { "type": "integer", "description": "Cuántas líneas leer." },
            }),
            &["path"],
        ),
        tool(
            "fs_list",
            "Lista los archivos de una carpeta del proyecto.",
            json!({ "path": { "type": "string", "description": "Ruta de la carpeta." } }),
            &["path"],
        ),
    ]
}

const SYSTEM: &str = "Eres un agente de pruebas. Cuando se te pida usar una herramienta, úsala \
                      de inmediato con exactamente los argumentos indicados, sin preguntar.";

fn request(live: &Live, messages: Vec<Message>, with_tools: bool) -> ModelRequest {
    ModelRequest {
        model: live.model.clone(),
        system: Some(SYSTEM.to_owned()),
        messages,
        tools: if with_tools { tools() } else { Vec::new() },
        max_output_tokens: Some(1024),
    }
}

/// Lo que salió de una respuesta entera.
#[derive(Debug, Default)]
struct Reply {
    text: String,
    text_chunks: usize,
    reasoning: Vec<Part>,
    calls: Vec<Part>,
    starts: usize,
    usage: Option<Usage>,
    stop: Option<StopReason>,
}

async fn run(live: &Live, request: ModelRequest) -> Reply {
    let mut stream = live.provider.stream(request).await.expect("el proveedor acepta la petición");
    let mut reply = Reply::default();
    let mut signatures = std::collections::HashMap::new();
    while let Some(event) = stream.next().await {
        match event.expect("un evento válido") {
            ModelEvent::TextDelta { text } => {
                reply.text.push_str(&text);
                reply.text_chunks += 1;
            }
            ModelEvent::ReasoningDelta { text } => match reply.reasoning.last_mut() {
                Some(Part::Reasoning { text: last, signature: None }) => last.push_str(&text),
                _ => reply.reasoning.push(Part::Reasoning { text, signature: None }),
            },
            ModelEvent::ReasoningSignature { signature } => {
                if let Some(Part::Reasoning { signature: slot, .. }) = reply.reasoning.last_mut() {
                    *slot = Some(signature);
                }
            }
            ModelEvent::ToolCallStart { .. } => reply.starts += 1,
            ModelEvent::ToolCallDelta { .. } => {}
            ModelEvent::ToolCallSignature { id, signature } => {
                signatures.insert(id, signature);
            }
            ModelEvent::ToolCall { id, name, input } => {
                let signature = signatures.remove(&id);
                reply.calls.push(Part::ToolCall { id, name, input, signature });
            }
            ModelEvent::Usage { usage } => reply.usage = Some(usage),
            ModelEvent::Finish { reason } => reply.stop = Some(reason),
        }
    }
    reply
}

fn call_parts(part: &Part) -> (&str, &str, &Value) {
    match part {
        Part::ToolCall { id, name, input, .. } => (id, name, input),
        other => panic!("no es una llamada: {other:?}"),
    }
}

async fn streams_text_with_usage(live: &Live) {
    let reply = run(
        live,
        request(live, vec![Message::user("Cuenta del 1 al 15, un número por línea.")], false),
    )
    .await;
    println!("  texto: {} trozos, {:?}", reply.text_chunks, reply.usage);
    assert!(reply.text.contains("15"), "{:?}", reply.text);
    assert!(reply.text_chunks > 1, "llegó en un solo trozo: no es streaming");
    assert_eq!(reply.stop, Some(StopReason::End));
    let usage = reply.usage.expect("el proveedor informa el consumo");
    assert!(usage.context_tokens() > 0 && usage.output_tokens > 0, "{usage:?}");
}

async fn calls_one_tool(live: &Live) {
    let reply = run(
        live,
        request(
            live,
            vec![Message::user(
                "Usa la herramienta fs_read con path \"Cargo.toml\" y limit 5. No escribas nada más.",
            )],
            true,
        ),
    )
    .await;
    println!("  una llamada: {:?}", reply.calls);
    assert_eq!(reply.stop, Some(StopReason::ToolUse));
    assert_eq!(reply.calls.len(), 1, "{:?}", reply.calls);
    assert_eq!(reply.starts, 1, "se anuncia antes de tener los argumentos");
    let (id, name, input) = call_parts(&reply.calls[0]);
    assert!(!id.is_empty());
    assert_eq!(name, "fs_read");
    assert_eq!(input["path"], "Cargo.toml");
    assert_eq!(input["limit"], 5, "los números llegan como números: {input}");
}

/// Varias llamadas en una respuesta y la vuelta completa con sus resultados.
async fn round_trips_parallel_calls(live: &Live) {
    let ask = Message::user(
        "Haz estas dos llamadas a la vez, en la misma respuesta: fs_read con path \"a.txt\" y \
         fs_list con path \"src\". Después dime qué decía a.txt y qué pasó con src.",
    );
    let first = run(live, request(live, vec![ask.clone()], true)).await;
    println!("  en paralelo: {:?}", first.calls);
    assert_eq!(first.stop, Some(StopReason::ToolUse));
    let names: Vec<&str> = first.calls.iter().map(|call| call_parts(call).1).collect();
    assert!(names.contains(&"fs_read"), "{names:?}");
    if names.len() < 2 {
        // Hay modelos (sobre todo locales pequeños) que piden de una en una.
        println!("  AVISO: el modelo pidió una sola llamada; el formato de varias no se ejerció");
    } else {
        assert!(names.contains(&"fs_list"), "{names:?}");
        let ids: std::collections::HashSet<&str> =
            first.calls.iter().map(|call| call_parts(call).0).collect();
        assert_eq!(ids.len(), first.calls.len(), "cada llamada con su id");
    }

    // La respuesta del asistente vuelve tal cual (con su razonamiento y sus
    // firmas, que algunos proveedores exigen), y cada llamada con su resultado.
    let mut assistant = first.reasoning.clone();
    if !first.text.is_empty() {
        assistant.push(Part::Text { text: first.text.clone() });
    }
    assistant.extend(first.calls.iter().cloned());
    let results = first
        .calls
        .iter()
        .map(|call| {
            let (id, name, _) = call_parts(call);
            let (output, is_error) = if name == "fs_read" {
                (json!("     1\tla clave es PAPAYA-42\n"), false)
            } else {
                (json!("No pude listar src: no existe."), true)
            };
            Part::ToolResult {
                call_id: id.to_owned(),
                name: name.to_owned(),
                output,
                is_error,
                external: None,
                sensitive: None,
            }
        })
        .collect();
    let second = run(
        live,
        request(
            live,
            vec![ask, Message::assistant(assistant), Message::tool_results(results)],
            true,
        ),
    )
    .await;
    println!("  tras los resultados: {:?}", second.text);
    assert!(
        matches!(second.stop, Some(StopReason::End | StopReason::ToolUse)),
        "{:?}",
        second.stop
    );
    assert!(second.text.contains("PAPAYA-42"), "no leyó el resultado: {:?}", second.text);
}

/// Una llamada que no cabe en el tope de tokens de salida: la respuesta no
/// puede romperse (la entrada llega a medias, como texto, y el motor se lo
/// dice al modelo).
async fn survives_a_truncated_tool_call(live: &Live) {
    let mut request = request(
        live,
        vec![Message::user(
            "Usa fs_read con path igual a la palabra «registro» repetida 300 veces, separadas              por guiones. Hazlo ya, sin explicar nada.",
        )],
        true,
    );
    request.max_output_tokens = Some(40);
    let reply = run(live, request).await;
    println!("  cortada: {:?} · {:?}", reply.stop, reply.calls);
    // Hay modelos que gastan el tope pensando y no llegan a llamar: vale.
    assert!(
        matches!(reply.stop, Some(StopReason::MaxTokens | StopReason::ToolUse | StopReason::End)),
        "{:?}",
        reply.stop
    );
    for call in &reply.calls {
        let (_, _, input) = call_parts(call);
        assert!(input.is_object() || input.is_string(), "{input}");
    }
}

async fn rejects_a_bad_key(live: &Live) {
    let Some(bad) = &live.bad_key else {
        println!("  clave mala: este servidor no usa clave; no aplica");
        return;
    };
    let error = match bad.stream(request(live, vec![Message::user("hola")], false)).await {
        Ok(_) => panic!("una clave inventada no debería valer"),
        Err(error) => error,
    };
    println!("  clave mala: {error}");
    assert!(matches!(&error, ProviderError::Http { status: 400 | 401 | 403, .. }), "{error:?}");
    assert!(!error.is_retryable(), "una clave mala no se reintenta");
    assert!(!error.to_string().contains("inventada"), "la clave no sale en el error");
}

async fn lists_models(live: &Live) {
    let models = live.provider.list_models().await.expect("lista los modelos");
    println!("  modelos: {}", models.len());
    assert!(!models.is_empty());
}

async fn suite(name: &str, live: Option<Live>) {
    let Some(live) = live else {
        println!(
            "SALTADO {name}: sin clave ni servidor configurado (mira la cabecera del archivo)"
        );
        return;
    };
    println!("{name} · {}", live.model);
    lists_models(&live).await;
    streams_text_with_usage(&live).await;
    calls_one_tool(&live).await;
    round_trips_parallel_calls(&live).await;
    survives_a_truncated_tool_call(&live).await;
    rejects_a_bad_key(&live).await;
    println!("OK {name}");
}

#[tokio::test]
#[ignore = "llama a Anthropic de verdad: necesita ANTHROPIC_API_KEY"]
async fn anthropic_de_verdad() {
    suite("anthropic", anthropic()).await;
}

#[tokio::test]
#[ignore = "llama a Google de verdad: necesita GEMINI_API_KEY"]
async fn google_de_verdad() {
    suite("google", google()).await;
}

#[tokio::test]
#[ignore = "llama a un servidor compatible con OpenAI de verdad: OPENAI_API_KEY o MAYO_LIVE_OPENAI_*"]
async fn openai_compatible_de_verdad() {
    suite("openai-compatible", openai()).await;
}

#[tokio::test]
#[ignore = "llama a un modelo gratuito por la cuenta de May-O: mayo login y MAYO_LIVE_ACCOUNT_MODEL"]
async fn cuenta_de_verdad() {
    suite("cuenta", account()).await;
}
