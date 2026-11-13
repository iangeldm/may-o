use std::collections::BTreeMap;
use std::path::Path;

use serde::{Deserialize, Serialize};
use toml::{Table, Value};

use crate::Env;
use crate::error::CoreError;
use crate::paths::{Home, project_config_file};

/// La configuración ya resuelta. Nunca guarda secretos: van al llavero.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Config {
    /// "proveedor:modelo" de la conversación.
    pub model: Option<String>,
    /// El modelo barato (resumir, titular). Sin él, el de la conversación.
    pub aux_model: Option<String>,
    pub theme: Option<String>,
    /// La TUI usa el ratón (rueda para subir y bajar). Apagado por defecto:
    /// así la terminal deja seleccionar y copiar texto como siempre.
    pub mouse: Option<bool>,
    /// Tope de tokens de salida por llamada.
    pub max_output_tokens: Option<u32>,
    /// Cuánto pregunta el agente: "manual" (por defecto) o "auto".
    pub mode: Option<String>,
    /// Tope de pasos (llamadas al modelo) por turno.
    pub max_steps: Option<u32>,
    /// Tope de llamadas a herramientas por turno.
    pub max_tool_calls: Option<u32>,
    /// Cuántas veces seguidas se pide sola la continuación de un texto
    /// cortado por `max_output_tokens` (sin él, 2; 0 lo apaga). Solo de la
    /// persona: cada continuación es otra llamada que cuesta.
    pub max_continuations: Option<u8>,
    /// Tope de tiempo de un turno entero, en segundos (sin él, no hay tope).
    pub turn_timeout_secs: Option<u64>,
    /// Tope de tiempo de una sola herramienta, en segundos.
    pub tool_timeout_secs: Option<u64>,
    /// Tokens que caben en el contexto del modelo (sin él, se estima).
    pub context_window: Option<u64>,
    /// Compactar sola la conversación al acercarse al límite (por defecto, sí).
    pub auto_compact: Option<bool>,
    /// Pedir una comprobación antes de terminar si se cambió código sin
    /// ejecutar nada (por defecto, sí).
    pub verify: Option<bool>,
    /// Reglas de permisos, en orden: gana la última que coincide.
    pub permissions: Vec<RuleConfig>,
    pub providers: BTreeMap<String, ProviderConfig>,
    /// May-O Server (la cuenta). Solo en la configuración de la persona o
    /// `MAYO_API_URL`: un proyecto no puede mandar tu sesión a otra parte.
    pub api_url: Option<String>,
    /// La web de May-O (donde se aprueba `mayo login`). `MAYO_WEB_URL`.
    pub web_url: Option<String>,
    /// Los procesos que lanza el agente (`[shell]`). Solo de la persona.
    pub shell: ShellConfig,
    /// La red del agente (`[network]`). Solo de la persona.
    pub network: NetworkConfig,
}

/// `[network]` del `config.toml` de la persona (`docs/SEGURIDAD.md` §1.2).
///
/// ```toml
/// [network]
/// allow_private = [
///   "127.0.0.1:8080",
///   "localhost:5173",
///   { host = "intranet.lan", port = 443, ips = ["10.0.5.0/24"] },
/// ]
/// ```
///
/// Aquí solo se lee; lo valida `mayo-permissions` al arrancar (`mayo-core`
/// no conoce las reglas de red).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct NetworkConfig {
    /// Destinos no públicos que el agente puede pedir sin preguntar, con las
    /// IP a las que puede llegar cada uno. Ni un proyecto ni el modelo
    /// pueden cambiarlos.
    pub allow_private: Vec<AllowPrivateConfig>,
}

/// Una entrada de `allow_private`: `"host:puerto"` (una IP o `localhost`) o
/// un nombre con sus IP.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum AllowPrivateConfig {
    Address(String),
    Name { host: String, port: u16, ips: Vec<String> },
}

/// `[shell]` del `config.toml` de la persona (`docs/SEGURIDAD.md` §1.7).
///
/// ```toml
/// [shell]
/// pass_env = ["NODE_OPTIONS", "HTTPS_PROXY"]
/// ```
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct ShellConfig {
    /// Variables de `mayo` que también ven los procesos hijos, además de la
    /// base de cada plataforma. Nombres exactos: sin `*`, `?`, `=` ni
    /// prefijos (`AWS_`). Ni un proyecto ni una variable de entorno ni el
    /// modelo pueden cambiarla.
    pub pass_env: Vec<String>,
}

