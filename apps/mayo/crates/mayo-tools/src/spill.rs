//! Las salidas enormes no caben en el contexto del modelo: se guardan
//! enteras en un archivo temporal y al modelo le llega un recorte con la
//! ruta. Lo demás lo lee por tramos con `fs_read` (`offset`/`limit`) o lo
//! busca con `fs_grep`.
//!
//! Los archivos viven en `<home>/data/spill` (la única carpeta de datos de
//! `mayo` que el agente puede leer, y nunca escribir a mano) y se borran al
//! cerrar la sesión.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime};

use crate::text::{MAX_OUTPUT_CHARS, count, human_size, truncate_middle};

/// Lo más que se guarda de una sola salida.
const MAX_SPILL_BYTES: usize = 16 * 1024 * 1024;
/// Un volcado que quedó de una sesión que no cerró bien se borra pasado esto.
const STALE_AFTER: Duration = Duration::from_secs(3 * 24 * 60 * 60);

#[derive(Debug, Default)]
pub struct Spill {
    dir: Option<PathBuf>,
    session: String,
    next: AtomicU32,
    files: Mutex<Vec<PathBuf>>,
}

impl Spill {
    /// Sin carpeta: las salidas grandes solo se recortan.
    pub fn disabled() -> Self {
        Self::default()
    }

    /// Guarda en `dir` (se crea si falta). Limpia lo que dejaron sesiones viejas.
    pub fn at(dir: impl Into<PathBuf>) -> Self {
        let dir = dir.into();
        if std::fs::create_dir_all(&dir).is_err() {
            return Self::disabled();
        }
        remove_stale(&dir);
        let id = format!("{:x}", std::process::id());
        let nanos = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .map_or(0, |elapsed| elapsed.subsec_nanos());
        Self {
            dir: Some(dir),
            session: format!("{id}-{nanos:x}"),
            next: AtomicU32::new(0),
            files: Mutex::new(Vec::new()),
        }
    }

    pub fn is_enabled(&self) -> bool {
        self.dir.is_some()
    }

    /// Guarda `text` entero y devuelve la ruta, o `None` si no se pudo.
    pub fn save(&self, text: &str) -> Option<String> {
        let dir = self.dir.as_ref()?;
        let number = self.next.fetch_add(1, Ordering::Relaxed) + 1;
        let path = dir.join(format!("salida-{}-{number}.txt", self.session));
        let mut end = text.len().min(MAX_SPILL_BYTES);
        while !text.is_char_boundary(end) {
            end -= 1;
        }
        std::fs::write(&path, &text.as_bytes()[..end]).ok()?;
        let shown = path.to_string_lossy().into_owned();
        self.files.lock().unwrap_or_else(PoisonError::into_inner).push(path);
        Some(shown)
    }

    /// Lo que cabe en el contexto. Si `text` es más largo, lo guarda entero
    /// y devuelve un recorte (principio y final) con la ruta para leer el resto.
    pub fn fit(&self, text: &str) -> String {
        self.fit_to(text, MAX_OUTPUT_CHARS)
    }

    pub fn fit_to(&self, text: &str, max_chars: usize) -> String {
        if text.chars().count() <= max_chars {
            return text.to_owned();
        }
        let cut = truncate_middle(text, max_chars);
        match self.save(text) {
            Some(path) => format!(
                "{cut}\n[Salida recortada. La salida completa ({}, {}) está en {path}: léela por \
                 tramos con fs_read (offset y limit) o busca en ella con fs_grep.]",
                count(text.lines().count(), "línea", "líneas"),
                human_size(text.len() as u64),
            ),
            None => cut,
        }
    }

    /// Cuántos archivos guardó esta sesión.
    pub fn saved(&self) -> usize {
        self.files.lock().unwrap_or_else(PoisonError::into_inner).len()
    }

    /// Borra lo guardado en esta sesión.
    pub fn cleanup(&self) {
        let files = std::mem::take(&mut *self.files.lock().unwrap_or_else(PoisonError::into_inner));
        for file in files {
            let _ = std::fs::remove_file(file);
        }
    }
}

impl Drop for Spill {
    fn drop(&mut self) {
        self.cleanup();
    }
}

fn remove_stale(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let old = entry
            .metadata()
            .and_then(|metadata| metadata.modified())
            .ok()
            .and_then(|modified| modified.elapsed().ok())
            .is_some_and(|age| age > STALE_AFTER);
        let ours = entry.file_name().to_string_lossy().starts_with("salida-");
        if old && ours {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lo_corto_pasa_tal_cual_y_lo_largo_se_guarda_entero() {
        let dir = tempfile::tempdir().expect("carpeta");
        let spill = Spill::at(dir.path().join("spill"));
        assert_eq!(spill.fit("corto"), "corto");
        assert_eq!(spill.saved(), 0);

        let long: String = (1..=5000).map(|n| format!("línea {n}\n")).collect();
        let fitted = spill.fit_to(&long, 400);
        assert!(fitted.starts_with("línea 1\n"));
        assert!(fitted.contains("caracteres omitidos"));
        assert!(fitted.contains("5000 líneas"));
        assert!(fitted.contains("fs_read"));
        assert_eq!(spill.saved(), 1);

        let path = fitted
            .split("está en ")
            .nth(1)
            .and_then(|rest| rest.split(": léela").next())
            .expect("la ruta");
        assert_eq!(std::fs::read_to_string(path).expect("existe"), long);

        // Al cerrar la sesión no queda nada.
        drop(spill);
        assert!(!Path::new(path).exists());
    }

    #[test]
    fn sin_carpeta_solo_recorta() {
        let spill = Spill::disabled();
        let fitted = spill.fit_to(&"x".repeat(1000), 90);
        assert!(fitted.contains("caracteres omitidos"));
        assert!(!fitted.contains("fs_read"));
        assert!(!spill.is_enabled());
    }
}
