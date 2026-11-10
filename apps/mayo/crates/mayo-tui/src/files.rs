use std::path::Path;

/// Una entrada del explorador de archivos.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileEntry {
    pub name: String,
    pub is_dir: bool,
}

/// Carpetas que solo hacen ruido en un explorador.
const HIDDEN: &[&str] = &[".git", "node_modules", "target", ".turbo", ".next", "dist"];
const MAX_ENTRIES: usize = 200;

/// Lo que hay en una carpeta: primero las carpetas, luego los archivos, por
/// nombre. Vacío si no se puede leer.
pub fn list(dir: &Path) -> Vec<FileEntry> {
    let Ok(read) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut entries: Vec<FileEntry> = read
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            if HIDDEN.contains(&name.as_str()) {
                return None;
            }
            let is_dir = entry.file_type().ok()?.is_dir();
            Some(FileEntry { name, is_dir })
        })
        .collect();
    entries.sort_by(|a, b| {
        b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    entries.truncate(MAX_ENTRIES);
    entries
}
