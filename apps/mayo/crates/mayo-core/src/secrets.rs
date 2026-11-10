use std::collections::HashMap;
use std::fmt::Debug;
use std::sync::{Arc, Mutex};

use crate::Env;
use crate::error::CoreError;

/// Dónde se guardan las claves. Nunca en `config.toml`, ni en registros.
pub trait SecretStore: Send + Sync + Debug {
    fn get(&self, key: &str) -> Result<Option<String>, CoreError>;
    fn set(&self, key: &str, value: &str) -> Result<(), CoreError>;
    fn delete(&self, key: &str) -> Result<(), CoreError>;
    /// Para `mayo doctor`.
    fn name(&self) -> &'static str;
}

/// El llavero del sistema (Credential Manager, Keychain, Secret Service).
#[derive(Debug, Default)]
pub struct KeyringStore;

const SERVICE: &str = "mayo-v2";

impl KeyringStore {
    fn entry(key: &str) -> Result<keyring::Entry, CoreError> {
        keyring::Entry::new(SERVICE, key).map_err(|error| CoreError::Secrets(error.to_string()))
    }
}

impl SecretStore for KeyringStore {
    fn get(&self, key: &str) -> Result<Option<String>, CoreError> {
        match Self::entry(key)?.get_password() {
            Ok(value) => Ok(Some(value)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(error) => Err(CoreError::Secrets(error.to_string())),
        }
    }

    fn set(&self, key: &str, value: &str) -> Result<(), CoreError> {
        Self::entry(key)?.set_password(value).map_err(|error| CoreError::Secrets(error.to_string()))
    }

    fn delete(&self, key: &str) -> Result<(), CoreError> {
        match Self::entry(key)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(error) => Err(CoreError::Secrets(error.to_string())),
        }
    }

    fn name(&self) -> &'static str {
        "llavero del sistema"
    }
}

/// En memoria: para tests y para `MAYO_NO_KEYRING=1` (contenedores), donde
/// las claves solo llegan por variables de entorno.
#[derive(Debug, Default)]
pub struct MemoryStore(Mutex<HashMap<String, String>>);

impl MemoryStore {
    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, String>> {
        self.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

impl SecretStore for MemoryStore {
    fn get(&self, key: &str) -> Result<Option<String>, CoreError> {
        Ok(self.lock().get(key).cloned())
    }

    fn set(&self, key: &str, value: &str) -> Result<(), CoreError> {
        self.lock().insert(key.to_owned(), value.to_owned());
        Ok(())
    }

    fn delete(&self, key: &str) -> Result<(), CoreError> {
        self.lock().remove(key);
        Ok(())
    }

    fn name(&self) -> &'static str {
        "memoria (sin llavero)"
    }
}

/// Las claves de los proveedores: la variable de entorno gana al llavero.
#[derive(Debug, Clone)]
pub struct Secrets {
    store: Arc<dyn SecretStore>,
}

impl Secrets {
    pub fn new(store: Arc<dyn SecretStore>) -> Self {
        Self { store }
    }

    /// El llavero del sistema, salvo `MAYO_NO_KEYRING=1`.
    pub fn system(env: Env<'_>) -> Self {
        if env("MAYO_NO_KEYRING").is_some_and(|value| value != "0") {
            Self::new(Arc::new(MemoryStore::default()))
        } else {
            Self::new(Arc::new(KeyringStore))
        }
    }

    pub fn store(&self) -> &dyn SecretStore {
        self.store.as_ref()
    }

    /// La clave de un proveedor y de dónde salió, o `None`.
    pub fn provider_key(&self, provider: &str, env: Env<'_>) -> Option<(String, KeySource)> {
        for name in env_names(provider) {
            if let Some(value) = env(&name) {
                return Some((value, KeySource::Env(name)));
            }
        }
        match self.store.get(&provider_entry(provider)) {
            Ok(Some(value)) => Some((value, KeySource::Keyring)),
            Ok(None) => None,
            Err(error) => {
                tracing::warn!(%error, provider, "no pude leer el llavero");
                None
            }
        }
    }

    pub fn set_provider_key(&self, provider: &str, key: &str) -> Result<(), CoreError> {
        self.store.set(&provider_entry(provider), key)
    }

    pub fn delete_provider_key(&self, provider: &str) -> Result<(), CoreError> {
        self.store.delete(&provider_entry(provider))
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum KeySource {
    Env(String),
    Keyring,
}

fn provider_entry(provider: &str) -> String {
    format!("provider:{provider}")
}

/// Las variables que se miran para un proveedor, en orden.
pub fn env_names(provider: &str) -> Vec<String> {
    let upper = provider.to_uppercase().replace('-', "_");
    let mut names = vec![format!("{upper}_API_KEY")];
    if provider == "google" {
        names.push("GEMINI_API_KEY".to_owned());
        names.push("GOOGLE_GENERATIVE_AI_API_KEY".to_owned());
    }
    names
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn la_variable_de_entorno_gana_al_llavero() {
        let secrets = Secrets::new(Arc::new(MemoryStore::default()));
        assert_eq!(secrets.provider_key("openai", &|_| None), None);

        secrets.set_provider_key("openai", "del-llavero").expect("guarda");
        assert_eq!(
            secrets.provider_key("openai", &|_| None),
            Some(("del-llavero".to_owned(), KeySource::Keyring))
        );

        let env = |name: &str| (name == "OPENAI_API_KEY").then(|| "de-entorno".to_owned());
        assert_eq!(
            secrets.provider_key("openai", &env),
            Some(("de-entorno".to_owned(), KeySource::Env("OPENAI_API_KEY".to_owned())))
        );

        secrets.delete_provider_key("openai").expect("borra");
        assert_eq!(secrets.provider_key("openai", &|_| None), None);
    }

    #[test]
    fn google_acepta_gemini_api_key() {
        let secrets = Secrets::new(Arc::new(MemoryStore::default()));
        let env = |name: &str| (name == "GEMINI_API_KEY").then(|| "g".to_owned());
        assert_eq!(secrets.provider_key("google", &env).map(|(key, _)| key).as_deref(), Some("g"));
    }

    #[test]
    fn sin_llavero_usa_memoria() {
        let secrets = Secrets::system(&|name| (name == "MAYO_NO_KEYRING").then(|| "1".to_owned()));
        assert_eq!(secrets.store().name(), "memoria (sin llavero)");
    }
}
