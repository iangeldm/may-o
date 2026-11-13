//! El mundo de cada medición: carpetas temporales para los datos de `mayo`
//! y para el proyecto, y un entorno que nunca deja al proceso medido tocar
//! la carpeta de datos ni el `<home>` reales de la persona.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::Context as _;

/// Variables que señalan carpetas de la persona: el proceso medido las ve
/// apuntando a la carpeta temporal.
const CARPETAS_DE_LA_PERSONA: &[&str] = &[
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
const SIN_HEREDAR: &[&str] = &["MAYO_MODEL", "MAYO_MODE", "MAYO_API_URL", "MAYO_WEB_URL"];

/// Las carpetas temporales de una medición. Se borran al soltarlo.
#[derive(Debug)]
pub struct Entorno {
    _raiz: tempfile::TempDir,
    /// Hace de `<home>` del sistema (`HOME`, `APPDATA`…).
    pub persona: PathBuf,
    /// `MAYO_HOME`.
    pub datos: PathBuf,
    /// La carpeta de trabajo del proceso.
    pub proyecto: PathBuf,
}

impl Entorno {
    /// Crea las carpetas y el `config.toml` de `mayo` apuntando al modelo
    /// simulado en `base_url`.
    pub fn nuevo(base_url: &str) -> anyhow::Result<Self> {
        let raiz = tempfile::Builder::new()
            .prefix("mayo-bench-")
            .tempdir()
            .context("no pude crear la carpeta temporal")?;
        let persona = raiz.path().join("persona");
        let datos = raiz.path().join("datos");
        let proyecto = raiz.path().join("proyecto");
        for carpeta in [&persona, &datos, &proyecto] {
            std::fs::create_dir_all(carpeta)
                .with_context(|| format!("no pude crear {}", carpeta.display()))?;
        }
        std::fs::write(
            datos.join("config.toml"),
            format!("model = \"custom:modelo\"\n\n[providers.custom]\nbase_url = \"{base_url}\"\n"),
        )
        .context("no pude escribir config.toml")?;
        Ok(Self { _raiz: raiz, persona, datos, proyecto })
    }

    /// Las variables que cambian respecto al entorno de `mayo-bench`:
    /// `Some` = poner ese valor, `None` = quitarla.
    pub fn variables(&self) -> Vec<(&'static str, Option<OsString>)> {
        let mut variables = vec![
            ("MAYO_HOME", Some(self.datos.clone().into_os_string())),
            ("MAYO_NO_KEYRING", Some("1".into())),
        ];
        variables.extend(SIN_HEREDAR.iter().map(|nombre| (*nombre, None)));
        variables.extend(
            CARPETAS_DE_LA_PERSONA
                .iter()
                .map(|nombre| (*nombre, Some(self.persona.clone().into_os_string()))),
        );
        variables
    }

    /// Aplica el entorno aislado a `comando` (carpeta de trabajo incluida).
    pub fn aplicar(&self, comando: &mut Command) {
        comando.current_dir(&self.proyecto);
        for (nombre, valor) in self.variables() {
            match valor {
                Some(valor) => comando.env(nombre, valor),
                None => comando.env_remove(nombre),
            };
        }
    }

    pub fn raiz(&self) -> &Path {
        self._raiz.path()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn todo_queda_dentro_de_la_carpeta_temporal() {
        let entorno = Entorno::nuevo("http://127.0.0.1:1/v1").expect("crea");
        let mut comando = Command::new("x");
        entorno.aplicar(&mut comando);
        let raiz = entorno.raiz().to_path_buf();
        for (nombre, valor) in comando.get_envs() {
            let nombre = nombre.to_string_lossy();
            if CARPETAS_DE_LA_PERSONA.contains(&nombre.as_ref()) || nombre == "MAYO_HOME" {
                let valor = PathBuf::from(valor.expect("con valor"));
                assert!(valor.starts_with(&raiz), "{nombre} sale de la carpeta temporal");
            }
        }
        assert!(comando.get_current_dir().expect("carpeta").starts_with(&raiz));
        let config = std::fs::read_to_string(entorno.datos.join("config.toml")).expect("lee");
        assert!(config.contains("http://127.0.0.1:1/v1"));
    }

    #[test]
    fn se_borra_al_soltarlo() {
        let entorno = Entorno::nuevo("http://127.0.0.1:1/v1").expect("crea");
        let raiz = entorno.raiz().to_path_buf();
        drop(entorno);
        assert!(!raiz.exists());
    }
}
