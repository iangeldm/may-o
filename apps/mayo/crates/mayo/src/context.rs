use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Context as _;
use mayo_agent::{EngineHandle, EngineOptions, RetryPolicy};
use mayo_core::{Config, Home, Overrides, Secrets, process_env};
use mayo_providers::{ProviderError, Resolved};
use mayo_store::Store;

/// Todo lo que un comando necesita, leído una vez al arrancar.
#[derive(Debug)]
pub struct Context {
    pub home: Home,
    pub cwd: PathBuf,
    pub config: Config,
    pub secrets: Secrets,
}

impl Context {
    pub fn load(model: Option<String>) -> anyhow::Result<Self> {
        let home = Home::resolve(&process_env)?;
        home.ensure()?;
        mayo_core::log::init(&home, &process_env)?;
        let cwd = std::env::current_dir().context("no pude leer la carpeta actual")?;
        let config = Config::load(&home, &cwd, &process_env, &Overrides { model })?;
        Ok(Self { home, cwd, config, secrets: Secrets::system(&process_env) })
    }

    pub fn project_dir(&self) -> String {
        self.cwd.to_string_lossy().into_owned()
    }

    pub fn open_store(&self) -> anyhow::Result<Arc<Store>> {
        let path = self.home.db_file();
        let store =
            Store::open(&path).with_context(|| format!("no pude abrir {}", path.display()))?;
        Ok(Arc::new(store))
    }

    /// "proveedor:modelo" → proveedor listo, con la URL y la clave de esta persona.
    pub fn resolver(&self) -> impl Fn(&str) -> Result<Resolved, ProviderError> + use<> {
        let config = self.config.clone();
        let secrets = self.secrets.clone();
        move |id: &str| {
            mayo_providers::resolve(
                id,
                |provider| config.base_url(provider).map(str::to_owned),
                |provider| secrets.provider_key(provider, &process_env).map(|(key, _)| key),
            )
        }
    }

    pub fn spawn_engine(&self, continue_last: bool) -> anyhow::Result<EngineHandle> {
        Ok(mayo_agent::spawn(
            self.open_store()?,
            Arc::new(self.resolver()),
            EngineOptions {
                project_dir: self.project_dir(),
                model: self.config.model.clone(),
                max_output_tokens: self.config.max_output_tokens,
                continue_last,
                retry: RetryPolicy::default(),
            },
        ))
    }

    pub async fn run_tui(&self, continue_last: bool) -> anyhow::Result<()> {
        let EngineHandle { commands, events, task } = self.spawn_engine(continue_last)?;
        let options = mayo_tui::Options {
            cwd: self.cwd.clone(),
            theme: self.config.theme.clone(),
            home: self.home.clone(),
        };
        let result = mayo_tui::run(commands, events, options).await;
        // La TUI ya mandó `Shutdown`; el motor termina de guardar.
        let _ = tokio::time::timeout(std::time::Duration::from_secs(2), task).await;
        result
    }

    pub fn print_sessions(&self) -> anyhow::Result<()> {
        let threads = self.open_store()?.list_threads(Some(&self.project_dir()), 50)?;
        if threads.is_empty() {
            println!("No hay conversaciones guardadas en esta carpeta.");
        }
        for thread in threads {
            println!("{}  {}", thread.id, thread.title.as_deref().unwrap_or("(sin título)"));
        }
        Ok(())
    }
}
