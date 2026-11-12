//! Los proveedores que `mayo` sabe llamar y cómo se llega de
//! "proveedor:modelo" a un [`Provider`] listo.

use std::sync::Arc;

use crate::SharedProvider;
use crate::account::SharedAccount;
use crate::anthropic::Anthropic;
use crate::error::ProviderError;
use crate::google::Google;
use crate::openai::OpenAiCompat;
use crate::remote::Remote;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// Muchos modelos de muchas casas (OpenRouter).
    Gateway,
    /// Una casa, con tu clave.
    Cloud,
    /// En tu equipo: sin clave.
    Local,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Api {
    Anthropic,
    Google,
    OpenAiCompat,
}

#[derive(Debug, Clone, Copy)]
pub struct ProviderInfo {
    pub id: &'static str,
    pub name: &'static str,
    pub kind: Kind,
    pub api: Api,
    pub base_url: &'static str,
    /// Dónde se saca una clave.
    pub key_url: Option<&'static str>,
}

const fn cloud(
    id: &'static str,
    name: &'static str,
    base_url: &'static str,
    key_url: &'static str,
) -> ProviderInfo {
    ProviderInfo {
        id,
        name,
        kind: Kind::Cloud,
        api: Api::OpenAiCompat,
        base_url,
        key_url: Some(key_url),
    }
}

const fn local(id: &'static str, name: &'static str, base_url: &'static str) -> ProviderInfo {
    ProviderInfo { id, name, kind: Kind::Local, api: Api::OpenAiCompat, base_url, key_url: None }
}

pub const PROVIDERS: &[ProviderInfo] = &[
    ProviderInfo {
        id: "openrouter",
        name: "OpenRouter",
        kind: Kind::Gateway,
        api: Api::OpenAiCompat,
        base_url: "https://openrouter.ai/api/v1",
        key_url: Some("https://openrouter.ai/keys"),
    },
    ProviderInfo {
        id: "anthropic",
        name: "Anthropic",
        kind: Kind::Cloud,
        api: Api::Anthropic,
        base_url: "https://api.anthropic.com/v1",
        key_url: Some("https://console.anthropic.com/settings/keys"),
    },
    cloud("openai", "OpenAI", "https://api.openai.com/v1", "https://platform.openai.com/api-keys"),
    ProviderInfo {
        id: "google",
        name: "Google",
        kind: Kind::Cloud,
        api: Api::Google,
        base_url: "https://generativelanguage.googleapis.com/v1beta",
        key_url: Some("https://aistudio.google.com/apikey"),
    },
    cloud("groq", "Groq", "https://api.groq.com/openai/v1", "https://console.groq.com/keys"),
    cloud(
        "deepseek",
        "DeepSeek",
        "https://api.deepseek.com/v1",
        "https://platform.deepseek.com/api_keys",
    ),
    cloud("mistral", "Mistral", "https://api.mistral.ai/v1", "https://console.mistral.ai/api-keys"),
    cloud("xai", "xAI", "https://api.x.ai/v1", "https://console.x.ai"),
    local("ollama", "Ollama", "http://localhost:11434/v1"),
    local("lmstudio", "LM Studio", "http://localhost:1234/v1"),
    local("llamacpp", "llama.cpp", "http://localhost:8080/v1"),
    local("vllm", "vLLM", "http://localhost:8000/v1"),
    local("custom", "Otro compatible con OpenAI", "http://localhost:8000/v1"),
];

pub fn find_provider(id: &str) -> Option<&'static ProviderInfo> {
    PROVIDERS.iter().find(|provider| provider.id == id)
}

/// "anthropic:claude-x" → ("anthropic", "claude-x"). Corta en el primer `:`;
/// sin proveedor (o si lo de antes lleva `/`, como `google/gemma:free`) es
/// un modelo de OpenRouter.
pub fn parse_model_id(id: &str) -> (&str, &str) {
    match id.split_once(':') {
        Some((source, model)) if !source.contains('/') => (source, model),
        _ => ("openrouter", id),
    }
}

/// Cuántos tokens caben en el contexto de un modelo, a ojo: por familia, y
/// tirando a poco (compactar antes de tiempo solo cuesta un resumen; pasarse
/// es un error del proveedor). `context_window` en `config.toml` manda.
pub fn context_window(source: &str, model: &str) -> u64 {
    let name = model.to_lowercase();
    let has = |needle: &str| name.contains(needle);
    if has("gemini") {
        1_000_000
    } else if has("claude") || has("gpt-5") || has("gpt-4.1") || has("o3") || has("o4") {
        200_000
    } else if find_provider(source).is_some_and(|info| info.kind == Kind::Local) {
        // Los servidores locales suelen arrancar con ventanas pequeñas.
        32_000
    } else {
        128_000
    }
}

#[derive(Debug, Clone)]
pub struct Resolved {
    pub provider: SharedProvider,
    /// El id completo, "proveedor:modelo".
    pub id: String,
    pub source: &'static str,
    pub model: String,
}

