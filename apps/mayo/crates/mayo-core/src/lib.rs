//! Lo que comparten todas las piezas de `mayo` y no es del agente: dónde
//! viven los datos, la configuración en capas, los secretos y el registro.

pub mod config;
pub mod error;
pub mod log;
pub mod paths;
pub mod redact;
pub mod secrets;

pub use config::{
    AllowPrivateConfig, Config, NetworkConfig, Overrides, ProviderConfig, RuleConfig, ShellConfig,
};
pub use error::CoreError;
pub use paths::Home;
pub use secrets::{MemoryStore, SecretStore, Secrets};

/// De dónde se leen las variables de entorno (los tests pasan las suyas).
pub type Env<'a> = &'a dyn Fn(&str) -> Option<String>;

/// Las variables del proceso; vacías cuentan como ausentes.
pub fn process_env(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|value| !value.trim().is_empty())
}
