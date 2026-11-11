//! Qué archivos vio el agente y cómo estaban.
//!
//! Antes de cambiar o borrar un archivo que ya existe, el agente tiene que
//! haberlo leído en esta sesión, y el archivo tiene que seguir igual que
//! cuando lo leyó. Así no pisa a ciegas lo que no vio ni lo que otra persona
//! o programa cambió mientras tanto (un editor, `git`, un formateador).

use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};
use std::time::SystemTime;

use crate::ToolError;

/// Cómo estaba un archivo cuando el agente lo vio.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stamp {
    /// Vio el contenido (`fs_read`, o lo escribió él): tamaño y huella.
    Content { len: u64, hash: u64 },
    /// Solo vio sus metadatos (`fs_info` de un binario o de algo enorme):
    /// vale para borrarlo, no para editarlo.
    Metadata { len: u64, modified: Option<SystemTime> },
}

impl Stamp {
    pub fn of(bytes: &[u8]) -> Self {
        Stamp::Content { len: bytes.len() as u64, hash: fnv1a(bytes) }
    }
}

/// FNV-1a de 64 bits: estable, sin dependencias y de sobra para saber si un
/// archivo cambió (no es una defensa contra colisiones buscadas).
fn fnv1a(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in bytes {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

/// Lo que una comprobación encontró.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Freshness {
    /// Visto y sin cambios.
    Fresh,
    /// Nunca se vio en esta sesión.
    Unread,
    /// Cambió desde la última vez.
    Changed,
}

/// Los archivos leídos (o escritos) por el agente en esta sesión.
#[derive(Debug, Default)]
pub struct FileTracker {
    seen: Mutex<HashMap<String, Stamp>>,
}

/// Windows y macOS no distinguen mayúsculas en los nombres.
fn key(path: &str) -> String {
    if cfg!(any(windows, target_os = "macos")) { path.to_lowercase() } else { path.to_owned() }
}

impl FileTracker {
    fn seen(&self) -> std::sync::MutexGuard<'_, HashMap<String, Stamp>> {
        self.seen.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Anota el contenido que el agente acaba de ver (o de escribir).
    pub fn record(&self, path: &str, bytes: &[u8]) {
        self.seen().insert(key(path), Stamp::of(bytes));
    }

    /// Anota que vio los metadatos. No rebaja una lectura de contenido que
    /// siga vigente.
    pub fn record_metadata(&self, path: &str, metadata: &std::fs::Metadata) {
        let mut seen = self.seen();
        let key = key(path);
        if matches!(seen.get(&key), Some(Stamp::Content { len, .. }) if *len == metadata.len()) {
            return;
        }
        seen.insert(
            key,
            Stamp::Metadata { len: metadata.len(), modified: metadata.modified().ok() },
        );
    }

    pub fn forget(&self, path: &str) {
        self.seen().remove(&key(path));
    }

    pub fn stamp(&self, path: &str) -> Option<Stamp> {
        self.seen().get(&key(path)).copied()
    }

    /// ¿El contenido actual es el que el agente leyó? Haber visto solo los
    /// metadatos cuenta como no leído.
    pub fn freshness(&self, path: &str, current: &[u8]) -> Freshness {
        match self.stamp(path) {
            None | Some(Stamp::Metadata { .. }) => Freshness::Unread,
            Some(stamp) if stamp == Stamp::of(current) => Freshness::Fresh,
            Some(_) => Freshness::Changed,
        }
    }

    /// Para cambiar el contenido: tiene que haberlo leído y seguir igual.
    pub fn require_fresh(
        &self,
        path: &str,
        shown: &str,
        current: &[u8],
        verb: &str,
    ) -> Result<(), ToolError> {
        match self.freshness(path, current) {
            Freshness::Fresh => Ok(()),
            Freshness::Unread => Err(unread(shown, verb, "")),
            Freshness::Changed => Err(changed(shown)),
        }
    }

    /// Para borrar: basta haberlo visto (contenido o metadatos) y que siga igual.
    pub fn require_seen(&self, path: &str, shown: &str, verb: &str) -> Result<(), ToolError> {
        let hint = " (o consúltalo con fs_info si es binario o muy grande)";
        let Some(stamp) = self.stamp(path) else { return Err(unread(shown, verb, hint)) };
        let metadata =
            std::fs::metadata(path).map_err(|error| ToolError::io("consultar", shown, &error))?;
        let same = match stamp {
            Stamp::Metadata { len, modified } => {
                len == metadata.len() && modified == metadata.modified().ok()
            }
            Stamp::Content { len, .. } => {
                len == metadata.len()
                    && std::fs::read(path).is_ok_and(|bytes| Stamp::of(&bytes) == stamp)
            }
        };
        if same { Ok(()) } else { Err(changed(shown)) }
    }
}

fn unread(shown: &str, verb: &str, hint: &str) -> ToolError {
    ToolError::failed(format!(
        "No has leído {shown} en esta sesión. Léelo con fs_read{hint} antes de {verb}: así no \
         pisas algo que no viste."
    ))
}

fn changed(shown: &str) -> ToolError {
    ToolError::failed(format!(
        "{shown} cambió desde que lo leíste (lo modificó otra persona, un programa o un comando \
         tuyo). No se tocó. Vuelve a leerlo con fs_read y aplica el cambio sobre la versión actual."
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distingue_no_leido_igual_y_cambiado() {
        let tracker = FileTracker::default();
        assert_eq!(tracker.freshness("/p/a.txt", b"hola"), Freshness::Unread);
        tracker.record("/p/a.txt", b"hola");
        assert_eq!(tracker.freshness("/p/a.txt", b"hola"), Freshness::Fresh);
        assert_eq!(tracker.freshness("/p/a.txt", b"hola!"), Freshness::Changed);
        // Mismo tamaño, otro contenido.
        assert_eq!(tracker.freshness("/p/a.txt", b"hole"), Freshness::Changed);
        tracker.forget("/p/a.txt");
        assert_eq!(tracker.freshness("/p/a.txt", b"hola"), Freshness::Unread);
    }

    #[test]
    fn los_errores_dicen_que_hacer() {
        let tracker = FileTracker::default();
        let unread = tracker.require_fresh("/p/a", "a", b"x", "editarlo").expect_err("sin leer");
        assert!(unread.to_string().contains("fs_read antes de editarlo"));
        tracker.record("/p/a", b"x");
        assert!(tracker.require_fresh("/p/a", "a", b"x", "editarlo").is_ok());
        let changed = tracker.require_fresh("/p/a", "a", b"y", "editarlo").expect_err("cambió");
        assert!(changed.to_string().contains("cambió desde que lo leíste"));
    }

    #[test]
    fn ver_los_metadatos_vale_para_borrar_pero_no_para_editar() {
        let dir = tempfile::tempdir().expect("carpeta");
        let path = dir.path().join("datos.bin");
        std::fs::write(&path, [0u8, 1, 2]).expect("escribe");
        let text = path.to_string_lossy().into_owned();
        let tracker = FileTracker::default();
        assert!(tracker.require_seen(&text, "datos.bin", "borrarlo").is_err());

        tracker.record_metadata(&text, &std::fs::metadata(&path).expect("meta"));
        assert!(tracker.require_seen(&text, "datos.bin", "borrarlo").is_ok());
        assert_eq!(tracker.freshness(&text, &[0, 1, 2]), Freshness::Unread);

        std::fs::write(&path, [0u8, 1, 2, 3]).expect("cambia");
        let error = tracker.require_seen(&text, "datos.bin", "borrarlo").expect_err("cambió");
        assert!(error.to_string().contains("cambió"));

        // Una lectura de contenido vigente no se rebaja a «solo metadatos».
        tracker.record(&text, &[0, 1, 2, 3]);
        tracker.record_metadata(&text, &std::fs::metadata(&path).expect("meta"));
        assert_eq!(tracker.freshness(&text, &[0, 1, 2, 3]), Freshness::Fresh);
    }

    #[test]
    fn la_huella_es_estable() {
        assert_eq!(fnv1a(b""), 0xcbf2_9ce4_8422_2325);
        assert_eq!(fnv1a(b"a"), 0xaf63_dc4c_8601_ec8c);
    }
}