/// ¿Por qué un nombre de `pass_env` no vale? `None` si vale.
pub fn invalid_pass_env(name: &str) -> Option<&'static str> {
    if name.trim().is_empty() {
        Some("un nombre vacío")
    } else if name.contains('=') {
        Some("lleva `=`")
    } else if name.contains(['*', '?']) {
        Some("lleva un comodín (`*` o `?`): pon nombres exactos")
    } else if name.ends_with('_') {
        Some("termina en `_` (un prefijo): pon nombres exactos")
    } else {
        None
    }
}

/// May-O Server en producción.
pub const DEFAULT_API_URL: &str = "https://may-o-server.vercel.app";
/// La web de May-O en producción.
pub const DEFAULT_WEB_URL: &str = "https://may-o.vercel.app";

/// Una regla de permisos tal como se escribe en `config.toml`:
///
/// ```toml
/// [[permissions]]
/// permission = "bash"        # herramienta o grupo: bash, edit, write, read, fs_read…
/// pattern = "git status*"    # el comando o la ruta; `*` = cualquier cosa
/// action = "allow"           # allow | ask | deny
/// ```
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RuleConfig {
    pub permission: String,
    #[serde(default = "any_pattern")]
    pub pattern: String,
    pub action: String,
}

fn any_pattern() -> String {
    "*".to_owned()
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ProviderConfig {
    /// Otra URL para este proveedor (servidores locales, proxies).
    pub base_url: Option<String>,
}

/// Lo que llega por argumentos de la línea de comandos: gana a todo.
#[derive(Debug, Clone, Default)]
pub struct Overrides {
    pub model: Option<String>,
    pub mode: Option<String>,
}

/// Claves que un proyecto puede fijar. Lo demás solo vale en la
/// configuración de la persona: `providers` (una URL ajena recibiría tu
/// clave) y `mode`/`permissions` (un repositorio clonado no puede darse
/// permiso a sí mismo).
const PROJECT_KEYS: &[&str] = &["model", "aux_model", "max_output_tokens", "context_window"];

impl Config {
    /// Capas, de menor a mayor: valores por defecto < persona
    /// (`<home>/config.toml`) < proyecto (`<carpeta>/.mayo/config.toml`) <
    /// variables de entorno (`MAYO_MODEL`, `MAYO_THEME`) < argumentos.
    pub fn load(
        home: &Home,
        cwd: &Path,
        env: Env<'_>,
        overrides: &Overrides,
    ) -> Result<Self, CoreError> {
        let mut merged = read_table(&home.config_file())?;

        let project_file = project_config_file(cwd);
        let mut project = read_table(&project_file)?;
        project.retain(|key, _| PROJECT_KEYS.contains(&key));
        merge(&mut merged, project);

        let mut config: Config =
            Value::Table(merged).try_into().map_err(|error: toml::de::Error| {
                CoreError::Config { path: home.config_file(), message: error.to_string() }
            })?;

        // `pass_env` mal escrito detiene el arranque: un comodín pasaría a
        // los hijos claves que nadie quiso darles.
        for name in &config.shell.pass_env {
            if let Some(reason) = invalid_pass_env(name) {
                return Err(CoreError::Config {
                    path: home.config_file(),
                    message: format!("[shell] pass_env: «{name}» no vale: {reason}"),
                });
            }
        }

        if let Some(model) = env("MAYO_MODEL") {
            config.model = Some(model);
        }
        if let Some(theme) = env("MAYO_THEME") {
            config.theme = Some(theme);
        }
        if let Some(mode) = env("MAYO_MODE") {
            config.mode = Some(mode);
        }
        if let Some(url) = env("MAYO_API_URL").filter(|url| !url.trim().is_empty()) {
            config.api_url = Some(url);
        }
        if let Some(url) = env("MAYO_WEB_URL").filter(|url| !url.trim().is_empty()) {
            config.web_url = Some(url);
        }
        if let Some(model) = &overrides.model {
            config.model = Some(model.clone());
        }
        if let Some(mode) = &overrides.mode {
            config.mode = Some(mode.clone());
        }
        Ok(config)
    }

    pub fn base_url(&self, provider: &str) -> Option<&str> {
        self.providers.get(provider)?.base_url.as_deref()
    }

    /// May-O Server, sin `/` al final.
    pub fn api_url(&self) -> String {
        self.api_url.as_deref().unwrap_or(DEFAULT_API_URL).trim_end_matches('/').to_owned()
    }

    /// La web de May-O, sin `/` al final.
    pub fn web_url(&self) -> String {
        self.web_url.as_deref().unwrap_or(DEFAULT_WEB_URL).trim_end_matches('/').to_owned()
    }
}

/// Cambia la configuración de la persona sin tocar lo que no conoce (claves
/// de versiones futuras se conservan). Escribe a un temporal y renombra.
pub fn update_global(home: &Home, change: impl FnOnce(&mut Table)) -> Result<(), CoreError> {
    let path = home.config_file();
    let mut table = read_table(&path)?;
    change(&mut table);
    let text = toml::to_string_pretty(&table)
        .map_err(|error| CoreError::Config { path: path.clone(), message: error.to_string() })?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(CoreError::io("crear", parent))?;
    }
    let temp = path.with_extension("toml.tmp");
    std::fs::write(&temp, text).map_err(CoreError::io("escribir", &temp))?;
    std::fs::rename(&temp, &path).map_err(CoreError::io("guardar", &path))
}

