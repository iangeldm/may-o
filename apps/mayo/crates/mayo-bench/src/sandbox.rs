//! El mundo de cada medición: carpetas temporales para los datos de `mayo`
//! y para el proyecto, y un entorno que nunca deja al proceso medido tocar
//! la carpeta de datos ni el `<home>` reales de la persona.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::Context as _;

/// Variables que señalan carpetas de la persona: el proceso medido las ve
/// apuntando a la carpeta temporal.
const USER_DIR_VARS: &[&str] = &[
    "HOME",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "XDG_DATA_HOME",
    "XDG_CONFIG_HOME",
    "XDG_CACHE_HOME",
    "XDG_STATE_HOME",
];

/// Variables de `mayo` que cambiarían lo que se mide.
const NOT_INHERITED: &[&str] =
    &["MAYO_MODEL", "MAYO_MODE", "MAYO_API_URL", "MAYO_WEB_URL", "MAYO_PROFILE", "CUSTOM_API_KEY"];

/// Las carpetas temporales de una medición. Se borran al soltarlo.
#[derive(Debug)]
pub struct Sandbox {
    root: tempfile::TempDir,
    /// Hace de `<home>` del sistema (`HOME`, `APPDATA`…).
    pub user_home: PathBuf,
    /// `MAYO_HOME`.
    pub data: PathBuf,
    /// La carpeta de trabajo del proceso.
    pub project: PathBuf,
}

impl Sandbox {
    /// Crea las carpetas y el `config.toml` de `mayo` apuntando al modelo
    /// simulado en `base_url`.
    pub fn new(base_url: &str) -> anyhow::Result<Self> {
        let root = tempfile::Builder::new()
            .prefix("mayo-bench-")
            .tempdir()
            .context("no pude crear la carpeta temporal")?;
        let user_home = root.path().join("user");
        let data = root.path().join("data");
        let project = root.path().join("project");
        for dir in [&user_home, &data, &project] {
            std::fs::create_dir_all(dir)
                .with_context(|| format!("no pude crear {}", dir.display()))?;
        }
        std::fs::write(
            data.join("config.toml"),
            format!("model = \"custom:modelo\"\n\n[providers.custom]\nbase_url = \"{base_url}\"\n"),
        )
        .context("no pude escribir config.toml")?;
        // El CLI de TypeScript lee `config.json` de la misma carpeta (`MAYO_HOME`).
        let ts_config = serde_json::json!({
            "model": "custom:modelo",
            "local": { "custom": { "baseUrl": base_url } },
        });
        std::fs::write(data.join("config.json"), ts_config.to_string())
            .context("no pude escribir config.json")?;
        Ok(Self { root, user_home, data, project })
    }

    /// Las variables que cambian respecto al entorno de `mayo-bench`:
    /// `Some` = poner ese valor, `None` = quitarla.
    pub fn vars(&self) -> Vec<(&'static str, Option<OsString>)> {
        let mut vars = vec![
            ("MAYO_HOME", Some(self.data.clone().into_os_string())),
            ("MAYO_NO_KEYRING", Some("1".into())),
        ];
        vars.extend(NOT_INHERITED.iter().map(|name| (*name, None)));
        vars.extend(
            USER_DIR_VARS.iter().map(|name| (*name, Some(self.user_home.clone().into_os_string()))),
        );
        vars
    }

    /// Aplica el entorno aislado a `command` (carpeta de trabajo incluida).
    pub fn apply(&self, command: &mut Command) {
        command.current_dir(&self.project);
        for (name, value) in self.vars() {
            match value {
                Some(value) => command.env(name, value),
                None => command.env_remove(name),
            };
        }
    }

    pub fn root(&self) -> &Path {
        self.root.path()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everything_stays_inside_the_temp_dir() {
        let sandbox = Sandbox::new("http://127.0.0.1:1/v1").expect("crea");
        let mut command = Command::new("x");
        sandbox.apply(&mut command);
        let root = sandbox.root().to_path_buf();
        for (name, value) in command.get_envs() {
            let name = name.to_string_lossy();
            if USER_DIR_VARS.contains(&name.as_ref()) || name == "MAYO_HOME" {
                let value = PathBuf::from(value.expect("con valor"));
                assert!(value.starts_with(&root), "{name} sale de la carpeta temporal");
            }
        }
        assert!(command.get_current_dir().expect("carpeta").starts_with(&root));
        let config = std::fs::read_to_string(sandbox.data.join("config.toml")).expect("lee");
        assert!(config.contains("http://127.0.0.1:1/v1"));
        let ts_config = std::fs::read_to_string(sandbox.data.join("config.json")).expect("lee");
        assert!(ts_config.contains("http://127.0.0.1:1/v1"));
    }

    #[test]
    fn is_deleted_on_drop() {
        let sandbox = Sandbox::new("http://127.0.0.1:1/v1").expect("crea");
        let root = sandbox.root().to_path_buf();
        drop(sandbox);
        assert!(!root.exists());
    }
}
