use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Context as _;
use mayo_agent::{
    DEFAULT_MAX_CONTINUATIONS, DEFAULT_MAX_STEPS, DEFAULT_MAX_TOOL_CALLS, DEFAULT_TOOL_TIMEOUT,
    EngineHandle, EngineOptions,
};
use mayo_core::{Config, Home, Overrides, Secrets, process_env};
use mayo_permissions::{PermissionRule, RuleAction};
use mayo_protocol::PermissionMode;
use mayo_providers::{ProviderError, Resolved};
use mayo_store::Store;

/// Todo lo que un comando necesita, leído una vez al arrancar.
#[derive(Debug)]
pub struct Context {
    pub home: Home,
    pub cwd: PathBuf,
    pub config: Config,
    pub secrets: Secrets,
    pub mode: PermissionMode,
    pub rules: Vec<PermissionRule>,
}

/// Las reglas de `config.toml` ya validadas. Una regla mal escrita detiene
/// el arranque: ignorarla en silencio podría dejar pasar lo que se quiso negar.
fn permission_rules(config: &Config) -> anyhow::Result<Vec<PermissionRule>> {
    config
        .permissions
        .iter()
        .map(|rule| {
            let action = match rule.action.trim().to_lowercase().as_str() {
                "allow" | "permitir" => RuleAction::Allow,
                "ask" | "preguntar" => RuleAction::Ask,
                "deny" | "negar" => RuleAction::Deny,
                other => anyhow::bail!(
                    "config.toml: la regla de permisos de «{}» tiene action = \"{other}\"; \
                     usa allow, ask o deny",
                    rule.permission
                ),
            };
            if rule.permission.trim().is_empty() {
                anyhow::bail!(
                    "config.toml: una regla de permisos no dice a qué `permission` aplica"
                );
            }
            Ok(PermissionRule::new(rule.permission.trim(), &rule.pattern, action))
        })
        .collect()
}

impl Context {
    pub fn load(model: Option<String>, mode: Option<String>) -> anyhow::Result<Self> {
        let home = Home::resolve(&process_env)?;
        home.ensure()?;
        mayo_core::log::init(&home, &process_env)?;
        let cwd = std::env::current_dir().context("no pude leer la carpeta actual")?;
        let config = Config::load(&home, &cwd, &process_env, &Overrides { model, mode })?;
        let mode = match config.mode.as_deref() {
            None => PermissionMode::Manual,
            Some(text) => PermissionMode::parse(text)
                .with_context(|| format!("el modo «{text}» no existe: usa manual o auto"))?,
        };
        let rules = permission_rules(&config)?;
        Ok(Self { home, cwd, config, secrets: Secrets::system(&process_env), mode, rules })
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
        // Sin clave propia, por la cuenta de May-O (si hay sesión guardada).
        let account = crate::account::account(self);
        move |id: &str| {
            let account = account.session().is_some().then(|| account.clone());
            mayo_providers::resolve_with_account(
                id,
                |provider| config.base_url(provider).map(str::to_owned),
                |provider| secrets.provider_key(provider, &process_env).map(|(key, _)| key),
                account,
            )
        }
    }

    /// `interactive`: ¿hay una persona que pueda aprobar permisos?
    pub fn spawn_engine(
        &self,
        continue_last: bool,
        interactive: bool,
    ) -> anyhow::Result<EngineHandle> {
        let seconds = |value: u64| std::time::Duration::from_secs(value.max(1));
        let defaults = EngineOptions::new(self.project_dir());
        Ok(mayo_agent::spawn(
            self.open_store()?,
            Arc::new(self.resolver()),
            EngineOptions {
                model: self.config.model.clone(),
                aux_model: self.config.aux_model.clone(),
                max_output_tokens: self.config.max_output_tokens,
                continue_last,
                rules: self.rules.clone(),
                mode: self.mode,
                interactive,
                max_steps: self.config.max_steps.unwrap_or(DEFAULT_MAX_STEPS),
                max_tool_calls: self.config.max_tool_calls.unwrap_or(DEFAULT_MAX_TOOL_CALLS),
                max_continuations: self
                    .config
                    .max_continuations
                    .unwrap_or(DEFAULT_MAX_CONTINUATIONS),
                turn_timeout: self.config.turn_timeout_secs.map(seconds),
                tool_timeout: self.config.tool_timeout_secs.map_or(DEFAULT_TOOL_TIMEOUT, seconds),
                context_window: self.config.context_window,
                auto_compact: self.config.auto_compact.unwrap_or(true),
                verify: self.config.verify.unwrap_or(true),
                // Las salidas enormes van enteras a `<home>/data/spill`.
                tool_context: defaults.tool_context.clone().with_spill(self.home.spill_dir()),
                ..defaults
            },
        ))
    }

    pub async fn run_tui(&self, continue_last: bool) -> anyhow::Result<()> {
        let EngineHandle { commands, events, task } = self.spawn_engine(continue_last, true)?;
        let options = mayo_tui::Options {
            cwd: self.cwd.clone(),
            theme: self.config.theme.clone(),
            mouse: self.config.mouse.unwrap_or(false),
            home: self.home.clone(),
            services: Some(std::sync::Arc::new(crate::tui_services::TuiServices::new(self))),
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
