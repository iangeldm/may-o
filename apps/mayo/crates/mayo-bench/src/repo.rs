//! El repo sintético: un árbol de archivos generado con una semilla, igual
//! byte a byte en cualquier máquina (sin red, sin reloj, finales de línea
//! `\n`). Sirve para medir `fs_grep` y `fs_find` sobre algo del tamaño de un
//! proyecto de verdad sin depender del propio monorepo, que cambia con cada
//! commit.
//!
//! Lleva lo que hace sudar a una búsqueda: decenas de miles de archivos,
//! un `.gitignore` con carpetas grandes ignoradas (`vendor/`,
//! `node_modules/`, `*.log`), binarios y carpetas muy hondas. Algunos
//! archivos llevan la [`NEEDLE`] dentro y otros se llaman `*_needle.rs`: se
//! sabe de antemano cuántos verá cada herramienta.

use std::path::{Path, PathBuf};

use anyhow::Context as _;
use sha2::{Digest, Sha256};

/// La semilla por defecto (la del CI y la del panel).
pub const SEED: u64 = 70;
/// Archivos por defecto.
pub const FILES: usize = 30_000;

/// El texto que busca `fs_grep_repo`. No sale de las palabras del relleno.
pub const NEEDLE: &str = "NEEDLE_BENCH_70";
/// El glob que usa `fs_find_repo`.
pub const NEEDLE_GLOB: &str = "**/*_needle.rs";

/// Cada cuántos archivos visibles va uno con la aguja dentro / con nombre de
/// aguja. Con 30 000 archivos salen menos de 100 y de 200: los topes de
/// `fs_grep` y `fs_find`, que dejarían de recorrer el árbol al llegar. Son
/// primos: con un múltiplo de 75 (los visibles de cada 100 archivos) todas
/// caerían siempre en la misma zona.
const NEEDLE_EVERY: usize = 293;
const NEEDLE_NAME_EVERY: usize = 247;
/// Cada cuántos archivos ignorados va uno con aguja (dentro y en el nombre).
const IGNORED_NEEDLE_EVERY: usize = 41;

const GITIGNORE: &str = "# Generado por mayo-bench\n/vendor/\nnode_modules/\n*.log\n/target/\n";

/// El relleno de los archivos (contenido, no código: da igual el idioma).
const WORDS: &[&str] = &[
    "let", "fn", "mut", "impl", "struct", "enum", "match", "return", "valor", "lista", "mapa",
    "nodo", "arbol", "cuenta", "suma", "texto", "linea", "archivo", "ruta", "datos", "estado",
    "evento", "mensaje", "turno", "modelo", "contexto", "pantalla", "tecla", "permiso", "regla",
    "busca", "lee", "escribe", "cierra", "abre", "espera", "manda", "recibe", "self", "Some",
    "None", "Ok", "Err", "if", "else", "for", "in", "while", "loop", "break",
];

/// Lo que se generó y lo que cada herramienta debe encontrar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Repo {
    pub root: PathBuf,
    pub files: usize,
    /// Líneas con la [`NEEDLE`] fuera de lo ignorado y de los binarios.
    pub visible_needles: usize,
    /// Archivos `*_needle.rs` fuera de lo ignorado.
    pub visible_names: usize,
}

/// SplitMix64: pequeño, rápido y el mismo en todas partes.
#[derive(Debug, Clone)]
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Un número en `[from, to)`.
    fn between(&mut self, from: usize, to: usize) -> usize {
        from + (self.next() % (to - from) as u64) as usize
    }
}

/// Dónde va cada archivo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Zone {
    Source,
    Deep,
    Binary,
    Vendor,
    NodeModules,
    Log,
}

impl Zone {
    fn ignored(self) -> bool {
        matches!(self, Zone::Vendor | Zone::NodeModules | Zone::Log)
    }

    /// De cada 100 archivos: 70 fuentes, 2 hondos, 3 binarios, 12 vendor,
    /// 10 node_modules, 3 logs.
    fn of(index: usize) -> Self {
        match index % 100 {
            0..70 => Zone::Source,
            70..72 => Zone::Deep,
            72..75 => Zone::Binary,
            75..87 => Zone::Vendor,
            87..97 => Zone::NodeModules,
            _ => Zone::Log,
        }
    }
}