/// Arma el proveedor de un modelo. `base_url` y `key` vienen de la
/// configuración y de los secretos de quien llama: esta capa no los lee.
pub fn resolve(
    id: &str,
    base_url: impl Fn(&str) -> Option<String>,
    key: impl Fn(&str) -> Option<String>,
) -> Result<Resolved, ProviderError> {
    resolve_with_account(id, base_url, key, None)
}

/// Como [`resolve`], con tres caminos (como el CLI de TypeScript y el
/// escritorio): local (directo, sin clave) · clave propia (directo al
/// proveedor) · si no, con la cuenta de May-O (por May-O Server: su clave y
/// tu límite de gasto). La sesión se revisa al llamar, no aquí.
pub fn resolve_with_account(
    id: &str,
    base_url: impl Fn(&str) -> Option<String>,
    key: impl Fn(&str) -> Option<String>,
    account: Option<SharedAccount>,
) -> Result<Resolved, ProviderError> {
    let (source, model) = parse_model_id(id.trim());
    if model.is_empty() {
        return Err(ProviderError::Config(format!("«{id}» no es un modelo.")));
    }
    let info = find_provider(source).ok_or_else(|| {
        ProviderError::Config(format!(
            "No conozco el proveedor «{source}». Los que hay: {}.",
            PROVIDERS.iter().map(|provider| provider.id).collect::<Vec<_>>().join(", ")
        ))
    })?;
    let api_key = key(info.id);
    if api_key.is_none() && info.kind != Kind::Local {
        if let Some(account) = account {
            return Ok(Resolved {
                provider: Arc::new(Remote::new(info.id, account)),
                id: format!("{}:{model}", info.id),
                source: info.id,
                model: model.to_owned(),
            });
        }
        return Err(ProviderError::Config(format!(
            "No hay clave de {}: entra con `mayo login`, guárdala con `mayo providers set {}` o define {}_API_KEY.",
            info.name,
            info.id,
            info.id.to_uppercase()
        )));
    }
    Ok(Resolved {
        provider: build(info, base_url(info.id), api_key),
        id: format!("{}:{model}", info.id),
        source: info.id,
        model: model.to_owned(),
    })
}

/// El proveedor sin modelo (para listar los que tiene).
pub fn build(
    info: &ProviderInfo,
    base_url: Option<String>,
    api_key: Option<String>,
) -> SharedProvider {
    let base_url = base_url.unwrap_or_else(|| info.base_url.to_owned());
    match info.api {
        Api::Anthropic => Arc::new(Anthropic::new(base_url, api_key.unwrap_or_default())),
        Api::Google => Arc::new(Google::new(base_url, api_key.unwrap_or_default())),
        Api::OpenAiCompat => Arc::new(OpenAiCompat::new(info.id, base_url, api_key)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parte_el_id_del_modelo() {
        assert_eq!(parse_model_id("anthropic:claude-x"), ("anthropic", "claude-x"));
        assert_eq!(parse_model_id("ollama:qwen3:8b"), ("ollama", "qwen3:8b"));
        assert_eq!(parse_model_id("google/gemma-4:free"), ("openrouter", "google/gemma-4:free"));
        assert_eq!(parse_model_id("anthropic/claude-x"), ("openrouter", "anthropic/claude-x"));
    }

    #[test]
    fn estima_la_ventana_de_contexto_por_familia() {
        assert_eq!(context_window("google", "gemini-3-pro"), 1_000_000);
        assert_eq!(context_window("anthropic", "claude-sonnet-5-5"), 200_000);
        assert_eq!(context_window("openrouter", "anthropic/claude-x"), 200_000);
        assert_eq!(context_window("ollama", "qwen3:8b"), 32_000);
        assert_eq!(context_window("groq", "llama-x"), 128_000);
    }

    #[test]
    fn los_ids_del_catalogo_son_unicos() {
        let mut ids: Vec<_> = PROVIDERS.iter().map(|provider| provider.id).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), PROVIDERS.len());
    }

    #[test]
    fn resuelve_con_clave_y_local_sin_ella() {
        let none = |_: &str| None;
        let resolved = resolve("anthropic:claude-x", none, |_| Some("k".into())).expect("resuelve");
        assert_eq!((resolved.source, resolved.model.as_str()), ("anthropic", "claude-x"));
        assert_eq!(resolved.provider.id(), "anthropic");

        let resolved = resolve("ollama:qwen3:8b", none, none).expect("local sin clave");
        assert_eq!(resolved.id, "ollama:qwen3:8b");
    }

    #[test]
    fn los_errores_dicen_que_hacer() {
        let none = |_: &str| None;
        let error = resolve("openai:gpt-x", none, none).expect_err("sin clave");
        assert!(error.to_string().contains("mayo providers set openai"));
        assert!(error.to_string().contains("OPENAI_API_KEY"));
        assert!(!error.is_retryable());

        let error = resolve("nadie:x", none, none).expect_err("desconocido");
        assert!(error.to_string().contains("No conozco el proveedor «nadie»"));
        assert!(resolve("anthropic:", none, |_| Some("k".into())).is_err());
    }
}