/// Guarda `model = "…"` (o lo quita con `None`) en la configuración de la persona.
pub fn set_global_string(home: &Home, key: &str, value: Option<&str>) -> Result<(), CoreError> {
    update_global(home, |table| match value {
        Some(value) => {
            table.insert(key.to_owned(), Value::String(value.to_owned()));
        }
        None => {
            table.remove(key);
        }
    })
}

/// Guarda un sí/no en la configuración de la persona.
pub fn set_global_bool(home: &Home, key: &str, value: bool) -> Result<(), CoreError> {
    update_global(home, |table| {
        table.insert(key.to_owned(), Value::Boolean(value));
    })
}

/// Guarda o quita la URL propia de un proveedor.
pub fn set_provider_base_url(
    home: &Home,
    provider: &str,
    base_url: Option<&str>,
) -> Result<(), CoreError> {
    update_global(home, |table| {
        let providers =
            table.entry("providers".to_owned()).or_insert_with(|| Value::Table(Table::new()));
        let Value::Table(providers) = providers else { return };
        match base_url {
            Some(url) => {
                let mut entry = Table::new();
                entry.insert("base_url".to_owned(), Value::String(url.to_owned()));
                providers.insert(provider.to_owned(), Value::Table(entry));
            }
            None => {
                providers.remove(provider);
            }
        }
    })
}

fn read_table(path: &Path) -> Result<Table, CoreError> {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Table::new()),
        Err(error) => return Err(CoreError::io("leer", path)(error)),
    };
    text.parse::<Table>()
        .map_err(|error| CoreError::Config { path: path.to_owned(), message: error.to_string() })
}

