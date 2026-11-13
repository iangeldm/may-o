use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Context as _;
use mayo_agent::{
    DEFAULT_MAX_CONTINUATIONS, DEFAULT_MAX_STEPS, DEFAULT_MAX_TOOL_CALLS, DEFAULT_TOOL_TIMEOUT,
    EngineHandle, EngineOptions,
};
use mayo_core::secrets::env_names;
use mayo_core::{AllowPrivateConfig, Config, Home, Overrides, Secrets, process_env};
use mayo_permissions::net::{AllowPrivate, RawPrivateEntry};
use mayo_permissions::secrets::{Coverage, SecretSet, is_secret_name};
use mayo_permissions::{PermissionRule, RuleAction};
use mayo_protocol::PermissionMode;
use mayo_providers::{PROVIDERS, ProviderError, Resolved, SessionStore};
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
    /// Los valores secretos que se ocultan en toda salida de herramienta.
    pub secret_set: Arc<SecretSet>,
    /// `[network] allow_private`, ya validado.
    pub allow_private: Arc<AllowPrivate>,
}

/// La ruta real (sigue enlaces); si no se puede, la que hay.
fn real_path(path: &std::path::Path) -> String {
    let real = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let text = real.to_string_lossy();
    text.strip_prefix(r"\\?\").unwrap_or(&text).to_owned()
}

/// Las variables del proceso (nombre, valor); las vacías no cuentan.
pub fn env_snapshot() -> Vec<(String, String)> {
    std::env::vars_os()
        .filter_map(|(name, value)| Some((name.into_string().ok()?, value.into_string().ok()?)))
        .filter(|(_, value)| !value.trim().is_empty())
        .collect()
}

/// Una variable por nombre; en Windows sin distinguir mayúsculas (la
/// variable puede llamarse `Path`). Devuelve el nombre original.
pub fn env_lookup<'a>(vars: &'a [(String, String)], name: &str) -> Option<&'a (String, String)> {
    vars.iter()
        .find(|(key, _)| if cfg!(windows) { key.eq_ignore_ascii_case(name) } else { key == name })
}

