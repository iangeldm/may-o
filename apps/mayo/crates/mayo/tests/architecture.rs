//! Las fronteras entre crates (AGENTS.md, regla 1), comprobadas sobre los
//! `Cargo.toml`: quien las rompa lo sabe al correr los tests.

use std::path::Path;

/// Qué crates nuestros puede usar cada uno (fuera de los tests).
const ALLOWED: &[(&str, &[&str])] = &[
    ("mayo-protocol", &[]),
    ("mayo-core", &[]),
    ("mayo-permissions", &[]),
    ("mayo-providers", &["mayo-protocol"]),
    ("mayo-store", &["mayo-protocol"]),
    // Las herramientas conocen los permisos (dicen qué acción piden), no al motor.
    ("mayo-tools", &["mayo-protocol", "mayo-permissions"]),
    (
        "mayo-agent",
        &["mayo-protocol", "mayo-providers", "mayo-store", "mayo-permissions", "mayo-tools"],
    ),
    // La cara no conoce proveedores, base ni motor: solo el contrato.
    ("mayo-tui", &["mayo-protocol", "mayo-core"]),
    // Los benchmarks son una hoja: miden a todos y nadie depende de ellos
    // (`nadie_depende_de_los_benchmarks`).
    (
        "mayo-bench",
        &[
            "mayo-protocol",
            "mayo-core",
            "mayo-permissions",
            "mayo-providers",
            "mayo-store",
            "mayo-tools",
            "mayo-agent",
            "mayo-tui",
        ],
    ),
];

/// Las secciones de un `Cargo.toml` que meten un crate en el grafo.
const SECCIONES_DE_DEPENDENCIAS: &[&str] =
    &["[dependencies]", "[dev-dependencies]", "[build-dependencies]"];

/// Los `mayo-*` de la sección `[dependencies]` de un `Cargo.toml`.
fn own_dependencies(manifest: &str) -> Vec<String> {
    let mut inside = false;
    let mut found = Vec::new();
    for line in manifest.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            inside = line == "[dependencies]";
            continue;
        }
        if inside
            && let Some((name, _)) = line.split_once(['.', ' ', '='])
            && name.starts_with("mayo-")
        {
            found.push(name.to_owned());
        }
    }
    found
}

#[test]
fn cada_crate_respeta_su_frontera() {
    let crates = Path::new(env!("CARGO_MANIFEST_DIR")).parent().expect("carpeta crates");
    for (name, allowed) in ALLOWED {
        let path = crates.join(name).join("Cargo.toml");
        let manifest = std::fs::read_to_string(&path)
            .unwrap_or_else(|error| panic!("no pude leer {}: {error}", path.display()));
        for dependency in own_dependencies(&manifest) {
            assert!(
                allowed.contains(&dependency.as_str()),
                "{name} no puede depender de {dependency} (permitidos: {allowed:?})"
            );
        }
    }
}

#[test]
fn todos_los_crates_tienen_regla() {
    let crates = Path::new(env!("CARGO_MANIFEST_DIR")).parent().expect("carpeta crates");
    let mut missing = Vec::new();
    for entry in std::fs::read_dir(crates).expect("lee crates").flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        // El binario es quien lo arma todo: puede usar cualquiera.
        if name != "mayo" && !ALLOWED.iter().any(|(known, _)| *known == name) {
            missing.push(name);
        }
    }
    assert!(missing.is_empty(), "crates sin regla de frontera: {missing:?}");
}

/// ¿Nombra `mayo-bench` alguna sección de dependencias de este `Cargo.toml`
/// (también las de una plataforma, `[target.'…'.dependencies]`)?
fn depends_on_bench(manifest: &str) -> bool {
    let mut inside = false;
    for line in manifest.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            inside = SECCIONES_DE_DEPENDENCIAS.contains(&line)
                || (line.starts_with("[target.") && line.ends_with("dependencies]"));
            continue;
        }
        if inside
            && let Some((name, _)) = line.split_once(['.', ' ', '='])
            && name == "mayo-bench"
        {
            return true;
        }
    }
    false
}

#[test]
fn nadie_depende_de_los_benchmarks() {
    let crates = Path::new(env!("CARGO_MANIFEST_DIR")).parent().expect("carpeta crates");
    let workspace = crates.parent().expect("carpeta del workspace");
    let raiz = std::fs::read_to_string(workspace.join("Cargo.toml")).expect("lee el workspace");
    assert!(
        !raiz.lines().any(|line| line.trim_start().starts_with("mayo-bench")),
        "mayo-bench no va en [workspace.dependencies]: nadie debe poder usarlo"
    );
    for entry in std::fs::read_dir(crates).expect("lee crates").flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name == "mayo-bench" {
            continue;
        }
        let path = entry.path().join("Cargo.toml");
        let Ok(manifest) = std::fs::read_to_string(&path) else { continue };
        assert!(!depends_on_bench(&manifest), "{name} depende de mayo-bench, que es una hoja");
    }
}

#[test]
fn ve_a_mayo_bench_en_cualquier_seccion() {
    assert!(depends_on_bench("[dev-dependencies]\nmayo-bench = { path = \"../mayo-bench\" }\n"));
    assert!(depends_on_bench("[target.'cfg(unix)'.dependencies]\nmayo-bench.workspace = true\n"));
    assert!(!depends_on_bench("[package]\nname = \"mayo-bench\"\n"));
}

#[test]
fn lee_solo_la_seccion_de_dependencias() {
    let manifest = "[package]\nname = \"mayo-x\"\n\n[dependencies]\nmayo-core.workspace = true\n\
                    mayo-store = { path = \"../mayo-store\" }\nserde.workspace = true\n\n\
                    [dev-dependencies]\nmayo-agent.workspace = true\n";
    assert_eq!(own_dependencies(manifest), vec!["mayo-core", "mayo-store"]);
}