fn text(rng: &mut Rng, needle: bool) -> String {
    let lines = rng.between(5, 120);
    let needle_line = if needle { Some(rng.between(0, lines)) } else { None };
    let mut out = String::new();
    for line in 0..lines {
        let indent = rng.between(0, 4) * 4;
        out.extend(std::iter::repeat_n(' ', indent));
        let words = rng.between(3, 11);
        for index in 0..words {
            if index > 0 {
                out.push(' ');
            }
            out.push_str(WORDS[rng.between(0, WORDS.len())]);
        }
        if needle_line == Some(line) {
            out.push(' ');
            out.push_str(NEEDLE);
        }
        out.push_str(";\n");
    }
    out
}

fn binary(rng: &mut Rng) -> Vec<u8> {
    let length = rng.between(512, 16 * 1024);
    let mut bytes: Vec<u8> = (0..length).map(|_| (rng.next() & 0xFF) as u8).collect();
    // Un cero al principio: lo que hace a un archivo «binario» para `fs_grep`.
    bytes[0] = 0;
    bytes
}

/// La ruta relativa (con `/`) del archivo `index` de una zona.
fn path_for(rng: &mut Rng, zone: Zone, index: usize, needle_name: bool) -> String {
    let suffix = if needle_name { "_needle" } else { "" };
    match zone {
        Zone::Source => format!(
            "src/m{:02}/s{:02}/f{index:05}{suffix}.rs",
            rng.between(0, 20),
            rng.between(0, 20)
        ),
        Zone::Deep => {
            let depth = rng.between(8, 17);
            let dirs: Vec<String> = (0..depth).map(|level| format!("n{level}")).collect();
            format!("deep/{}/f{index:05}{suffix}.rs", dirs.join("/"))
        }
        Zone::Binary => format!("assets/a{:02}/b{index:05}.bin", rng.between(0, 10)),
        Zone::Vendor => format!("vendor/v{:02}/f{index:05}{suffix}.rs", rng.between(0, 30)),
        Zone::NodeModules => {
            format!("node_modules/p{:03}/lib/f{index:05}{suffix}.js", rng.between(0, 200))
        }
        Zone::Log => format!("src/m{:02}/f{index:05}.log", rng.between(0, 20)),
    }
}

/// Genera el repo en `root` (que debe estar vacía o no existir).
pub fn generate(root: &Path, seed: u64, files: usize) -> anyhow::Result<Repo> {
    let mut rng = Rng(seed);
    let mut repo =
        Repo { root: root.to_path_buf(), files: 0, visible_needles: 0, visible_names: 0 };
    write_file(root, ".gitignore", GITIGNORE.as_bytes())?;
    // Un `.git` mínimo: `.gitignore` solo cuenta dentro de un repo.
    write_file(root, ".git/HEAD", b"ref: refs/heads/main\n")?;

    let mut visible = 0usize;
    let mut ignored = 0usize;
    for index in 0..files {
        let zone = Zone::of(index);
        let is_text = zone != Zone::Binary;
        let (needle, needle_name) = if zone.ignored() {
            // Lo ignorado también lleva agujas: si se cuelan, la cuenta falla.
            ignored += 1;
            let hit = ignored.is_multiple_of(IGNORED_NEEDLE_EVERY);
            (hit, hit && zone != Zone::Log)
        } else {
            visible += 1;
            (
                is_text && visible.is_multiple_of(NEEDLE_EVERY),
                is_text && visible.is_multiple_of(NEEDLE_NAME_EVERY),
            )
        };
        let relative = path_for(&mut rng, zone, index, needle_name);
        let content = if is_text { text(&mut rng, needle).into_bytes() } else { binary(&mut rng) };
        write_file(root, &relative, &content)?;
        repo.files += 1;
        if !zone.ignored() {
            repo.visible_needles += usize::from(needle);
            repo.visible_names += usize::from(needle_name);
        }
    }
    Ok(repo)
}

fn write_file(root: &Path, relative: &str, content: &[u8]) -> anyhow::Result<()> {
    let path = root.join(relative);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).with_context(|| format!("no pude crear {}", dir.display()))?;
    }
    std::fs::write(&path, content).with_context(|| format!("no pude escribir {}", path.display()))
}

