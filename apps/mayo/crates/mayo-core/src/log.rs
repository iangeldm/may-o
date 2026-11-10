//! Registro en `<home>/logs/mayo.log`: redactado y con rotación por tamaño.
//! Nunca a la terminal (la TUI es dueña de la pantalla).

use std::fs::{File, OpenOptions};
use std::io::Write;
use std::sync::{Arc, Mutex};

use crate::Env;
use crate::error::CoreError;
use crate::paths::Home;
use crate::redact::redact;

const MAX_BYTES: u64 = 5 * 1024 * 1024;

/// Escribe cada trozo ya redactado.
#[derive(Debug, Clone)]
struct RedactingWriter(Arc<Mutex<File>>);

impl Write for RedactingWriter {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        let clean = redact(&String::from_utf8_lossy(buf));
        let mut file = self.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        file.write_all(clean.as_bytes())?;
        Ok(buf.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner).flush()
    }
}

/// Enciende el registro. Nivel con `MAYO_LOG` (`error`, `warn`, `info`,
/// `debug`, `trace`); por defecto `info`. Llamar una sola vez por proceso.
pub fn init(home: &Home, env: Env<'_>) -> Result<(), CoreError> {
    let dir = home.logs_dir();
    std::fs::create_dir_all(&dir).map_err(CoreError::io("crear", &dir))?;
    let path = dir.join("mayo.log");
    if std::fs::metadata(&path).is_ok_and(|meta| meta.len() > MAX_BYTES) {
        // Una sola generación anterior basta para diagnosticar.
        let _ = std::fs::rename(&path, dir.join("mayo.log.1"));
    }
    let file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(CoreError::io("abrir", &path))?;
    let writer = RedactingWriter(Arc::new(Mutex::new(file)));

    let level = env("MAYO_LOG")
        .and_then(|value| value.parse::<tracing::Level>().ok())
        .unwrap_or(tracing::Level::INFO);

    // Si ya hay un registro global (tests), se queda el primero.
    let _ = tracing_subscriber::fmt()
        .with_max_level(level)
        .with_ansi(false)
        .with_writer(move || writer.clone())
        .try_init();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lo_escrito_sale_redactado() {
        let dir = tempfile::tempdir().expect("carpeta temporal");
        let path = dir.path().join("x.log");
        let file = File::create(&path).expect("crea");
        let mut writer = RedactingWriter(Arc::new(Mutex::new(file)));
        writer.write_all(b"uso sk-ant-abcdefghijklmnopqrstuvwxyz\n").expect("escribe");
        writer.flush().expect("vuelca");
        assert_eq!(std::fs::read_to_string(&path).expect("lee"), "uso [redactado]\n");
    }
}
