//! Lo que ocupa cada lado instalado (`installed_size`).
//!
//! - Rust: el binario de release.
//! - TS: `apps/cli/dist` más el cierre de sus dependencias de producción
//!   (`dependencies` y las `optionalDependencies` que estén instaladas, de
//!   forma transitiva), resueltas como Node: `node_modules` del paquete y de
//!   cada carpeta superior. Node no se cuenta.

use std::collections::{BTreeSet, VecDeque};
use std::path::{Path, PathBuf};

use anyhow::Context as _;
use serde_json::Value;

/// Bytes de todos los archivos bajo `dir`. Con `skip_node_modules`, no
/// entra en las carpetas `node_modules` (cada paquete se cuenta aparte).
pub fn dir_size(dir: &Path, skip_node_modules: bool) -> anyhow::Result<u64> {
    let mut total = 0;
    let mut pending = vec![dir.to_path_buf()];
    while let Some(current) = pending.pop() {
        let entries = std::fs::read_dir(&current)
            .with_context(|| format!("no pude leer {}", current.display()))?;
        for entry in entries {
            let entry = entry?;
            let kind = entry.file_type()?;
            if kind.is_dir() {
                if !(skip_node_modules && entry.file_name() == "node_modules") {
                    pending.push(entry.path());
                }
            } else if kind.is_file() {
                total += entry.metadata()?.len();
            }
        }
    }
    Ok(total)
}

/// La carpeta de `name` vista desde el paquete en `from`.
fn resolve(from: &Path, name: &str) -> Option<PathBuf> {
    from.ancestors()
        .map(|dir| dir.join("node_modules").join(name))
        .find(|candidate| candidate.join("package.json").is_file())
}

fn dependency_names(package_dir: &Path) -> anyhow::Result<Vec<String>> {
    let path = package_dir.join("package.json");
    let text = std::fs::read_to_string(&path)
        .with_context(|| format!("no pude leer {}", path.display()))?;
    let manifest: Value =
        serde_json::from_str(&text).with_context(|| format!("{} no es JSON", path.display()))?;
    let mut names = Vec::new();
    for key in ["dependencies", "optionalDependencies"] {
        if let Some(map) = manifest[key].as_object() {
            names.extend(map.keys().cloned());
        }
    }
    Ok(names)
}

/// Las carpetas de todas las dependencias de producción de `package_dir`.
/// Las opcionales que no están instaladas (otra plataforma) se saltan; una
/// obligatoria que falte es un error.
pub fn production_closure(package_dir: &Path) -> anyhow::Result<BTreeSet<PathBuf>> {
    let mut found = BTreeSet::new();
    let mut queue = VecDeque::from([package_dir.to_path_buf()]);
    while let Some(current) = queue.pop_front() {
        let manifest: Value = serde_json::from_str(
            &std::fs::read_to_string(current.join("package.json")).unwrap_or_default(),
        )
        .unwrap_or(Value::Null);
        let optional: BTreeSet<String> = manifest["optionalDependencies"]
            .as_object()
            .map(|map| map.keys().cloned().collect())
            .unwrap_or_default();
        for name in dependency_names(&current)? {
            match resolve(&current, &name) {
                Some(dir) => {
                    if found.insert(dir.clone()) {
                        queue.push_back(dir);
                    }
                }
                None if optional.contains(&name) => {}
                None => anyhow::bail!(
                    "falta la dependencia {name} de {} (¿corriste pnpm install?)",
                    current.display()
                ),
            }
        }
    }
    Ok(found)
}

/// TS: `dist` + dependencias de producción del paquete en `cli_dir`.
pub fn ts_installed(cli_dir: &Path) -> anyhow::Result<u64> {
    let mut total = dir_size(&cli_dir.join("dist"), false)?;
    for dir in production_closure(cli_dir)? {
        total += dir_size(&dir, true)?;
    }
    Ok(total)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: &Path, text: &str) {
        std::fs::create_dir_all(path.parent().expect("carpeta")).expect("crea");
        std::fs::write(path, text).expect("escribe");
    }

    #[test]
    fn counts_dist_and_the_production_closure_once() {
        let dir = tempfile::tempdir().expect("temporal");
        let root = dir.path();
        // Monorepo «hoisted»: las dependencias en node_modules de la raíz.
        let cli = root.join("apps/cli");
        write(
            &cli.join("package.json"),
            r#"{"dependencies":{"a":"1"},"optionalDependencies":{"no-esta":"1"},"devDependencies":{"dev":"1"}}"#,
        );
        write(&cli.join("dist/mayo.js"), "0123456789"); // 10
        write(&root.join("node_modules/a/package.json"), r#"{"dependencies":{"b":"1"}}"#);
        write(&root.join("node_modules/a/index.js"), "aaaaa"); // 5
        // b anidada dentro de a, y otra b en la raíz que no se usa.
        write(
            &root.join("node_modules/a/node_modules/b/package.json"),
            r#"{"dependencies":{"a":"1"}}"#,
        );
        write(&root.join("node_modules/a/node_modules/b/x.js"), "bb"); // 2
        write(&root.join("node_modules/b/package.json"), "{}");
        write(&root.join("node_modules/b/grande.js"), &"z".repeat(1000));
        write(&root.join("node_modules/dev/package.json"), "{}");
        write(&root.join("node_modules/dev/grande.js"), &"z".repeat(1000));

        let closure = production_closure(&cli).expect("cierre");
        assert_eq!(closure.len(), 2, "{closure:?}");
        let manifests = r#"{"dependencies":{"b":"1"}}"#.len() as u64
            + r#"{"dependencies":{"a":"1"}}"#.len() as u64;
        assert_eq!(ts_installed(&cli).expect("tamaño"), 10 + 5 + 2 + manifests);
    }

    #[test]
    fn a_missing_required_dependency_is_an_error() {
        let dir = tempfile::tempdir().expect("temporal");
        write(&dir.path().join("package.json"), r#"{"dependencies":{"falta":"1"}}"#);
        let error = production_closure(dir.path()).expect_err("falta");
        assert!(error.to_string().contains("falta"));
    }
}