/// El `SecretSet` (`docs/FASE5.md` §1.7, punto 3), en orden de prioridad:
/// las claves de proveedor (entorno y llavero), la sesión de la cuenta, las
/// `MAYO_*` con nombre de secreto y, al final, `pass_env` con nombre de
/// secreto en su orden. Solo nombres en el registro, nunca valores.
pub fn secret_set(config: &Config, secrets: &Secrets, vars: &[(String, String)]) -> SecretSet {
    let mut values = Vec::new();
    for provider in PROVIDERS {
        for name in env_names(provider.id) {
            if let Some((name, value)) = env_lookup(vars, &name) {
                values.push((name.clone(), value.clone()));
            }
        }
        // Sin entorno: solo el llavero.
        if let Some((key, _)) = secrets.provider_key(provider.id, &|_| None) {
            values.push((format!("clave de {} (llavero)", provider.name), key));
        }
    }
    if let Some(session) = crate::account::KeyringSession(secrets.clone()).load() {
        values.push(("sesión de May-O".to_owned(), session.access_token));
        values.push(("sesión de May-O (renovación)".to_owned(), session.refresh_token));
    }
    for (name, value) in vars {
        if name.to_ascii_uppercase().starts_with("MAYO_") && is_secret_name(name) {
            values.push((name.clone(), value.clone()));
        }
    }
    for name in &config.shell.pass_env {
        if is_secret_name(name)
            && let Some((name, value)) = env_lookup(vars, name)
        {
            values.push((name.clone(), value.clone()));
        }
    }
    let set = SecretSet::new(values);
    for (name, coverage) in set.coverage() {
        match coverage {
            Coverage::AllForms => {}
            Coverage::LiteralOnly(limit) => {
                tracing::warn!(name, ?limit, "secreto oculto solo en su forma literal");
            }
            Coverage::Omitted(limit) => {
                tracing::warn!(name, ?limit, "secreto que no se oculta");
            }
        }
    }
    set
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

/// `[network] allow_private` validado (`docs/FASE5.md` §1.2). Una entrada
/// mal escrita detiene el arranque: autorizar de más no se adivina.
pub fn allow_private(config: &Config) -> anyhow::Result<AllowPrivate> {
    let raw: Vec<RawPrivateEntry> = config
        .network
        .allow_private
        .iter()
        .map(|entry| match entry {
            AllowPrivateConfig::Address(text) => RawPrivateEntry::Address(text.clone()),
            AllowPrivateConfig::Name { host, port, ips } => {
                RawPrivateEntry::Name { host: host.clone(), port: *port, ips: ips.clone() }
            }
        })
        .collect();
    AllowPrivate::parse(&raw).map_err(|why| anyhow::anyhow!("config.toml: {why}"))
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
        let secrets = Secrets::system(&process_env);
        let secret_set = Arc::new(secret_set(&config, &secrets, &env_snapshot()));
        let allow_private = Arc::new(allow_private(&config)?);
        Ok(Self { home, cwd, config, secrets, mode, rules, secret_set, allow_private })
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
                allow_private: self.allow_private.clone(),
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
                tool_context: defaults
                    .tool_context
                    .clone()
                    .with_spill(self.home.spill_dir())
                    .with_secrets(self.secret_set.clone(), self.config.shell.pass_env.clone())
                    // La ruta real: con `MAYO_HOME` fuera del sitio estándar,
                    // la hardline solo la conoce así (A39).
                    .with_data_home(&real_path(self.home.root())),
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

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use mayo_core::MemoryStore;
    use mayo_providers::AuthSession;

    use super::*;

    fn vars(list: &[(&str, &str)]) -> Vec<(String, String)> {
        list.iter().map(|(name, value)| ((*name).to_owned(), (*value).to_owned())).collect()
    }

    /// A35/A36: una entrada de `allow_private` mal escrita detiene el arranque.
    #[test]
    fn allow_private_se_valida_al_cargar() {
        use mayo_core::{AllowPrivateConfig, NetworkConfig};
        let with = |entries: Vec<AllowPrivateConfig>| Config {
            network: NetworkConfig { allow_private: entries },
            ..Config::default()
        };
        let ok = allow_private(&with(vec![AllowPrivateConfig::Address("localhost:5173".into())]))
            .expect("válida");
        assert_eq!(ok.entries.len(), 1);
        for bad in [
            AllowPrivateConfig::Address("0.0.0.0:8080".into()),
            AllowPrivateConfig::Name { host: "intranet.lan".into(), port: 443, ips: vec![] },
            AllowPrivateConfig::Name {
                host: "intranet.lan".into(),
                port: 443,
                ips: vec!["0.0.0.0/0".into()],
            },
        ] {
            let error = allow_private(&with(vec![bad.clone()])).expect_err("inválida");
            assert!(error.to_string().contains("allow_private"), "{bad:?}: {error}");
        }
    }

    #[test]
    fn el_secret_set_junta_claves_sesion_y_pass_env_en_orden() {
        let secrets = Secrets::new(Arc::new(MemoryStore::default()));
        secrets.set_provider_key("anthropic", "sk-ant-del-llavero-0123").expect("guarda");
        crate::account::KeyringSession(secrets.clone())
            .save(&AuthSession {
                access_token: "acceso-0123456789".into(),
                refresh_token: "renueva-0123456789".into(),
                expires_at: 0,
                user: None,
            })
            .expect("guarda");
        let mut config = Config::default();
        config.shell.pass_env =
            vec!["GITHUB_TOKEN".into(), "NODE_OPTIONS".into(), "NO_EXISTE_TOKEN".into()];
        let env = vars(&[
            ("OPENAI_API_KEY", "sk-proj-de-entorno-0123"),
            ("GITHUB_TOKEN", "ghp_de-pass-env-0123"),
            ("NODE_OPTIONS", "--max-old-space-size=4096"),
            ("MAYO_LIVE_OPENAI_API_KEY", "clave-de-pruebas-0123"),
            ("MAYO_HOME", "/tmp/mayo-home-largo"),
            ("ANTHROPIC_API_KEY", "corta"),
        ]);
        let set = secret_set(&config, &secrets, &env);
        let names: Vec<&str> = set.coverage().iter().map(|(name, _)| name.as_str()).collect();
        assert_eq!(
            names,
            [
                "ANTHROPIC_API_KEY",
                "clave de Anthropic (llavero)",
                "OPENAI_API_KEY",
                "sesión de May-O",
                "sesión de May-O (renovación)",
                "MAYO_LIVE_OPENAI_API_KEY",
                "GITHUB_TOKEN",
            ]
        );
        // Una clave de menos de 8 caracteres no se oculta (declarado).
        assert_eq!(
            set.coverage()[0].1,
            Coverage::Omitted(mayo_permissions::secrets::Limit::TooShort)
        );
        let redacted = set.redaction().redact(b"ghp_de-pass-env-0123 y acceso-0123456789");
        assert_eq!(
            String::from_utf8_lossy(&redacted.bytes),
            "[secreto oculto: GITHUB_TOKEN] y [secreto oculto: sesión de May-O]"
        );
        assert!(!format!("{set:?}").contains("sk-"));
    }

    #[test]
    fn busca_variables_sin_distinguir_mayusculas_solo_en_windows() {
        let env = vars(&[("Path", r"C:\Windows")]);
        assert_eq!(env_lookup(&env, "PATH").is_some(), cfg!(windows));
        assert_eq!(env_lookup(&env, "Path").map(|(name, _)| name.as_str()), Some("Path"));
    }
}
