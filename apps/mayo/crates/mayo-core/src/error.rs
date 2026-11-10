use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum CoreError {
    #[error("no pude {action} {path}: {source}")]
    Io {
        action: &'static str,
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("configuración inválida en {path}: {message}")]
    Config { path: PathBuf, message: String },
    #[error("no encuentro la carpeta de datos del sistema; define MAYO_HOME")]
    NoHome,
    #[error("llavero del sistema: {0}")]
    Secrets(String),
}

impl CoreError {
    pub(crate) fn io(
        action: &'static str,
        path: impl Into<PathBuf>,
    ) -> impl FnOnce(std::io::Error) -> Self {
        let path = path.into();
        move |source| CoreError::Io { action, path, source }
    }
}