/// SHA-256 del árbol: rutas relativas con `/`, en orden, con su largo y su
/// contenido. Dos árboles iguales byte a byte dan el mismo hash en
/// cualquier sistema.
pub fn tree_hash(root: &Path) -> anyhow::Result<String> {
    let mut paths = Vec::new();
    walk(root, root, &mut paths)?;
    paths.sort();
    let mut hash = Sha256::new();
    for relative in &paths {
        let content = std::fs::read(root.join(relative))
            .with_context(|| format!("no pude leer {relative}"))?;
        hash.update(relative.as_bytes());
        hash.update([0]);
        hash.update((content.len() as u64).to_le_bytes());
        hash.update(&content);
    }
    Ok(hash.finalize().iter().map(|byte| format!("{byte:02x}")).collect())
}

fn walk(root: &Path, dir: &Path, paths: &mut Vec<String>) -> anyhow::Result<()> {
    for entry in
        std::fs::read_dir(dir).with_context(|| format!("no pude leer {}", dir.display()))?
    {
        let entry = entry?;
        let path = entry.path();
        if entry.file_type()?.is_dir() {
            walk(root, &path, paths)?;
        } else {
            let relative = path.strip_prefix(root).unwrap_or(&path);
            paths.push(relative.to_string_lossy().replace('\\', "/"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_seed_same_hash() {
        let a = tempfile::tempdir().expect("temporal");
        let b = tempfile::tempdir().expect("temporal");
        let repo_a = generate(a.path(), SEED, 3_000).expect("genera");
        let repo_b = generate(b.path(), SEED, 3_000).expect("genera");
        assert_eq!(tree_hash(a.path()).expect("hash"), tree_hash(b.path()).expect("hash"));
        assert_eq!(
            (repo_a.visible_needles, repo_a.visible_names),
            (repo_b.visible_needles, repo_b.visible_names)
        );
    }

    #[test]
    fn other_seed_other_hash() {
        let a = tempfile::tempdir().expect("temporal");
        let b = tempfile::tempdir().expect("temporal");
        generate(a.path(), 1, 500).expect("genera");
        generate(b.path(), 2, 500).expect("genera");
        assert_ne!(tree_hash(a.path()).expect("hash"), tree_hash(b.path()).expect("hash"));
    }

    #[test]
    fn needles_stay_under_the_tool_limits() {
        // Sin escribir nada: las cuentas solo dependen del número de archivo.
        let visible = (0..FILES).filter(|n| !Zone::of(*n).ignored()).count();
        // fs_grep para en 100 coincidencias; fs_find en 200 archivos.
        assert!(visible / NEEDLE_EVERY < 100, "{visible}");
        assert!(visible / NEEDLE_NAME_EVERY < 200, "{visible}");
        assert!(visible / NEEDLE_EVERY > 20, "muy pocas agujas para validar algo");
    }

    #[test]
    fn has_everything() {
        let dir = tempfile::tempdir().expect("temporal");
        let repo = generate(dir.path(), SEED, 2_000).expect("genera");
        assert_eq!(repo.files, 2_000);
        assert!(repo.visible_needles > 0 && repo.visible_names > 0);
        for folder in ["src", "deep", "assets", "vendor", "node_modules", ".git"] {
            assert!(dir.path().join(folder).is_dir(), "falta {folder}");
        }
        assert!(dir.path().join(".gitignore").is_file());
    }

    #[test]
    fn counts_match_the_disk() {
        let dir = tempfile::tempdir().expect("temporal");
        let repo = generate(dir.path(), SEED, 3_000).expect("genera");
        let mut paths = Vec::new();
        walk(dir.path(), dir.path(), &mut paths).expect("recorre");
        let visible = |path: &&String| {
            !path.starts_with("vendor/")
                && !path.starts_with("node_modules/")
                && !path.ends_with(".log")
                && !path.ends_with(".bin")
        };
        let needles: usize = paths
            .iter()
            .filter(visible)
            .map(|path| {
                let text = std::fs::read_to_string(dir.path().join(path)).expect("lee");
                text.lines().filter(|line| line.contains(NEEDLE)).count()
            })
            .sum();
        let names = paths.iter().filter(visible).filter(|p| p.ends_with("_needle.rs")).count();
        assert_eq!((needles, names), (repo.visible_needles, repo.visible_names));
        // Lo ignorado también tiene agujas: si la herramienta no respeta el
        // `.gitignore`, la cuenta no cuadra.
        assert!(paths.iter().filter(|p| !visible(p)).any(|p| p.ends_with("_needle.rs")));
    }
}
