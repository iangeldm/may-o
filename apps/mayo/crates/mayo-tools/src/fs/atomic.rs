//! Escribir un archivo entero o nada.
//!
//! El contenido va a un temporal en la misma carpeta, se baja a disco y se
//! renombra encima del destino. Si algo falla a medias (disco lleno, corte
//! de luz, el archivo está abierto por otro programa), el original queda
//! intacto y el temporal se borra.
//!
//! Límites conocidos (documentados en `docs/PLATAFORMAS.md`): al renombrar,
//! el archivo pasa a ser otro para el sistema, así que un enlace duro deja de
//! compartir contenido con sus hermanos, y en Windows los permisos (ACL)
//! propios del archivo se cambian por los que hereda de la carpeta.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

static COUNTER: AtomicU32 = AtomicU32::new(0);

/// Cuántas veces se reintenta el renombrado si otro programa tiene el
/// archivo abierto (antivirus, indexador, editor).
const RENAME_ATTEMPTS: u32 = 4;

/// El archivo al que de verdad se escribe: si `path` es un enlace, su
/// destino (se conserva el enlace y cambia lo que apunta).
fn real_target(path: &Path) -> PathBuf {
    match std::fs::symlink_metadata(path) {
        Ok(metadata) if metadata.file_type().is_symlink() => {
            std::fs::canonicalize(path).unwrap_or_else(|_| path.to_owned())
        }
        _ => path.to_owned(),
    }
}

fn temp_beside(target: &Path) -> PathBuf {
    let name = target.file_name().map(|name| name.to_string_lossy().into_owned());
    let unique = COUNTER.fetch_add(1, Ordering::Relaxed);
    let temp = format!(
        ".{}.mayo-{}-{unique}.tmp",
        name.unwrap_or_else(|| "archivo".to_owned()),
        std::process::id()
    );
    target.with_file_name(temp)
}

/// Reemplaza `path` por `bytes` de forma atómica. Devuelve si existía.
pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<bool> {
    let target = real_target(path);
    let existing = std::fs::metadata(&target).ok();
    if let Some(metadata) = &existing {
        if metadata.is_dir() {
            return Err(std::io::Error::new(
                std::io::ErrorKind::InvalidInput,
                "es una carpeta, no un archivo",
            ));
        }
        // En Unix renombrar encima de un archivo de solo lectura funciona
        // (manda el permiso de la carpeta): se respeta la marca a mano.
        if metadata.permissions().readonly() {
            return Err(std::io::Error::new(
                std::io::ErrorKind::PermissionDenied,
                "el archivo es de solo lectura",
            ));
        }
    }

    let temp = temp_beside(&target);
    let written = (|| {
        let mut file = std::fs::OpenOptions::new().write(true).create_new(true).open(&temp)?;
        file.write_all(bytes)?;
        // A disco antes de renombrar: tras un corte no queda un archivo vacío.
        file.sync_all()?;
        drop(file);
        if let Some(metadata) = &existing {
            // Los permisos de antes (el bit de ejecución, por ejemplo).
            std::fs::set_permissions(&temp, metadata.permissions())?;
        }
        rename_with_retry(&temp, &target)
    })();
    if written.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    written.map(|()| existing.is_some())
}

fn rename_with_retry(from: &Path, to: &Path) -> std::io::Result<()> {
    let mut attempt = 1;
    loop {
        match std::fs::rename(from, to) {
            Ok(()) => return Ok(()),
            // Windows: otro programa lo tiene abierto un instante.
            Err(error)
                if attempt < RENAME_ATTEMPTS
                    && cfg!(windows)
                    && error.kind() == std::io::ErrorKind::PermissionDenied =>
            {
                std::thread::sleep(std::time::Duration::from_millis(40 * u64::from(attempt)));
                attempt += 1;
            }
            Err(error) => return Err(error),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temps_in(dir: &Path) -> Vec<String> {
        std::fs::read_dir(dir)
            .expect("lee")
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .filter(|name| name.ends_with(".tmp"))
            .collect()
    }

    #[test]
    fn crea_reemplaza_y_no_deja_temporales() {
        let dir = tempfile::tempdir().expect("carpeta");
        let path = dir.path().join("a.txt");
        assert!(!write_atomic(&path, b"uno").expect("crea"));
        assert_eq!(std::fs::read(&path).expect("lee"), b"uno");
        assert!(write_atomic(&path, b"dos y mas").expect("reemplaza"));
        assert_eq!(std::fs::read(&path).expect("lee"), b"dos y mas");
        assert!(temps_in(dir.path()).is_empty());
    }

    #[test]
    fn si_falla_el_original_queda_intacto() {
        let dir = tempfile::tempdir().expect("carpeta");
        let path = dir.path().join("fijo.txt");
        std::fs::write(&path, "original").expect("escribe");
        let mut permissions = std::fs::metadata(&path).expect("metadatos").permissions();
        permissions.set_readonly(true);
        std::fs::set_permissions(&path, permissions.clone()).expect("solo lectura");

        let error = write_atomic(&path, b"nuevo").expect_err("no se puede");
        assert_eq!(error.kind(), std::io::ErrorKind::PermissionDenied);
        assert_eq!(std::fs::read_to_string(&path).expect("lee"), "original");
        assert!(temps_in(dir.path()).is_empty(), "el temporal se limpió");

        #[allow(clippy::permissions_set_readonly_false)]
        permissions.set_readonly(false);
        std::fs::set_permissions(&path, permissions).expect("restaura");

        // Una carpeta en el sitio del archivo tampoco se pisa.
        let folder = dir.path().join("carpeta");
        std::fs::create_dir(&folder).expect("crea");
        assert!(write_atomic(&folder, b"x").is_err());
        assert!(folder.is_dir());
    }

    #[cfg(unix)]
    #[test]
    fn conserva_permisos_y_escribe_a_traves_de_un_enlace() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().expect("carpeta");
        let real = dir.path().join("real.sh");
        std::fs::write(&real, "#!/bin/sh\n").expect("escribe");
        std::fs::set_permissions(&real, std::fs::Permissions::from_mode(0o755)).expect("modo");
        let link = dir.path().join("enlace.sh");
        std::os::unix::fs::symlink(&real, &link).expect("enlace");

        write_atomic(&link, b"#!/bin/sh\necho hola\n").expect("escribe");
        assert!(std::fs::symlink_metadata(&link).expect("meta").file_type().is_symlink());
        assert_eq!(std::fs::read_to_string(&real).expect("lee"), "#!/bin/sh\necho hola\n");
        let mode = std::fs::metadata(&real).expect("meta").permissions().mode() & 0o777;
        assert_eq!(mode, 0o755);
    }
}
