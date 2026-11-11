use std::path::{Path, PathBuf};

use crate::Env;
use crate::error::CoreError;

/// La carpeta de `mayo` en este equipo: `MAYO_HOME`, o `<datos>/mayo/v2`
/// (`%APPDATA%` · `~/Library/Application Support` · `$XDG_DATA_HOME`).
///
/// Es `v2` a propósito: el `mayo` de TypeScript usa `<datos>/mayo` y sus
/// datos no se tocan.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Home(PathBuf);

impl Home {
    pub fn resolve(env: Env<'_>) -> Result<Self, CoreError> {
        if let Some(path) = env("MAYO_HOME") {
            return Ok(Self(PathBuf::from(path)));
        }
        let base = directories::BaseDirs::new().ok_or(CoreError::NoHome)?;
        Ok(Self(base.data_dir().join("mayo").join("v2")))
    }

    pub fn at(path: impl Into<PathBuf>) -> Self {
        Self(path.into())
    }

    /// Crea la carpeta y las que cuelgan de ella.
    pub fn ensure(&self) -> Result<(), CoreError> {
        for dir in [self.data_dir(), self.logs_dir()] {
            std::fs::create_dir_all(&dir).map_err(CoreError::io("crear", &dir))?;
        }
        Ok(())
    }

    pub fn root(&self) -> &Path {
        &self.0
    }

    pub fn config_file(&self) -> PathBuf {
        self.0.join("config.toml")
    }

    pub fn data_dir(&self) -> PathBuf {
        self.0.join("data")
    }

    /// Donde el agente guarda enteras las salidas que no caben en el contexto.
    pub fn spill_dir(&self) -> PathBuf {
        self.data_dir().join("spill")
    }

    pub fn db_file(&self) -> PathBuf {
        self.data_dir().join("mayo.db")
    }

    pub fn logs_dir(&self) -> PathBuf {
        self.0.join("logs")
    }
}

/// La configuración de un proyecto: `<carpeta>/.mayo/config.toml`.
pub fn project_config_file(cwd: &Path) -> PathBuf {
    cwd.join(".mayo").join("config.toml")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mayo_home_gana() {
        let home = Home::resolve(&|name| (name == "MAYO_HOME").then(|| "/tmp/x".to_owned()))
            .expect("resuelve");
        assert_eq!(home.root(), Path::new("/tmp/x"));
        assert!(home.db_file().ends_with("data/mayo.db"));
    }

    #[test]
    fn sin_variable_usa_la_carpeta_de_datos_v2() {
        let home = Home::resolve(&|_| None).expect("resuelve");
        assert!(home.root().ends_with("mayo/v2"));
    }
}