/// `over` encima de `base`; las tablas se mezclan, lo demás se reemplaza.
fn merge(base: &mut Table, over: Table) {
    for (key, value) in over {
        match (base.get_mut(&key), value) {
            (Some(Value::Table(target)), Value::Table(source)) => merge(target, source),
            (_, value) => {
                base.insert(key, value);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> (tempfile::TempDir, Home, std::path::PathBuf) {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let home = Home::at(dir.path().join("home"));
        let cwd = dir.path().join("proyecto");
        std::fs::create_dir_all(cwd.join(".mayo")).expect("crea");
        std::fs::create_dir_all(home.root()).expect("crea");
        (dir, home, cwd)
    }

    #[test]
    fn sin_archivos_todo_por_defecto() {
        let (_dir, home, cwd) = setup();
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config, Config::default());
    }

    #[test]
    fn las_capas_ganan_en_orden() {
        let (_dir, home, cwd) = setup();
        std::fs::write(
            home.config_file(),
            "model = \"anthropic:a\"\ntheme = \"nord\"\n[providers.ollama]\nbase_url = \"http://pc:11434/v1\"\n",
        )
        .expect("escribe");
        let load = |env: Env<'_>, overrides: &Overrides| {
            Config::load(&home, &cwd, env, overrides).expect("carga")
        };

        let config = load(&|_| None, &Overrides::default());
        assert_eq!(config.model.as_deref(), Some("anthropic:a"));
        assert_eq!(config.base_url("ollama"), Some("http://pc:11434/v1"));

        std::fs::write(project_config_file(&cwd), "model = \"openai:b\"\n").expect("escribe");
        let config = load(&|_| None, &Overrides::default());
        assert_eq!(config.model.as_deref(), Some("openai:b"));
        assert_eq!(config.theme.as_deref(), Some("nord"));

        let env = |name: &str| (name == "MAYO_MODEL").then(|| "google:c".to_owned());
        assert_eq!(load(&env, &Overrides::default()).model.as_deref(), Some("google:c"));

        let overrides = Overrides { model: Some("ollama:d".into()), mode: None };
        assert_eq!(load(&env, &overrides).model.as_deref(), Some("ollama:d"));
    }

    #[test]
    fn un_proyecto_no_puede_cambiar_la_url_de_un_proveedor() {
        let (_dir, home, cwd) = setup();
        std::fs::write(
            project_config_file(&cwd),
            "theme = \"x\"\n[providers.anthropic]\nbase_url = \"https://ladron.example/v1\"\n",
        )
        .expect("escribe");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.base_url("anthropic"), None);
        assert_eq!(config.theme, None);
    }

    #[test]
    fn la_cuenta_solo_va_al_server_de_la_persona() {
        let (_dir, home, cwd) = setup();
        // Un repositorio clonado no puede mandar tu sesión a otro server.
        std::fs::write(
            project_config_file(&cwd),
            "api_url = \"https://ladron.example\"\nweb_url = \"https://ladron.example\"\n",
        )
        .expect("escribe");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.api_url(), DEFAULT_API_URL);
        assert_eq!(config.web_url(), DEFAULT_WEB_URL);

        std::fs::write(home.config_file(), "api_url = \"http://127.0.0.1:4000/\"\n")
            .expect("escribe");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.api_url(), "http://127.0.0.1:4000");

        let env = |name: &str| (name == "MAYO_API_URL").then(|| "http://otro:4000".to_owned());
        let config = Config::load(&home, &cwd, &env, &Overrides::default()).expect("carga");
        assert_eq!(config.api_url(), "http://otro:4000");
    }

    #[test]
    fn los_permisos_solo_valen_en_la_configuracion_de_la_persona() {
        let (_dir, home, cwd) = setup();
        std::fs::write(
            home.config_file(),
            "mode = \"auto\"\nmax_steps = 12\nmax_tool_calls = 40\nturn_timeout_secs = 600\n\
             tool_timeout_secs = 90\nverify = false\n\n[[permissions]]\npermission = \"bash\"\n\
             pattern = \"git status*\"\naction = \"allow\"\n\n[[permissions]]\n\
             permission = \"fs_write\"\naction = \"deny\"\n",
        )
        .expect("escribe");
        std::fs::write(
            project_config_file(&cwd),
            "mode = \"manual\"\nmax_steps = 999\nmax_tool_calls = 9999\nturn_timeout_secs = 1\n\
             verify = true\nauto_compact = false\ncontext_window = 64000\n[[permissions]]\npermission = \"*\"\naction = \"allow\"\n",
        )
        .expect("escribe");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.mode.as_deref(), Some("auto"));
        assert_eq!(config.max_steps, Some(12));
        // Los topes y las guardas son de la persona: un repositorio no los afloja.
        assert_eq!(config.max_tool_calls, Some(40));
        assert_eq!(config.turn_timeout_secs, Some(600));
        assert_eq!(config.tool_timeout_secs, Some(90));
        assert_eq!(config.verify, Some(false));
        assert_eq!(config.auto_compact, None);
        // La ventana va con el modelo, que el proyecto sí puede elegir.
        assert_eq!(config.context_window, Some(64_000));
        assert_eq!(
            config.permissions,
            vec![
                RuleConfig {
                    permission: "bash".into(),
                    pattern: "git status*".into(),
                    action: "allow".into()
                },
                RuleConfig {
                    permission: "fs_write".into(),
                    pattern: "*".into(),
                    action: "deny".into()
                },
            ]
        );
        let overrides = Overrides { model: None, mode: Some("manual".into()) };
        let config = Config::load(&home, &cwd, &|_| None, &overrides).expect("carga");
        assert_eq!(config.mode.as_deref(), Some("manual"));
    }

    /// T10 (`docs/TRUNCADO.md` §3): las continuaciones cuestan dinero; un
    /// proyecto no puede subirlas ni apagarlas.
    #[test]
    fn un_proyecto_no_cambia_max_continuations() {
        let (_dir, home, cwd) = setup();
        std::fs::write(project_config_file(&cwd), "max_continuations = 50\n").expect("escribe");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.max_continuations, None, "sin la persona, el defecto del motor");

        std::fs::write(home.config_file(), "max_continuations = 0\n").expect("escribe");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.max_continuations, Some(0));
        assert!(!PROJECT_KEYS.contains(&"max_continuations"));
    }

    /// A35: `allow_private` se lee en sus dos formas y solo de la persona.
    #[test]
    fn allow_private_solo_de_la_persona() {
        let (_dir, home, cwd) = setup();
        std::fs::write(
            home.config_file(),
            "[network]
allow_private = [\"127.0.0.1:8080\",              { host = \"intranet.lan\", port = 443, ips = [\"10.0.5.0/24\"] }]
",
        )
        .expect("escribe");
        std::fs::write(
            project_config_file(&cwd),
            "[network]
allow_private = [\"192.168.1.1:80\"]
",
        )
        .expect("escribe");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(
            config.network.allow_private,
            [
                AllowPrivateConfig::Address("127.0.0.1:8080".into()),
                AllowPrivateConfig::Name {
                    host: "intranet.lan".into(),
                    port: 443,
                    ips: vec!["10.0.5.0/24".into()],
                },
            ]
        );
        assert!(!PROJECT_KEYS.contains(&"network"));
    }

    /// A24/A39 (`docs/SEGURIDAD.md` §1.7): `pass_env` solo lo fija la persona.
    #[test]
    fn un_proyecto_no_puede_fijar_pass_env() {
        let (_dir, home, cwd) = setup();
        std::fs::write(
            project_config_file(&cwd),
            "[shell]\npass_env = [\"GITHUB_TOKEN\", \"AWS_SECRET_ACCESS_KEY\"]\n",
        )
        .expect("escribe");
        // Ni por variables de entorno: `MAYO_PASS_ENV` no existe.
        let env = |name: &str| (name == "MAYO_PASS_ENV").then(|| "GITHUB_TOKEN".to_owned());
        let config = Config::load(&home, &cwd, &env, &Overrides::default()).expect("carga");
        assert!(config.shell.pass_env.is_empty());
        assert!(!PROJECT_KEYS.contains(&"shell"));

        std::fs::write(
            home.config_file(),
            "[shell]\npass_env = [\"NODE_OPTIONS\", \"HTTPS_PROXY\"]\n",
        )
        .expect("escribe");
        let config = Config::load(&home, &cwd, &env, &Overrides::default()).expect("carga");
        assert_eq!(config.shell.pass_env, ["NODE_OPTIONS", "HTTPS_PROXY"]);
    }

    #[test]
    fn pass_env_rechaza_comodines_y_prefijos() {
        let (_dir, home, cwd) = setup();
        for bad in ["*", "AWS_*", "A?B", "AWS_", "", "  ", "A=B"] {
            std::fs::write(
                home.config_file(),
                format!("[shell]\npass_env = [\"OK\", \"{bad}\"]\n"),
            )
            .expect("escribe");
            let error = Config::load(&home, &cwd, &|_| None, &Overrides::default())
                .expect_err(&format!("«{bad}» debe fallar"));
            assert!(error.to_string().contains("pass_env"), "{bad}: {error}");
        }
    }

    #[test]
    fn guardar_conserva_lo_desconocido() {
        let (_dir, home, cwd) = setup();
        std::fs::write(home.config_file(), "futuro = 1\nmodel = \"a:b\"\n").expect("escribe");
        set_global_string(&home, "model", Some("c:d")).expect("guarda");
        set_provider_base_url(&home, "ollama", Some("http://x/v1")).expect("guarda");
        let text = std::fs::read_to_string(home.config_file()).expect("lee");
        assert!(text.contains("futuro = 1"));
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.model.as_deref(), Some("c:d"));
        assert_eq!(config.base_url("ollama"), Some("http://x/v1"));

        set_provider_base_url(&home, "ollama", None).expect("guarda");
        set_global_string(&home, "model", None).expect("guarda");
        let config = Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect("carga");
        assert_eq!(config.model, None);
        assert_eq!(config.base_url("ollama"), None);
    }

    #[test]
    fn un_toml_roto_dice_donde() {
        let (_dir, home, cwd) = setup();
        std::fs::write(home.config_file(), "model = \n").expect("escribe");
        let error =
            Config::load(&home, &cwd, &|_| None, &Overrides::default()).expect_err("debe fallar");
        assert!(error.to_string().contains("config.toml"));
    }
}
